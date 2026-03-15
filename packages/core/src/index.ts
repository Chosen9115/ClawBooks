// @clawbooks/core — barrel export

// Beancount engine
export {
  formatTransaction,
  formatBalanceAssertion,
  formatOpenAccount,
  formatCloseAccount,
  formatCommodity,
  formatPadDirective,
  formatNote,
  appendToLedger,
  writeToLedger,
} from "./beancount/writer.js";

export type {
  Transaction,
  Posting,
  Cost,
  Price,
} from "./beancount/writer.js";

export {
  validate,
  validateAndRevert,
  parseErrors,
} from "./beancount/validator.js";

export type {
  ValidationResult,
  BeanError,
} from "./beancount/validator.js";

export {
  query,
  getBalances,
  getIncomeStatement,
} from "./beancount/query.js";

export type { QueryResult } from "./beancount/query.js";

export {
  parseLedger,
  extractAccounts,
  extractTransactions,
} from "./beancount/parser.js";

export type { Ledger } from "./beancount/parser.js";

export {
  isValidAccount,
  getAccountType,
  suggestAccount,
  buildAccountTree,
} from "./beancount/accounts.js";

export type {
  AccountType,
  AccountTree,
  AccountTreeNode,
} from "./beancount/accounts.js";

export { format, formatInPlace } from "./beancount/formatter.js";

// Agent
export { createAgent } from "./agent/agent.js";
export type { AgentConfig, AgentEvent, Agent } from "./agent/agent.js";

export { TOOLS, executeTool } from "./agent/tools.js";
export type { WorkspaceConfig } from "./agent/tools.js";

export { loadSkills, buildSystemPrompt } from "./agent/skills.js";
export type { Skill } from "./agent/skills.js";

export { createContext } from "./agent/context.js";
export type { ConversationContext, Message } from "./agent/context.js";

// Import pipeline
export { parseCSV, detectBankFormat, BANK_PROFILES } from "./import/csv.js";
export type { RawTransaction, BankProfile } from "./import/csv.js";

export {
  categorize,
  applyCategoryRules,
  buildCategorizationPrompt,
} from "./import/categorizer.js";
export type {
  CategorizedTransaction,
  CategoryRule,
} from "./import/categorizer.js";

export { findDuplicates, hashTransaction } from "./import/dedup.js";
export type { DedupResult } from "./import/dedup.js";

// Utils
export { loadConfig, findLedger, initWorkspace } from "./utils/config.js";
export {
  today,
  formatDate,
  isValidDate,
  parseDate,
} from "./utils/dates.js";
export { log } from "./utils/logger.js";
export {
  readSettings,
  writeSettings,
  getApiKey,
  saveApiKey,
  removeApiKey,
} from "./utils/settings.js";
export type { Settings } from "./utils/settings.js";

// Types (Zod schemas)
export {
  CostSchema, PriceSchema, PostingSchema, TransactionSchema,
  AccountSchema, BankConnectionSchema, SyncTransactionSchema,
  InvoiceSchema, ReceiptSchema, MonthlyPnlSchema, AccountBalanceSchema,
} from "./types/index.js";
export type {
  CostType, PriceType, PostingType, TransactionType,
  AccountType as AccountZodType, BankConnectionType, SyncTransactionType,
  InvoiceType, ReceiptType, MonthlyPnlType, AccountBalanceType,
} from "./types/index.js";

// Sync
export {
  exchangeToken,
  fetchAccounts,
  convertToRawTransactions,
  loadConnections,
  saveConnection,
  removeConnection,
} from "./sync/index.js";

export type {
  SimpleFinOrg,
  SimpleFinAccount,
  SimpleFinTransaction,
  SimpleFinAccountSet,
  BankConnection,
} from "./sync/index.js";

// Cache (DuckDB) — import from "@clawbooks/core/cache" to use DuckDB functions.
// Not re-exported here to avoid pulling in the duckdb native module for consumers
// that only need beancount/agent/import functionality.

// Invoices
export { loadInvoices, saveInvoice, deleteInvoice, updateInvoiceStatus } from "./invoices/index.js";
export type { Invoice } from "./invoices/index.js";

// Receipts
export { loadReceipts, saveReceipt, deleteReceipt, linkReceipt, extractReceiptData } from "./receipts/index.js";
export type { Receipt, OcrResult } from "./receipts/index.js";

// Email
export { parseEmailReceipt } from "./email/index.js";
export type { ParsedEmailReceipt } from "./email/index.js";
