import { readFile, writeFile, mkdir } from "node:fs/promises";
import { parse, stringify } from "yaml";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

export interface Receipt {
  id: string;
  date: string;
  vendor: string;
  amount: number;
  currency: string;
  source: "email" | "upload" | "scan";
  filePath?: string;
  ocrText?: string;
  linkedTransactionId?: string;
}

function receiptsPath(workspacePath: string): string {
  return join(workspacePath, ".clawbooks", "receipts.yaml");
}

export async function loadReceipts(workspacePath: string): Promise<Receipt[]> {
  const filePath = receiptsPath(workspacePath);
  try {
    const raw = await readFile(filePath, "utf-8");
    const data = parse(raw);
    return data?.receipts ?? [];
  } catch {
    return [];
  }
}

export async function saveReceipt(
  workspacePath: string,
  receipt: Omit<Receipt, "id"> & { id?: string },
): Promise<Receipt> {
  const receipts = await loadReceipts(workspacePath);
  const filePath = receiptsPath(workspacePath);

  await mkdir(dirname(filePath), { recursive: true });

  if (receipt.id) {
    const idx = receipts.findIndex((r) => r.id === receipt.id);
    if (idx === -1) {
      throw new Error(`Receipt not found: ${receipt.id}`);
    }
    const updated: Receipt = { ...receipt, id: receipt.id };
    receipts[idx] = updated;
    await writeFile(filePath, stringify({ receipts }));
    return updated;
  }

  const newReceipt: Receipt = { ...receipt, id: randomUUID() };
  receipts.push(newReceipt);
  await writeFile(filePath, stringify({ receipts }));
  return newReceipt;
}

export async function deleteReceipt(
  workspacePath: string,
  id: string,
): Promise<void> {
  const receipts = await loadReceipts(workspacePath);
  const filtered = receipts.filter((r) => r.id !== id);
  if (filtered.length === receipts.length) {
    throw new Error(`Receipt not found: ${id}`);
  }
  const filePath = receiptsPath(workspacePath);
  await writeFile(filePath, stringify({ receipts: filtered }));
}

export async function linkReceipt(
  workspacePath: string,
  receiptId: string,
  transactionId: string,
): Promise<void> {
  const receipts = await loadReceipts(workspacePath);
  const receipt = receipts.find((r) => r.id === receiptId);
  if (!receipt) {
    throw new Error(`Receipt not found: ${receiptId}`);
  }
  receipt.linkedTransactionId = transactionId;
  const filePath = receiptsPath(workspacePath);
  await writeFile(filePath, stringify({ receipts }));
}
