import { describe, it, expect, vi, beforeEach } from "vitest";
import { resolve } from "node:path";
import { validate, parseErrors } from "@/beancount/validator";

const SAMPLE_PATH = resolve(__dirname, "../../fixtures/sample.beancount");
const INVALID_PATH = resolve(__dirname, "../../fixtures/invalid.beancount");

async function which(cmd: string): Promise<string | null> {
  try {
    const { execaCommand } = await import("execa");
    const result = await execaCommand(`which ${cmd}`);
    return result.stdout.trim();
  } catch {
    return null;
  }
}

describe("validate", () => {
  let hasBeancheck: string | null;

  beforeEach(async () => {
    hasBeancheck = await which("bean-check");
  });

  it("returns valid=true for a correct beancount file", async () => {
    if (!hasBeancheck) {
      console.log("Skipping: bean-check not installed");
      return;
    }

    const result = await validate(SAMPLE_PATH);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("returns valid=false with errors for an invalid beancount file", async () => {
    if (!hasBeancheck) {
      console.log("Skipping: bean-check not installed");
      return;
    }

    const result = await validate(INVALID_PATH);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("parseErrors", () => {
  it("parses bean-check error output into structured errors", () => {
    const beanCheckOutput = [
      "/tmp/ledger.beancount:8: Transaction does not balance",
      "/tmp/ledger.beancount:13: Invalid account name 'Expneses:Rnt'",
    ].join("\n");

    const errors = parseErrors(beanCheckOutput);

    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatchObject({
      file: "/tmp/ledger.beancount",
      line: 8,
      message: expect.stringContaining("balance"),
    });
    expect(errors[1]).toMatchObject({
      file: "/tmp/ledger.beancount",
      line: 13,
      message: expect.stringContaining("Expneses:Rnt"),
    });
  });

  it("returns empty array for empty output (no errors)", () => {
    const errors = parseErrors("");
    expect(errors).toHaveLength(0);
  });

  it("handles output with extra whitespace and blank lines", () => {
    const beanCheckOutput = `
  /tmp/ledger.beancount:5: Some error here

  /tmp/ledger.beancount:10: Another error

`;
    const errors = parseErrors(beanCheckOutput);
    expect(errors).toHaveLength(2);
  });
});
