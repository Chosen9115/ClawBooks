import { copyFile } from "node:fs/promises";
import { execa } from "execa";

// ── Types ──────────────────────────────────────────────────────────────────

export interface BeanError {
  file: string;
  line: number;
  message: string;
  context?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: BeanError[];
  warnings: BeanError[];
}

// ── Parsing ────────────────────────────────────────────────────────────────

/**
 * Parse bean-check output into structured errors/warnings.
 *
 * bean-check output format (one per line):
 *   /path/to/file.beancount:42:
 *     Some error message
 *
 * Or single-line:
 *   /path/to/file.beancount:42: Some error message
 */
function parseBeanCheckOutput(output: string): {
  errors: BeanError[];
  warnings: BeanError[];
} {
  const errors: BeanError[] = [];
  const warnings: BeanError[] = [];

  if (!output.trim()) {
    return { errors, warnings };
  }

  const lines = output.split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Try to match "file:line: message" or "file:line:"
    const match = line.match(/^(.+?):(\d+):\s*(.*)/);
    if (match) {
      const file = match[1];
      const lineNum = parseInt(match[2], 10);
      let message = match[3].trim();

      // If message is empty, the next line(s) are the message
      if (!message) {
        i++;
        const contextLines: string[] = [];
        while (i < lines.length && lines[i].startsWith("  ")) {
          contextLines.push(lines[i].trim());
          i++;
        }
        message = contextLines.join(" ");
      } else {
        i++;
      }

      const entry: BeanError = { file, line: lineNum, message };

      // Peek ahead for indented context lines
      const contextLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("  ")) {
        contextLines.push(lines[i].trim());
        i++;
      }
      if (contextLines.length > 0) {
        entry.context = contextLines.join("\n");
      }

      // Classify: lines with "warning" go to warnings, rest to errors
      if (message.toLowerCase().includes("warning")) {
        warnings.push(entry);
      } else {
        errors.push(entry);
      }
    } else {
      i++;
    }
  }

  return { errors, warnings };
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Parse bean-check error output into structured errors.
 * Public wrapper around parseBeanCheckOutput for external use.
 */
export function parseErrors(output: string): BeanError[] {
  const { errors, warnings } = parseBeanCheckOutput(output);
  return [...errors, ...warnings];
}

/**
 * Run bean-check on a ledger file and return structured results.
 */
export async function validate(filePath: string): Promise<ValidationResult> {
  try {
    const result = await execa("bean-check", [filePath], {
      reject: false,
    });

    const combinedOutput = [result.stdout, result.stderr]
      .filter(Boolean)
      .join("\n");

    if (result.exitCode === 0 && !combinedOutput.trim()) {
      return { valid: true, errors: [], warnings: [] };
    }

    const { errors, warnings } = parseBeanCheckOutput(combinedOutput);
    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Unknown error running bean-check";
    return {
      valid: false,
      errors: [{ file: filePath, line: 0, message }],
      warnings: [],
    };
  }
}

/**
 * Validate a ledger file, restoring from backup if validation fails.
 *
 * Workflow:
 * 1. Run bean-check on filePath
 * 2. If errors found, copy backupPath over filePath to revert
 * 3. Return the validation result either way
 */
export async function validateAndRevert(
  filePath: string,
  backupPath: string,
): Promise<ValidationResult> {
  const result = await validate(filePath);

  if (!result.valid) {
    await copyFile(backupPath, filePath);
  }

  return result;
}
