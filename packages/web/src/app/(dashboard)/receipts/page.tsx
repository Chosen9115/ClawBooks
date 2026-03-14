"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { TopBar } from "@/components/layout/top-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";

interface Receipt {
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

interface OcrResult {
  vendor: string;
  date: string;
  amount: number;
  currency: string;
  items: Array<{ description: string; amount: number }>;
  rawText: string;
}

export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null);
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null);
  const [showOcrReview, setShowOcrReview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchReceipts = useCallback(async () => {
    try {
      const res = await fetch("/api/receipts");
      const data = await res.json();
      setReceipts(data.receipts ?? []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReceipts();
  }, [fetchReceipts]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/receipts", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (data.ocrResult) {
        setOcrResult(data.ocrResult);
        setSelectedReceipt(data.receipt);
        setShowOcrReview(true);
      }

      fetchReceipts();
    } catch {
      // ignore
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/receipts?id=${id}`, { method: "DELETE" });
    fetchReceipts();
  }

  const sourceLabels: Record<Receipt["source"], string> = {
    email: "Email",
    upload: "Upload",
    scan: "Scan",
  };

  const sourceColors: Record<Receipt["source"], string> = {
    email: "bg-badge-blue text-badge-blue-text",
    upload: "bg-badge-purple text-badge-purple-text",
    scan: "bg-badge-green text-badge-green-text",
  };

  return (
    <>
      <TopBar title="Receipts" />
      <main className="flex-1 overflow-auto p-6">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <p className="text-sm text-text-secondary">
            {receipts.length} receipt{receipts.length !== 1 ? "s" : ""}
          </p>
          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              onChange={handleUpload}
              className="hidden"
              id="receipt-upload"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90 disabled:opacity-50"
            >
              {uploading ? "Uploading..." : "Upload Receipt"}
            </button>
          </div>
        </div>

        {/* OCR Review Modal */}
        {showOcrReview && ocrResult && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/60 pt-12">
            <div className="w-full max-w-lg rounded-lg border border-border bg-surface p-6">
              <h2 className="mb-4 text-lg font-semibold text-text">OCR Results</h2>

              <div className="space-y-3">
                <div>
                  <label className="text-xs text-text-secondary">Vendor</label>
                  <p className="text-sm text-text">{ocrResult.vendor}</p>
                </div>
                <div>
                  <label className="text-xs text-text-secondary">Date</label>
                  <p className="text-sm text-text">{ocrResult.date}</p>
                </div>
                <div>
                  <label className="text-xs text-text-secondary">Amount</label>
                  <p className="text-sm font-mono text-text">
                    {ocrResult.amount.toFixed(2)} {ocrResult.currency}
                  </p>
                </div>
                {ocrResult.items.length > 0 && (
                  <div>
                    <label className="text-xs text-text-secondary">Items</label>
                    <div className="mt-1 space-y-1">
                      {ocrResult.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between text-sm text-text">
                          <span>{item.description}</span>
                          <span className="font-mono">{item.amount.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  onClick={() => { setShowOcrReview(false); setOcrResult(null); }}
                  className="rounded-md border border-border px-4 py-2 text-sm text-text-secondary hover:bg-surface-hover"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Receipt Detail Modal */}
        {selectedReceipt && !showOcrReview && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/60 pt-12">
            <div className="w-full max-w-lg rounded-lg border border-border bg-surface p-6">
              <h2 className="mb-4 text-lg font-semibold text-text">Receipt Details</h2>

              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-xs text-text-secondary">Vendor</span>
                  <span className="text-sm text-text">{selectedReceipt.vendor}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs text-text-secondary">Date</span>
                  <span className="text-sm text-text">{selectedReceipt.date}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs text-text-secondary">Amount</span>
                  <span className="text-sm font-mono text-text">
                    {selectedReceipt.amount.toFixed(2)} {selectedReceipt.currency}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs text-text-secondary">Source</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${sourceColors[selectedReceipt.source]}`}>
                    {sourceLabels[selectedReceipt.source]}
                  </span>
                </div>
                {selectedReceipt.linkedTransactionId && (
                  <div className="flex justify-between">
                    <span className="text-xs text-text-secondary">Linked Transaction</span>
                    <span className="text-sm font-mono text-accent">
                      {selectedReceipt.linkedTransactionId.slice(0, 8)}...
                    </span>
                  </div>
                )}
                {selectedReceipt.ocrText && (
                  <div>
                    <span className="text-xs text-text-secondary">OCR Text</span>
                    <pre className="mt-1 max-h-40 overflow-auto rounded border border-border bg-background p-3 text-xs text-text-secondary">
                      {selectedReceipt.ocrText}
                    </pre>
                  </div>
                )}
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  onClick={() => setSelectedReceipt(null)}
                  className="rounded-md border border-border px-4 py-2 text-sm text-text-secondary hover:bg-surface-hover"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Receipt Grid */}
        {loading ? (
          <LoadingState message="Loading receipts..." />
        ) : receipts.length === 0 ? (
          <EmptyState
            icon="receipts"
            title="No receipts yet"
            description="Upload an image to get started."
            action={{ label: "Upload Receipt", onClick: () => fileInputRef.current?.click() }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {receipts.map((receipt) => (
              <div
                key={receipt.id}
                className="cursor-pointer rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-hover hover:bg-surface-hover"
                onClick={() => { setSelectedReceipt(receipt); }}
              >
                <div className="mb-3 flex items-start justify-between">
                  <h3 className="text-sm font-medium text-text">{receipt.vendor}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${sourceColors[receipt.source]}`}>
                    {sourceLabels[receipt.source]}
                  </span>
                </div>
                <div className="flex items-end justify-between">
                  <span className="text-xs text-text-secondary">{receipt.date}</span>
                  <span className="text-sm font-mono font-semibold text-text">
                    {receipt.amount.toFixed(2)} {receipt.currency}
                  </span>
                </div>
                {receipt.linkedTransactionId && (
                  <div className="mt-2 text-xs text-accent">Linked</div>
                )}
                <div className="mt-3 flex justify-end">
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDelete(receipt.id); }}
                    className="text-xs text-text-muted hover:text-badge-red-text"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
