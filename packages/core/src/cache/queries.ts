import type { Database } from "duckdb";
import { runQuery } from "./db.js";

export interface MonthlyPnl {
  month: string;
  income: number;
  expenses: number;
  net: number;
}

export interface AccountBalance {
  account: string;
  balance: number;
  currency: string;
}

export interface SpendingCategory {
  category: string;
  amount: number;
  currency: string;
  percentage: number;
}

export interface NetWorthPoint {
  date: string;
  assets: number;
  liabilities: number;
  netWorth: number;
}

/**
 * Get monthly P&L for the last N months.
 */
export async function getMonthlyPnl(
  db: Database,
  months: number = 12,
): Promise<MonthlyPnl[]> {
  const rows = await runQuery(
    db,
    `
    SELECT
      strftime(t.date, '%Y-%m') AS month,
      COALESCE(SUM(CASE WHEN a.type = 'Income' THEN -p.amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN a.type = 'Expenses' THEN p.amount ELSE 0 END), 0) AS expenses
    FROM postings p
    JOIN transactions t ON p.transaction_id = t.id
    LEFT JOIN accounts a ON p.account = a.name
    WHERE a.type IN ('Income', 'Expenses')
      AND t.date >= CURRENT_DATE - INTERVAL '${months} months'
    GROUP BY strftime(t.date, '%Y-%m')
    ORDER BY month
  `,
  );

  return rows.map((r) => ({
    month: String(r.month),
    income: Number(r.income),
    expenses: Number(r.expenses),
    net: Number(r.income) - Number(r.expenses),
  }));
}

/**
 * Get current account balances.
 */
export async function getAccountBalances(
  db: Database,
  filter?: string,
): Promise<AccountBalance[]> {
  let where = "WHERE p.amount IS NOT NULL";
  if (filter) {
    where += ` AND p.account LIKE '${filter}%'`;
  }

  const rows = await runQuery(
    db,
    `
    SELECT
      p.account,
      SUM(p.amount) AS balance,
      COALESCE(p.currency, 'USD') AS currency
    FROM postings p
    ${where}
    GROUP BY p.account, p.currency
    ORDER BY p.account
  `,
  );

  return rows.map((r) => ({
    account: String(r.account),
    balance: Number(r.balance),
    currency: String(r.currency),
  }));
}

/**
 * Get spending by top-level expense category.
 */
export async function getSpendingByCategory(
  db: Database,
  year?: number,
  month?: number,
): Promise<SpendingCategory[]> {
  let dateFilter = "";
  if (year && month) {
    const monthStr = String(month).padStart(2, "0");
    dateFilter = `AND t.date >= '${year}-${monthStr}-01' AND t.date < '${year}-${monthStr}-01'::DATE + INTERVAL '1 month'`;
  } else if (year) {
    dateFilter = `AND t.date >= '${year}-01-01' AND t.date < '${year + 1}-01-01'`;
  }

  const rows = await runQuery(
    db,
    `
    SELECT
      split_part(p.account, ':', 2) AS category,
      SUM(p.amount) AS amount,
      COALESCE(p.currency, 'USD') AS currency
    FROM postings p
    JOIN transactions t ON p.transaction_id = t.id
    WHERE p.account LIKE 'Expenses:%'
      AND p.amount IS NOT NULL
      AND p.amount > 0
      ${dateFilter}
    GROUP BY split_part(p.account, ':', 2), p.currency
    ORDER BY amount DESC
  `,
  );

  const totalAmount = rows.reduce((sum, r) => sum + Number(r.amount), 0);

  return rows.map((r) => ({
    category: String(r.category),
    amount: Number(r.amount),
    currency: String(r.currency),
    percentage: totalAmount > 0 ? (Number(r.amount) / totalAmount) * 100 : 0,
  }));
}

/**
 * Get net worth over time (monthly snapshots).
 */
export async function getNetWorthHistory(
  db: Database,
  months: number = 12,
): Promise<NetWorthPoint[]> {
  const rows = await runQuery(
    db,
    `
    SELECT
      strftime(t.date, '%Y-%m') AS month,
      SUM(CASE WHEN a.type = 'Assets' THEN p.amount ELSE 0 END) AS assets,
      SUM(CASE WHEN a.type = 'Liabilities' THEN p.amount ELSE 0 END) AS liabilities
    FROM postings p
    JOIN transactions t ON p.transaction_id = t.id
    LEFT JOIN accounts a ON p.account = a.name
    WHERE a.type IN ('Assets', 'Liabilities')
      AND p.amount IS NOT NULL
    GROUP BY strftime(t.date, '%Y-%m')
    ORDER BY month
  `,
  );

  // Accumulate running totals
  let runningAssets = 0;
  let runningLiabilities = 0;

  return rows.map((r) => {
    runningAssets += Number(r.assets);
    runningLiabilities += Number(r.liabilities);
    return {
      date: String(r.month),
      assets: runningAssets,
      liabilities: Math.abs(runningLiabilities),
      netWorth: runningAssets + runningLiabilities,
    };
  });
}

