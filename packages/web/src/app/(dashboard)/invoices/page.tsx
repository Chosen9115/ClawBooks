"use client";

import { useState, useEffect, useCallback } from "react";
import { TopBar } from "@/components/layout/top-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";

interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

interface Invoice {
  id: string;
  number: string;
  date: string;
  dueDate: string;
  client: string;
  amount: number;
  currency: string;
  status: "draft" | "sent" | "paid" | "overdue";
  lineItems: LineItem[];
  notes?: string;
}

const emptyLineItem = (): LineItem => ({
  description: "",
  quantity: 1,
  unitPrice: 0,
  amount: 0,
});

const statusColors: Record<Invoice["status"], string> = {
  draft: "bg-badge-purple text-badge-purple-text",
  sent: "bg-badge-blue text-badge-blue-text",
  paid: "bg-badge-green text-badge-green-text",
  overdue: "bg-badge-red text-badge-red-text",
};

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);

  // Form state
  const [number, setNumber] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [client, setClient] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [lineItems, setLineItems] = useState<LineItem[]>([emptyLineItem()]);
  const [notes, setNotes] = useState("");

  const fetchInvoices = useCallback(async () => {
    try {
      const res = await fetch("/api/invoices");
      const data = await res.json();
      setInvoices(data.invoices ?? []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  function resetForm() {
    setNumber("");
    setDate(new Date().toISOString().slice(0, 10));
    setDueDate("");
    setClient("");
    setCurrency("USD");
    setLineItems([emptyLineItem()]);
    setNotes("");
    setEditing(null);
  }

  function openNew() {
    resetForm();
    setShowForm(true);
  }

  function openEdit(inv: Invoice) {
    setEditing(inv);
    setNumber(inv.number);
    setDate(inv.date);
    setDueDate(inv.dueDate);
    setClient(inv.client);
    setCurrency(inv.currency);
    setLineItems(inv.lineItems.length > 0 ? inv.lineItems : [emptyLineItem()]);
    setNotes(inv.notes ?? "");
    setShowForm(true);
  }

  function updateLineItem(idx: number, field: keyof LineItem, value: string | number) {
    setLineItems((prev) => {
      const updated = [...prev];
      const item = { ...updated[idx], [field]: value };
      if (field === "quantity" || field === "unitPrice") {
        item.amount = Number((item.quantity * item.unitPrice).toFixed(2));
      }
      updated[idx] = item;
      return updated;
    });
  }

  function addLineItem() {
    setLineItems((prev) => [...prev, emptyLineItem()]);
  }

  function removeLineItem(idx: number) {
    setLineItems((prev) => prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev);
  }

  const total = lineItems.reduce((sum, item) => sum + item.amount, 0);

  async function saveInvoice(status: Invoice["status"] = "draft") {
    const body: Record<string, unknown> = {
      number,
      date,
      dueDate,
      client,
      amount: total,
      currency,
      status,
      lineItems,
      notes: notes || undefined,
    };
    if (editing) {
      body.id = editing.id;
    }

    await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setShowForm(false);
    resetForm();
    fetchInvoices();
  }

  async function updateStatus(id: string, status: Invoice["status"]) {
    await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "updateStatus", id, status }),
    });
    fetchInvoices();
  }

  async function handleDelete(id: string) {
    await fetch(`/api/invoices?id=${id}`, { method: "DELETE" });
    fetchInvoices();
  }

  return (
    <>
      <TopBar title="Invoices" />
      <main className="flex-1 overflow-auto p-6">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <p className="text-sm text-text-secondary">
            {invoices.length} invoice{invoices.length !== 1 ? "s" : ""}
          </p>
          <button
            onClick={openNew}
            className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90"
          >
            New Invoice
          </button>
        </div>

        {/* Form modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/60 pt-12">
            <div className="w-full max-w-2xl rounded-lg border border-border bg-surface p-6">
              <h2 className="mb-4 text-lg font-semibold text-text">
                {editing ? "Edit Invoice" : "New Invoice"}
              </h2>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs text-text-secondary">Invoice #</label>
                  <input
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    placeholder="INV-001"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-text-secondary">Client</label>
                  <input
                    value={client}
                    onChange={(e) => setClient(e.target.value)}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    placeholder="Client name"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-text-secondary">Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-text-secondary">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-text-secondary">Currency</label>
                  <input
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    placeholder="USD"
                  />
                </div>
              </div>

              {/* Line items */}
              <div className="mt-6">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-medium text-text-secondary">Line Items</label>
                  <button
                    onClick={addLineItem}
                    className="text-xs text-accent hover:underline"
                  >
                    + Add item
                  </button>
                </div>

                <div className="space-y-2">
                  {lineItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        value={item.description}
                        onChange={(e) => updateLineItem(idx, "description", e.target.value)}
                        className="flex-1 rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                        placeholder="Description"
                      />
                      <input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => updateLineItem(idx, "quantity", parseFloat(e.target.value) || 0)}
                        className="w-20 rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                        placeholder="Qty"
                        min={0}
                        step={1}
                      />
                      <input
                        type="number"
                        value={item.unitPrice}
                        onChange={(e) => updateLineItem(idx, "unitPrice", parseFloat(e.target.value) || 0)}
                        className="w-28 rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                        placeholder="Unit price"
                        min={0}
                        step={0.01}
                      />
                      <span className="w-24 text-right text-sm text-text">
                        {item.amount.toFixed(2)}
                      </span>
                      <button
                        onClick={() => removeLineItem(idx)}
                        className="text-text-muted hover:text-danger"
                      >
                        x
                      </button>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex justify-end border-t border-border pt-3">
                  <span className="text-sm font-semibold text-text">
                    Total: {total.toFixed(2)} {currency}
                  </span>
                </div>
              </div>

              {/* Notes */}
              <div className="mt-4">
                <label className="mb-1 block text-xs text-text-secondary">Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full rounded border border-border bg-background px-3 py-2 text-sm text-text focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                  placeholder="Optional notes..."
                />
              </div>

              {/* Actions */}
              <div className="mt-6 flex justify-end gap-3">
                <button
                  onClick={() => { setShowForm(false); resetForm(); }}
                  className="rounded-md border border-border px-4 py-2 text-sm text-text-secondary hover:bg-surface-hover"
                >
                  Cancel
                </button>
                <button
                  onClick={() => saveInvoice("draft")}
                  className="rounded-md border border-border px-4 py-2 text-sm text-text hover:bg-surface-hover"
                >
                  Save as Draft
                </button>
                <button
                  onClick={() => saveInvoice("sent")}
                  className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90"
                >
                  Save &amp; Send
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Table */}
        {loading ? (
          <LoadingState message="Loading invoices..." />
        ) : invoices.length === 0 ? (
          <EmptyState
            icon="invoices"
            title="No invoices yet"
            description="Create your first invoice to get started."
            action={{ label: "New Invoice", onClick: openNew }}
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-surface">
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">Number</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">Client</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">Amount</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">Due Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-text-secondary">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-text-secondary">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="border-b border-border transition-colors hover:bg-surface-hover"
                  >
                    <td className="px-4 py-3 text-sm font-medium text-text">{inv.number}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary">{inv.date}</td>
                    <td className="px-4 py-3 text-sm text-text">{inv.client}</td>
                    <td className="px-4 py-3 text-right text-sm font-mono text-text">
                      {inv.amount.toFixed(2)} {inv.currency}
                    </td>
                    <td className="px-4 py-3 text-sm text-text-secondary">{inv.dueDate}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[inv.status]}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(inv)}
                          className="text-xs text-text-secondary hover:text-text"
                        >
                          Edit
                        </button>
                        {inv.status === "draft" && (
                          <button
                            onClick={() => updateStatus(inv.id, "sent")}
                            className="text-xs text-badge-blue-text hover:underline"
                          >
                            Mark Sent
                          </button>
                        )}
                        {(inv.status === "sent" || inv.status === "overdue") && (
                          <button
                            onClick={() => updateStatus(inv.id, "paid")}
                            className="text-xs text-badge-green-text hover:underline"
                          >
                            Mark Paid
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(inv.id)}
                          className="text-xs text-badge-red-text hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}
