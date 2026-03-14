import { NextResponse } from "next/server";
import { parseLedger, buildAccountTree } from "@clawbooks/core";
import { getLedgerPath } from "@/lib/workspace";

export async function GET() {
  try {
    const ledgerPath = getLedgerPath();
    const ledger = await parseLedger(ledgerPath);
    const tree = buildAccountTree(ledger.accounts);

    return NextResponse.json({
      accounts: ledger.accounts,
      tree,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load accounts",
      },
      { status: 500 }
    );
  }
}
