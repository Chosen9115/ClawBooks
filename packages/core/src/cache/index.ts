export { getDb, closeDb, runQuery, runExec } from "./db.js";
export { createSchema } from "./schema.js";
export { hydrate } from "./hydrate.js";
export {
  getMonthlyPnl,
  getAccountBalances,
  getSpendingByCategory,
  getNetWorthHistory,
  getRecentTransactions,
  getTransactionCount,
  getAllAccounts,
  getDashboardSummary,
} from "./queries.js";

export type {
  MonthlyPnl,
  AccountBalance,
  SpendingCategory,
  NetWorthPoint,
} from "./queries.js";

export { startWatcher, stopWatcher } from "./watcher.js";
