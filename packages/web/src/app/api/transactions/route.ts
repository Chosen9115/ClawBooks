import { NextResponse } from "next/server";
import { parseLedger } from "@clawbooks/core";
import { getLedgerPath } from "@/lib/workspace";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = parseInt(searchParams.get("page") ?? "1");
  const limit = parseInt(searchParams.get("limit") ?? "50");
  const account = searchParams.get("account") ?? undefined;

  try {
    const ledgerPath = getLedgerPath();
    const ledger = await parseLedger(ledgerPath);

    let transactions = ledger.transactions;

    // Filter by account if specified
    if (account) {
      transactions = transactions.filter((t) =>
        t.postings.some((p) => p.account.includes(account))
      );
    }

    // Sort by date descending
    transactions.sort((a, b) => b.date.localeCompare(a.date));

    // Paginate
    const total = transactions.length;
    const start = (page - 1) * limit;
    const paginated = transactions.slice(start, start + limit);

    return NextResponse.json({
      transactions: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load transactions",
      },
      { status: 500 }
    );
  }
}
