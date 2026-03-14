import { NextResponse } from "next/server";
import {
  loadInvoices,
  saveInvoice,
  deleteInvoice,
  updateInvoiceStatus,
} from "@clawbooks/core";
import { getWorkspacePath } from "@/lib/workspace";

export async function GET() {
  try {
    const workspace = getWorkspacePath();
    const invoices = await loadInvoices(workspace);
    return NextResponse.json({ invoices });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load invoices" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const workspace = getWorkspacePath();
    const body = await request.json();

    // Handle status update
    if (body.action === "updateStatus") {
      await updateInvoiceStatus(workspace, body.id, body.status);
      return NextResponse.json({ success: true });
    }

    // Create or update invoice
    const invoice = await saveInvoice(workspace, body);
    return NextResponse.json({ invoice });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save invoice" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const workspace = getWorkspacePath();
    await deleteInvoice(workspace, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete invoice" },
      { status: 500 },
    );
  }
}
