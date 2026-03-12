import Anthropic from "@anthropic-ai/sdk";
import type { RawTransaction } from "./csv.js";

// ── Types ──────────────────────────────────────────────────────────────────

export interface CategorizedTransaction extends RawTransaction {
  account: string;
  confidence: number;
}

export interface CategoryRule {
  pattern: string;
  account: string;
  isRegex?: boolean;
}

// ── Rule-based pre-categorization ──────────────────────────────────────────

/**
 * Apply user-defined rules to a single transaction.
 * Returns the matching account name, or null if no rule matches.
 */
export function applyCategoryRules(
  txn: RawTransaction,
  rules: CategoryRule[],
): string | null {
  const desc = txn.description.toLowerCase();

  for (const rule of rules) {
    if (rule.isRegex) {
      try {
        const re = new RegExp(rule.pattern, "i");
        if (re.test(txn.description)) return rule.account;
      } catch {
        // Invalid regex — skip silently
      }
    } else {
      if (desc.includes(rule.pattern.toLowerCase())) return rule.account;
    }
  }

  return null;
}

// ── Prompt construction ────────────────────────────────────────────────────

/**
 * Build the prompt sent to Claude for transaction categorization.
 */
export function buildCategorizationPrompt(
  transactions: RawTransaction[],
  accounts: string[],
  history?: CategorizedTransaction[],
): string {
  const accountList = accounts.map((a) => `  - ${a}`).join("\n");

  const txnRows = transactions
    .map(
      (t, i) =>
        `  ${i}: ${t.date} | ${t.description} | ${t.amount > 0 ? "+" : ""}${t.amount} ${t.currency}${t.category ? ` | category: ${t.category}` : ""}`,
    )
    .join("\n");

  let historySection = "";
  if (history && history.length > 0) {
    const sample = history.slice(-50); // last 50 for context
    const historyRows = sample
      .map((h) => `  "${h.description}" -> ${h.account}`)
      .join("\n");
    historySection = `
Here are some previously categorized transactions for reference:
${historyRows}
`;
  }

  return `You are an expert bookkeeper. Categorize the following bank transactions into the appropriate accounts.

Available accounts:
${accountList}

${historySection}
Transactions to categorize:
${txnRows}

Rules:
- Each transaction must be assigned to exactly one account from the list above.
- If no account is a good fit, use "Expenses:Uncategorized" for debits or "Income:Uncategorized" for credits.
- Return ONLY a JSON array where each element has: { "index": <number>, "account": "<account>", "confidence": <0.0-1.0> }
- Confidence should reflect how sure you are: 1.0 = exact match to known pattern, 0.5 = reasonable guess, below 0.3 = uncertain.

Respond with only the JSON array, no other text.`;
}

// ── AI categorization ──────────────────────────────────────────────────────

/**
 * Categorize transactions using Claude. Applies user-defined rules first,
 * then sends remaining uncategorized transactions to the AI.
 *
 * @param transactions - Raw transactions to categorize
 * @param existingAccounts - List of known beancount account names
 * @param history - Optional previously categorized transactions for few-shot context
 * @param rules - Optional user-defined category rules applied before AI
 */
export async function categorize(
  transactions: RawTransaction[],
  existingAccounts: string[],
  history?: CategorizedTransaction[],
  rules?: CategoryRule[],
): Promise<CategorizedTransaction[]> {
  const results: CategorizedTransaction[] = [];
  const needsAI: { index: number; txn: RawTransaction }[] = [];

  // Phase 1: apply user rules
  for (let i = 0; i < transactions.length; i++) {
    const txn = transactions[i];
    const ruleMatch = rules ? applyCategoryRules(txn, rules) : null;

    if (ruleMatch) {
      results.push({ ...txn, account: ruleMatch, confidence: 1.0 });
    } else {
      needsAI.push({ index: i, txn });
      // placeholder — will be replaced after AI call
      results.push({ ...txn, account: "", confidence: 0 });
    }
  }

  if (needsAI.length === 0) return results;

  // Phase 2: AI categorization (batch in chunks of 100 to stay within context)
  const BATCH_SIZE = 100;
  const client = new Anthropic();

  for (let offset = 0; offset < needsAI.length; offset += BATCH_SIZE) {
    const batch = needsAI.slice(offset, offset + BATCH_SIZE);
    const batchTxns = batch.map((b) => b.txn);

    const prompt = buildCategorizationPrompt(batchTxns, existingAccounts, history);

    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      messages: [{ role: "user", content: prompt }],
    });

    // Extract text from response
    const responseText = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("");

    // Parse the JSON array from the response
    let assignments: { index: number; account: string; confidence: number }[];
    try {
      // Handle possible markdown code fences
      const jsonStr = responseText.replace(/```json?\s*/g, "").replace(/```/g, "").trim();
      assignments = JSON.parse(jsonStr);
    } catch {
      // If parsing fails, mark everything as uncategorized
      for (const item of batch) {
        const txn = item.txn;
        const fallback = txn.amount >= 0 ? "Income:Uncategorized" : "Expenses:Uncategorized";
        results[item.index] = { ...txn, account: fallback, confidence: 0.1 };
      }
      continue;
    }

    // Apply AI assignments
    for (const assignment of assignments) {
      const batchItem = batch[assignment.index];
      if (!batchItem) continue;

      results[batchItem.index] = {
        ...batchItem.txn,
        account: assignment.account,
        confidence: assignment.confidence,
      };
    }

    // Fill any gaps (AI didn't return an assignment for some transactions)
    for (const item of batch) {
      if (!results[item.index].account) {
        const txn = item.txn;
        const fallback = txn.amount >= 0 ? "Income:Uncategorized" : "Expenses:Uncategorized";
        results[item.index] = { ...txn, account: fallback, confidence: 0.1 };
      }
    }
  }

  return results;
}
