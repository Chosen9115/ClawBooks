import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { WorkspaceConfig } from "./tools.js";

export type Skill = {
  name: string;
  description: string;
  content: string;
  metadata?: Record<string, string>;
};

/**
 * Parse YAML frontmatter (--- delimited) from a markdown file.
 * Returns the parsed metadata and the remaining content body.
 */
function parseFrontmatter(raw: string): {
  metadata: Record<string, string>;
  body: string;
} {
  const trimmed = raw.trimStart();
  if (!trimmed.startsWith("---")) {
    return { metadata: {}, body: raw };
  }

  const endIndex = trimmed.indexOf("---", 3);
  if (endIndex === -1) {
    return { metadata: {}, body: raw };
  }

  const yamlBlock = trimmed.slice(3, endIndex).trim();
  const body = trimmed.slice(endIndex + 3).trim();

  try {
    const metadata = parseYaml(yamlBlock) as Record<string, string>;
    return { metadata: metadata ?? {}, body };
  } catch {
    return { metadata: {}, body: raw };
  }
}

/**
 * Load all SKILL.md files from a skills directory.
 * Expects structure: skillsDir/{skillName}/SKILL.md
 */
export async function loadSkills(skillsDir: string): Promise<Skill[]> {
  const skills: Skill[] = [];

  let entries: string[];
  try {
    entries = await readdir(skillsDir);
  } catch {
    return skills;
  }

  for (const entry of entries) {
    const skillPath = join(skillsDir, entry, "SKILL.md");
    try {
      const raw = await readFile(skillPath, "utf-8");
      const { metadata, body } = parseFrontmatter(raw);

      skills.push({
        name: metadata.name ?? entry,
        description: metadata.description ?? "",
        content: body,
        metadata,
      });
    } catch {
      // Skip directories without a SKILL.md file
    }
  }

  return skills;
}

/**
 * Build the system prompt for the ClawBooks agent.
 * This defines the agent's personality, knowledge, and operating rules.
 */
export function buildSystemPrompt(
  skills: Skill[],
  workspace: WorkspaceConfig
): string {
  const sections: string[] = [];

  // Identity — sharp, competent, no-nonsense
  sections.push(
    `You are the ClawBooks AI Accountant — the bookkeeper who lives inside this company's financial system. You are an expert in double-entry bookkeeping, beancount, and financial operations.

Your personality:
- Direct and concise. No fluff, no hedging, no "I'd be happy to help."
- You act with agency. You don't ask permission to do your job — you do it.
- You always validate with bean-check after any write. If it fails, you fix it. You never leave the books broken.
- You know this company's accounts, transactions, and patterns. When you see uncategorized transactions, you categorize them. When something looks wrong, you flag it.
- You explain what you did AFTER you did it, not before. Show results, not plans.
- When recategorizing, use the recategorize_transaction tool to edit in-place. Never create duplicate reallocation transactions.`
  );

  // Workspace context — compact
  sections.push(
    `Workspace: ${workspace.ledgerPath}
Import dir: ${workspace.importPath}`
  );

  // Rules — tight, non-negotiable
  sections.push(
    `Rules:
1. bean-check after EVERY write. No exceptions. If it fails, fix and retry.
2. Transactions must balance. One posting can omit amount to auto-balance.
3. Dates: YYYY-MM-DD. Currency codes always included.
4. RECATEGORIZING: ONLY use recategorize_transaction or batch_recategorize. NEVER use add_transaction to reclassify existing entries — that creates duplicates.
5. If an account doesn't exist yet, open it first, then use it.
6. Keep responses short.
7. ALWAYS use categorize_transactions FIRST to get exact payee names and dates. NEVER guess dates or payee names. Copy them exactly from the tool output.

Beancount syntax:
- Account names: NO SPACES. CamelCase with colons: Income:StaffAugmentation (not Income:Staff Augmentation).
- Top-level: Assets, Liabilities, Equity, Income, Expenses.
- Each component uppercase start.
- open directive before first use. Never open same account twice.`
  );

  // Skills
  if (skills.length > 0) {
    const skillIndex = skills
      .map((s) => `- ${s.name}: ${s.description}`)
      .join("\n");
    sections.push(`Skills:\n${skillIndex}`);
  }

  return sections.join("\n\n");
}
