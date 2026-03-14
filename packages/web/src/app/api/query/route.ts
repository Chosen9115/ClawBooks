import { NextResponse } from "next/server";
import { query as bqlQuery } from "@clawbooks/core";
import { getLedgerPath } from "@/lib/workspace";

export async function POST(request: Request) {
  try {
    const { bql } = await request.json();
    if (!bql || typeof bql !== "string") {
      return NextResponse.json(
        { error: "Missing 'bql' in request body" },
        { status: 400 }
      );
    }

    const ledgerPath = getLedgerPath();
    const result = await bqlQuery(ledgerPath, bql);

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Query failed",
      },
      { status: 500 }
    );
  }
}
