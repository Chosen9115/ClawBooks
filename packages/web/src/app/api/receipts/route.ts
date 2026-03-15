import { NextResponse } from "next/server";
import {
  loadReceipts,
  saveReceipt,
  deleteReceipt,
  extractReceiptData,
  getApiKey,
} from "@clawbooks/core";
import { getWorkspacePath } from "@/lib/workspace";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

export async function GET() {
  try {
    const workspace = getWorkspacePath();
    const receipts = await loadReceipts(workspace);
    return NextResponse.json({ receipts });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load receipts" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const workspace = getWorkspacePath();
    const contentType = request.headers.get("content-type") ?? "";

    // Handle file upload with OCR
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
      }

      // Save file to .clawbooks/receipts/
      const receiptsDir = join(workspace, ".clawbooks", "receipts");
      await mkdir(receiptsDir, { recursive: true });

      const fileName = `${Date.now()}-${file.name}`;
      const filePath = join(receiptsDir, fileName);
      const buffer = Buffer.from(await file.arrayBuffer());
      await writeFile(filePath, buffer);

      // Run OCR if API key is available
      const settingsPath = join(workspace, ".clawbooks", "settings.yaml");
      const apiKey = await getApiKey(settingsPath, "anthropic");
      let ocrResult = null;
      if (apiKey) {
        try {
          ocrResult = await extractReceiptData(filePath, apiKey);
        } catch {
          // OCR is optional — continue without it
        }
      }

      // Save receipt record
      const receipt = await saveReceipt(workspace, {
        date: ocrResult?.date ?? new Date().toISOString().slice(0, 10),
        vendor: ocrResult?.vendor ?? file.name,
        amount: ocrResult?.amount ?? 0,
        currency: ocrResult?.currency ?? "USD",
        source: "upload",
        filePath,
        ocrText: ocrResult?.rawText,
      });

      return NextResponse.json({ receipt, ocrResult });
    }

    // Handle JSON body (manual receipt or update)
    const body = await request.json();
    const receipt = await saveReceipt(workspace, body);
    return NextResponse.json({ receipt });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save receipt" },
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
    await deleteReceipt(workspace, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete receipt" },
      { status: 500 },
    );
  }
}
