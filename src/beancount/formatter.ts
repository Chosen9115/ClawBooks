import { readFile, writeFile } from "node:fs/promises";
import { execa } from "execa";

/**
 * Run bean-format on a ledger file and return the formatted content.
 *
 * Does not modify the original file.
 */
export async function format(filePath: string): Promise<string> {
  try {
    const result = await execa("bean-format", [filePath], {
      reject: false,
    });

    if (result.exitCode !== 0) {
      const errorMsg = result.stderr || result.stdout || "bean-format failed";
      throw new Error(`bean-format error (exit ${result.exitCode}): ${errorMsg}`);
    }

    return result.stdout;
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message.startsWith("bean-format error")
    ) {
      throw error;
    }
    const message =
      error instanceof Error ? error.message : "Unknown error running bean-format";
    throw new Error(`bean-format failed: ${message}`);
  }
}

/**
 * Format a ledger file in place.
 *
 * Reads the file, runs bean-format, writes the result back.
 */
export async function formatInPlace(filePath: string): Promise<void> {
  const formatted = await format(filePath);
  await writeFile(filePath, formatted, "utf-8");
}
