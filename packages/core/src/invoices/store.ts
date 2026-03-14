import { readFile, writeFile, mkdir } from "node:fs/promises";
import { parse, stringify } from "yaml";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

export interface Invoice {
  id: string;
  number: string;
  date: string; // YYYY-MM-DD
  dueDate: string;
  client: string;
  amount: number;
  currency: string;
  status: "draft" | "sent" | "paid" | "overdue";
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }>;
  notes?: string;
}

function invoicesPath(workspacePath: string): string {
  return join(workspacePath, ".clawbooks", "invoices.yaml");
}

export async function loadInvoices(workspacePath: string): Promise<Invoice[]> {
  const filePath = invoicesPath(workspacePath);
  try {
    const raw = await readFile(filePath, "utf-8");
    const data = parse(raw);
    return data?.invoices ?? [];
  } catch {
    return [];
  }
}

export async function saveInvoice(
  workspacePath: string,
  invoice: Omit<Invoice, "id"> & { id?: string },
): Promise<Invoice> {
  const invoices = await loadInvoices(workspacePath);
  const filePath = invoicesPath(workspacePath);

  await mkdir(dirname(filePath), { recursive: true });

  if (invoice.id) {
    // Update existing
    const idx = invoices.findIndex((i) => i.id === invoice.id);
    if (idx === -1) {
      throw new Error(`Invoice not found: ${invoice.id}`);
    }
    const updated: Invoice = { ...invoice, id: invoice.id };
    invoices[idx] = updated;
    await writeFile(filePath, stringify({ invoices }));
    return updated;
  }

  // Create new
  const newInvoice: Invoice = { ...invoice, id: randomUUID() };
  invoices.push(newInvoice);
  await writeFile(filePath, stringify({ invoices }));
  return newInvoice;
}

export async function deleteInvoice(
  workspacePath: string,
  id: string,
): Promise<void> {
  const invoices = await loadInvoices(workspacePath);
  const filtered = invoices.filter((i) => i.id !== id);
  if (filtered.length === invoices.length) {
    throw new Error(`Invoice not found: ${id}`);
  }
  const filePath = invoicesPath(workspacePath);
  await writeFile(filePath, stringify({ invoices: filtered }));
}

export async function updateInvoiceStatus(
  workspacePath: string,
  id: string,
  status: Invoice["status"],
): Promise<void> {
  const invoices = await loadInvoices(workspacePath);
  const invoice = invoices.find((i) => i.id === id);
  if (!invoice) {
    throw new Error(`Invoice not found: ${id}`);
  }
  invoice.status = status;
  const filePath = invoicesPath(workspacePath);
  await writeFile(filePath, stringify({ invoices }));
}
