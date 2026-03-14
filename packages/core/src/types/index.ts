import { z } from "zod";

// Transaction schema (matching existing writer.ts types but with Zod validation)
export const CostSchema = z.object({
  number: z.number(),
  currency: z.string(),
  date: z.string().optional(),
  label: z.string().optional(),
});

export const PriceSchema = z.object({
  number: z.number(),
  currency: z.string(),
});

export const PostingSchema = z.object({
  account: z.string(),
  amount: z.number().optional(),
  currency: z.string().optional(),
  cost: CostSchema.optional(),
  price: PriceSchema.optional(),
});

export const TransactionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  flag: z.string().optional(),
  payee: z.string().optional(),
  narration: z.string(),
  tags: z.array(z.string()).optional(),
  links: z.array(z.string()).optional(),
  metadata: z.record(z.string()).optional(),
  postings: z.array(PostingSchema),
});

export const AccountSchema = z.object({
  name: z.string(),
  type: z.enum(["Assets", "Liabilities", "Equity", "Income", "Expenses"]),
  openDate: z.string(),
  closeDate: z.string().optional(),
  currencies: z.array(z.string()).optional(),
  parent: z.string().optional(),
});

export const BankConnectionSchema = z.object({
  id: z.string(),
  provider: z.enum(["simplefin", "csv"]),
  name: z.string(),
  mappedAccount: z.string(),
  lastSync: z.string().optional(),
  status: z.enum(["active", "error", "pending"]),
});

export const SyncTransactionSchema = z.object({
  id: z.string(),
  connectionId: z.string(),
  date: z.string(),
  description: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(["pending", "imported", "skipped"]),
  suggestedAccount: z.string().optional(),
  confidence: z.number().optional(),
});

export const InvoiceSchema = z.object({
  id: z.string(),
  number: z.string(),
  date: z.string(),
  dueDate: z.string(),
  client: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(["draft", "sent", "paid", "overdue"]),
  lineItems: z.array(z.object({
    description: z.string(),
    quantity: z.number(),
    unitPrice: z.number(),
    amount: z.number(),
  })),
});

export const ReceiptSchema = z.object({
  id: z.string(),
  date: z.string(),
  vendor: z.string(),
  amount: z.number(),
  currency: z.string(),
  source: z.enum(["email", "upload", "scan"]),
  linkedTransactionId: z.string().optional(),
  filePath: z.string().optional(),
});

// Inferred types
export type CostType = z.infer<typeof CostSchema>;
export type PriceType = z.infer<typeof PriceSchema>;
export type PostingType = z.infer<typeof PostingSchema>;
export type TransactionType = z.infer<typeof TransactionSchema>;
export type AccountType = z.infer<typeof AccountSchema>;
export type BankConnectionType = z.infer<typeof BankConnectionSchema>;
export type SyncTransactionType = z.infer<typeof SyncTransactionSchema>;
export type InvoiceType = z.infer<typeof InvoiceSchema>;
export type ReceiptType = z.infer<typeof ReceiptSchema>;

// Dashboard summary types
export const MonthlyPnlSchema = z.object({
  month: z.string(),
  income: z.number(),
  expenses: z.number(),
  net: z.number(),
});

export const AccountBalanceSchema = z.object({
  account: z.string(),
  balance: z.number(),
  currency: z.string(),
});

export type MonthlyPnlType = z.infer<typeof MonthlyPnlSchema>;
export type AccountBalanceType = z.infer<typeof AccountBalanceSchema>;
