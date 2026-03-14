// ── Types ──────────────────────────────────────────────────────────────────

export type AccountType =
  | "Assets"
  | "Liabilities"
  | "Equity"
  | "Income"
  | "Expenses";

export interface AccountTreeNode {
  name: string;
  fullPath: string;
  children: Record<string, AccountTreeNode>;
}

export interface AccountTree {
  roots: Record<string, AccountTreeNode>;
}

// ── Constants ──────────────────────────────────────────────────────────────

const VALID_ROOTS: readonly AccountType[] = [
  "Assets",
  "Liabilities",
  "Equity",
  "Income",
  "Expenses",
] as const;

const ACCOUNT_RE =
  /^(Assets|Liabilities|Equity|Income|Expenses)(:[A-Z][A-Za-z0-9-]*)+$/;

/**
 * Keyword-to-account mapping for suggestAccount.
 * Keys are lowercase keywords; values are suggested account patterns.
 */
const KEYWORD_MAP: Record<string, string> = {
  // Expenses
  coffee: "Expenses:Food:Coffee",
  restaurant: "Expenses:Food:Restaurant",
  food: "Expenses:Food",
  grocery: "Expenses:Food:Groceries",
  groceries: "Expenses:Food:Groceries",
  uber: "Expenses:Transport:Rideshare",
  lyft: "Expenses:Transport:Rideshare",
  taxi: "Expenses:Transport:Taxi",
  gas: "Expenses:Transport:Fuel",
  fuel: "Expenses:Transport:Fuel",
  parking: "Expenses:Transport:Parking",
  rent: "Expenses:Housing:Rent",
  mortgage: "Expenses:Housing:Mortgage",
  electric: "Expenses:Housing:Utilities",
  utility: "Expenses:Housing:Utilities",
  water: "Expenses:Housing:Utilities",
  internet: "Expenses:Housing:Internet",
  phone: "Expenses:Housing:Phone",
  insurance: "Expenses:Insurance",
  health: "Expenses:Health",
  pharmacy: "Expenses:Health:Pharmacy",
  doctor: "Expenses:Health:Doctor",
  dentist: "Expenses:Health:Dentist",
  gym: "Expenses:Health:Fitness",
  amazon: "Expenses:Shopping",
  shopping: "Expenses:Shopping",
  clothing: "Expenses:Shopping:Clothing",
  subscription: "Expenses:Subscriptions",
  netflix: "Expenses:Subscriptions",
  spotify: "Expenses:Subscriptions",
  travel: "Expenses:Travel",
  hotel: "Expenses:Travel:Lodging",
  flight: "Expenses:Travel:Flights",
  airline: "Expenses:Travel:Flights",
  donation: "Expenses:Donations",
  charity: "Expenses:Donations",
  tax: "Expenses:Taxes",
  // Income
  salary: "Income:Salary",
  payroll: "Income:Salary",
  interest: "Income:Interest",
  dividend: "Income:Dividends",
  refund: "Income:Refunds",
};

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Validate that an account name follows beancount conventions:
 * - Must start with Assets, Liabilities, Equity, Income, or Expenses
 * - Components separated by colons
 * - Each component after the root starts with uppercase
 */
export function isValidAccount(account: string): boolean {
  return ACCOUNT_RE.test(account);
}

/**
 * Return the root account type (Assets, Liabilities, etc.)
 * Throws if the account doesn't have a valid root.
 */
export function getAccountType(account: string): AccountType {
  const root = account.split(":")[0] as AccountType;
  if (!VALID_ROOTS.includes(root)) {
    throw new Error(
      `Invalid account root "${root}". Must be one of: ${VALID_ROOTS.join(", ")}`,
    );
  }
  return root;
}

/**
 * Suggest an account based on a transaction description using keyword matching.
 *
 * Strategy:
 * 1. Check keywords against the description (case-insensitive)
 * 2. If a matching keyword maps to an account pattern, look for the best
 *    match among existingAccounts
 * 3. Fall back to the keyword map's default suggestion
 * 4. If nothing matches, return "Expenses:Uncategorized"
 */
export function suggestAccount(
  description: string,
  existingAccounts: string[],
): string {
  const lower = description.toLowerCase();

  // Find matching keywords, longest match first for specificity
  const matchedKeywords = Object.keys(KEYWORD_MAP)
    .filter((kw) => lower.includes(kw))
    .sort((a, b) => b.length - a.length);

  for (const keyword of matchedKeywords) {
    const suggestedPattern = KEYWORD_MAP[keyword];

    // Try to find an existing account that matches the suggestion
    const exactMatch = existingAccounts.find((a) => a === suggestedPattern);
    if (exactMatch) return exactMatch;

    // Try to find an existing account that starts with the suggestion
    const prefixMatch = existingAccounts.find((a) =>
      a.startsWith(suggestedPattern),
    );
    if (prefixMatch) return prefixMatch;

    // Try to find an existing account under the same root category
    const rootCategory = suggestedPattern.split(":").slice(0, 2).join(":");
    const categoryMatch = existingAccounts.find((a) =>
      a.startsWith(rootCategory),
    );
    if (categoryMatch) return categoryMatch;

    // Return the default suggestion from the keyword map
    return suggestedPattern;
  }

  return "Expenses:Uncategorized";
}

/**
 * Build a tree structure from a list of account paths.
 *
 * Example input: ["Assets:Bank:Checking", "Assets:Bank:Savings", "Expenses:Food"]
 * Returns a nested tree with proper parent-child relationships.
 */
export function buildAccountTree(accounts: string[]): AccountTree {
  const tree: AccountTree = { roots: {} };

  for (const account of accounts) {
    const parts = account.split(":");
    let current = tree.roots;

    for (let i = 0; i < parts.length; i++) {
      const name = parts[i];
      const fullPath = parts.slice(0, i + 1).join(":");

      if (!current[name]) {
        current[name] = { name, fullPath, children: {} };
      }
      if (i < parts.length - 1) {
        current = current[name].children;
      }
    }
  }

  return tree;
}
