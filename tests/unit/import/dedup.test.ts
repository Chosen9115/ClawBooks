import { describe, it, expect } from "vitest";
import { findDuplicates } from "@/import/dedup";
import type { RawTransaction } from "@/import/csv";
import type { Transaction } from "@/beancount/writer";

function makeRaw(date: string, amount: number, description: string): RawTransaction {
  return { date, amount, description, currency: "USD" };
}

function makeExisting(date: string, amount: number, description: string): Transaction {
  return {
    date,
    narration: description,
    postings: [{ account: "Assets:Checking", amount, currency: "USD" }],
  };
}

describe("findDuplicates", () => {
  it("detects exact duplicates (same date, amount, description)", () => {
    const existing: Transaction[] = [
      makeExisting("2025-01-05", -87.43, "WHOLE FOODS MARKET"),
      makeExisting("2025-01-10", -1800.0, "LANDLORD LLC"),
    ];

    const incoming: RawTransaction[] = [
      makeRaw("2025-01-05", -87.43, "WHOLE FOODS MARKET"),
      makeRaw("2025-01-20", -45.0, "GAS STATION"),
    ];

    const result = findDuplicates(incoming, existing);

    expect(result.duplicates).toHaveLength(1);
    expect(result.duplicates[0].incoming.date).toBe("2025-01-05");
    expect(result.unique).toHaveLength(1);
    expect(result.unique[0].description).toBe("GAS STATION");
  });

  it("detects near-duplicates (same amount, ±1 day)", () => {
    const existing: Transaction[] = [
      makeExisting("2025-01-05", -87.43, "WHOLE FOODS MARKET"),
    ];

    const incoming: RawTransaction[] = [
      // Same amount, 1 day off — likely the same charge posted on a different date
      makeRaw("2025-01-06", -87.43, "WHOLE FOODS MARKET #10234"),
    ];

    const result = findDuplicates(incoming, existing);

    expect(result.duplicates).toHaveLength(1);
    expect(result.unique).toHaveLength(0);
  });

  it("allows unique transactions through", () => {
    const existing: Transaction[] = [
      makeExisting("2025-01-05", -87.43, "WHOLE FOODS MARKET"),
    ];

    const incoming: RawTransaction[] = [
      makeRaw("2025-01-12", -55.0, "TARGET"),
      makeRaw("2025-01-15", 4500.0, "ACME CORP PAYROLL"),
      makeRaw("2025-01-20", -87.43, "WHOLE FOODS MARKET"),
    ];

    const result = findDuplicates(incoming, existing);

    // The Jan 20 Whole Foods has same amount but is 15 days apart — not a dup
    expect(result.unique).toHaveLength(3);
    expect(result.duplicates).toHaveLength(0);
  });

  it("handles empty existing list (all incoming are unique)", () => {
    const incoming: RawTransaction[] = [
      makeRaw("2025-01-05", -50.0, "Store A"),
      makeRaw("2025-01-06", -25.0, "Store B"),
    ];

    const result = findDuplicates(incoming, []);

    expect(result.unique).toHaveLength(2);
    expect(result.duplicates).toHaveLength(0);
  });

  it("handles empty incoming list", () => {
    const existing: Transaction[] = [
      makeExisting("2025-01-05", -50.0, "Store A"),
    ];

    const result = findDuplicates([], existing);

    expect(result.unique).toHaveLength(0);
    expect(result.duplicates).toHaveLength(0);
  });
});
