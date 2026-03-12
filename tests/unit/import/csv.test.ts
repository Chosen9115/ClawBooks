import { describe, it, expect } from "vitest";
import { writeFile, rm, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseCSV, detectBankFormat } from "@/import/csv";

const CSV_FIXTURE = resolve(__dirname, "../../fixtures/bank-export.csv");

describe("parseCSV", () => {
  it("parses all rows from the Chase CSV fixture", async () => {
    const rows = await parseCSV(CSV_FIXTURE);

    expect(rows).toHaveLength(10);
  });

  it("extracts transaction dates correctly", async () => {
    const rows = await parseCSV(CSV_FIXTURE);

    // First row: 01/03/2025
    expect(rows[0].date).toBe("2025-01-03");
    // Last row: 01/31/2025
    expect(rows[9].date).toBe("2025-01-31");
  });

  it("extracts descriptions", async () => {
    const rows = await parseCSV(CSV_FIXTURE);

    expect(rows[0].description).toContain("WHOLE FOODS");
    expect(rows[3].description).toContain("ACME CORP");
  });

  it("parses amounts as numbers", async () => {
    const rows = await parseCSV(CSV_FIXTURE);

    // Negative amount = debit (money going out)
    expect(rows[0].amount).toBe(-87.43);
    // Positive amount = credit (money coming in)
    expect(rows[3].amount).toBe(4500.0);
  });

  it("treats negative amounts as debits (money spent)", async () => {
    const rows = await parseCSV(CSV_FIXTURE);

    const debits = rows.filter((r) => r.amount < 0);
    const credits = rows.filter((r) => r.amount > 0);

    // 8 debits (purchases + payments), 2 credits (salary + interest)
    expect(debits).toHaveLength(8);
    expect(credits).toHaveLength(2);
  });

  it("extracts category when available", async () => {
    const rows = await parseCSV(CSV_FIXTURE);

    expect(rows[0].category).toBe("Groceries");
    expect(rows[3].category).toBe("Income");
  });
});

describe("detectBankFormat", () => {
  it("detects Chase format from header line", async () => {
    const format = await detectBankFormat(CSV_FIXTURE);

    expect(format).not.toBeNull();
    expect(format!.name).toBe("Chase");
  });

  it("returns null for unrecognized format", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "clawbooks-csv-"));
    const unknownFile = join(tempDir, "unknown.csv");
    await writeFile(unknownFile, "Ref,Val,Note\n001,100.00,Test\n", "utf-8");

    try {
      const format = await detectBankFormat(unknownFile);
      expect(format).toBeNull();
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