/**
 * Get recent transactions with pagination.
 */
export async function getRecentTransactions(
  db: Database,
  limit: number = 50,
  offset: number = 0,
): Promise<
  Array<{
    id: string;
    date: string;
    flag: string;
    payee: string | null;
    narration: string;
    postings: Array<{
      account: string;
      amount: number | null;
      currency: string | null;
    }>;
  }>
> {
  const txnRows = await runQuery(
    db,
    `
    SELECT id, date, flag, payee, narration
    FROM transactions
    ORDER BY date DESC, id
    LIMIT ${limit} OFFSET ${offset}
  `,
  );

  const results = [];
  for (const txn of txnRows) {
    const postingRows = await runQuery(
      db,
      `
      SELECT account, amount, currency
      FROM postings
      WHERE transaction_id = '${txn.id}'
      ORDER BY account
    `,
    );

    results.push({
      id: String(txn.id),
      date: String(txn.date),
      flag: String(txn.flag),
      payee: txn.payee ? String(txn.payee) : null,
      narration: String(txn.narration),
      postings: postingRows.map((p) => ({
        account: String(p.account),
        amount: p.amount != null ? Number(p.amount) : null,
        currency: p.currency ? String(p.currency) : null,
      })),
    });
  }

  return results;
}

/**
 * Get total transaction count.
 */
export async function getTransactionCount(db: Database): Promise<number> {
  const rows = await runQuery(db, "SELECT COUNT(*) AS cnt FROM transactions");
  return Number(rows[0]?.cnt ?? 0);
}

/**
 * Get all accounts as a flat list.
 */
export async function getAllAccounts(
  db: Database,
): Promise<
  Array<{
    name: string;
    type: string;
    openDate: string;
    currencies: string[];
    parent: string | null;
  }>
> {
  const rows = await runQuery(
    db,
    `
    SELECT name, type, open_date, currencies, parent
    FROM accounts
    ORDER BY name
  `,
  );

  return rows.map((r) => ({
    name: String(r.name),
    type: String(r.type),
    openDate: String(r.open_date),
    currencies: Array.isArray(r.currencies)
      ? r.currencies.map(String)
      : [],
    parent: r.parent ? String(r.parent) : null,
  }));
}

/**
 * Dashboard summary: net worth, monthly P&L, pending count, etc.
 */
export async function getDashboardSummary(db: Database): Promise<{
  netWorth: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyNet: number;
  transactionCount: number;
  pendingSyncCount: number;
}> {
  // Net worth
  const nwRows = await runQuery(
    db,
    `
    SELECT
      SUM(CASE WHEN a.type = 'Assets' THEN p.amount ELSE 0 END) +
      SUM(CASE WHEN a.type = 'Liabilities' THEN p.amount ELSE 0 END) AS net_worth
    FROM postings p
    LEFT JOIN accounts a ON p.account = a.name
    WHERE a.type IN ('Assets', 'Liabilities') AND p.amount IS NOT NULL
  `,
  );
  const netWorth = Number(nwRows[0]?.net_worth ?? 0);

  // This month P&L
  const pnlRows = await runQuery(
    db,
    `
    SELECT
      COALESCE(SUM(CASE WHEN a.type = 'Income' THEN -p.amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN a.type = 'Expenses' THEN p.amount ELSE 0 END), 0) AS expenses
    FROM postings p
    JOIN transactions t ON p.transaction_id = t.id
    LEFT JOIN accounts a ON p.account = a.name
    WHERE a.type IN ('Income', 'Expenses')
      AND strftime(t.date, '%Y-%m') = strftime(CURRENT_DATE, '%Y-%m')
  `,
  );

  const monthlyIncome = Number(pnlRows[0]?.income ?? 0);
  const monthlyExpenses = Number(pnlRows[0]?.expenses ?? 0);

  // Transaction count
  const countRows = await runQuery(
    db,
    "SELECT COUNT(*) AS cnt FROM transactions",
  );
  const transactionCount = Number(countRows[0]?.cnt ?? 0);

  // Pending sync count
  const pendingRows = await runQuery(
    db,
    "SELECT COUNT(*) AS cnt FROM sync_transactions WHERE status = 'pending'",
  );
  const pendingSyncCount = Number(pendingRows[0]?.cnt ?? 0);

  return {
    netWorth,
    monthlyIncome,
    monthlyExpenses,
    monthlyNet: monthlyIncome - monthlyExpenses,
    transactionCount,
    pendingSyncCount,
  };
}
