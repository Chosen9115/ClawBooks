import { NextResponse } from "next/server";
import { parseLedger } from "@clawbooks/core";
import { getLedgerPath } from "@/lib/workspace";

export async function GET() {
  try {
    const ledgerPath = getLedgerPath();
    const ledger = await parseLedger(ledgerPath);

    // Compute simple summaries from parsed data
    const accounts = ledger.accounts;
    const transactions = ledger.transactions;

    // Calculate balances per account from transactions
    const balances: Record<string, number> = {};
    for (const txn of transactions) {
      for (const posting of txn.postings) {
        if (posting.amount !== undefined) {
          balances[posting.account] =
            (balances[posting.account] ?? 0) + posting.amount;
        }
      }
    }

    // Net worth = sum of Assets + sum of Liabilities
    let assets = 0;
    let liabilities = 0;
    let income = 0;
    let expenses = 0;

    for (const [account, balance] of Object.entries(balances)) {
      if (account.startsWith("Assets:")) assets += balance;
      else if (account.startsWith("Liabilities:")) liabilities += balance;
      else if (account.startsWith("Income:")) income += balance;
      else if (account.startsWith("Expenses:")) expenses += balance;
    }

    return NextResponse.json({
      netWorth: assets + liabilities,
      assets,
      liabilities: Math.abs(liabilities),
      income: Math.abs(income),
      expenses,
      transactionCount: transactions.length,
      accountCount: accounts.length,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load summary",
      },
      { status: 500 }
    );
  }
}
