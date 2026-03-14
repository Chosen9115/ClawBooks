/**
 * Workspace configuration: detect, load, and initialize ClawBooks workspaces.
 */

import { existsSync } from "node:fs";
import { readdir, mkdir, copyFile } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";
import { log } from "./logger.js";

// ── Types ───────────────────────────────────────────────────────────────────

export type WorkspaceConfig = {
  /** Absolute path to main.beancount */
  ledgerPath: string;
  /** Absolute path to the workspace root directory */
  workspacePath: string;
  /** Absolute path to the imports directory */
  importPath: string;
  /** Absolute path to .clawbooks config directory */
  configPath: string;
};

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Walk up from `startPath` looking for main.beancount.
 * Returns the absolute path to the file, or null if not found.
 */
export function findLedger(startPath: string): string | null {
  let dir = resolve(startPath);
  const root = dirname(dir) === dir ? dir : "/"; // filesystem root

  while (true) {
    const candidate = join(dir, "main.beancount");
    if (existsSync(candidate)) {
      return candidate;
    }
    const parent = dirname(dir);
    if (parent === dir) break; // reached filesystem root
    dir = parent;
  }

  return null;
}

/**
 * Load workspace configuration from a directory.
 * Looks for main.beancount in the workspace path or walks up to find it.
 * Throws if no ledger file is found.
 */
export function loadConfig(workspacePath: string): WorkspaceConfig {
  const resolved = resolve(workspacePath);
  const ledgerPath = findLedger(resolved);

  if (!ledgerPath) {
    throw new Error(
      `No main.beancount found in ${resolved} or any parent directory.\n` +
        `Run "clawbooks init" to create a new workspace.`
    );
  }

  const wsRoot = dirname(ledgerPath);

  return {
    ledgerPath,
    workspacePath: wsRoot,
    importPath: join(wsRoot, "imports"),
    configPath: join(wsRoot, ".clawbooks"),
  };
}

// ── Templates ───────────────────────────────────────────────────────────────

const TEMPLATES_DIR = new URL("../../templates", import.meta.url).pathname;

const WORKSPACE_DIRS = ["imports", "documents", ".clawbooks", ".clawbooks/history"];

/**
 * Initialize a new ClawBooks workspace at `targetPath`.
 *
 * Creates the directory structure and copies template beancount files.
 * @param targetPath - Directory where the workspace will be created
 * @param template - Template name: "personal" (default) or "business"
 */
export async function initWorkspace(
  targetPath: string,
  template: string = "personal"
): Promise<void> {
  const target = resolve(targetPath);

  // Refuse to overwrite an existing workspace
  if (existsSync(join(target, "main.beancount"))) {
    throw new Error(
      `A workspace already exists at ${target} (main.beancount found).`
    );
  }

  // Validate template
  const templateFile = join(TEMPLATES_DIR, `${template}.beancount`);
  if (!existsSync(templateFile)) {
    const available = (await readdir(TEMPLATES_DIR))
      .filter((f) => f.endsWith(".beancount"))
      .map((f) => f.replace(".beancount", ""));
    throw new Error(
      `Unknown template "${template}". Available: ${available.join(", ")}`
    );
  }

  log.info(`Initializing workspace at ${target} with "${template}" template`);

  // Create directory structure
  for (const dir of WORKSPACE_DIRS) {
    await mkdir(join(target, dir), { recursive: true });
  }

  // Copy main ledger template
  await copyFile(templateFile, join(target, "main.beancount"));

  // Copy chart of accounts if it exists
  const coaFile = join(TEMPLATES_DIR, "accounts", `${template}-coa.beancount`);
  if (existsSync(coaFile)) {
    await copyFile(coaFile, join(target, "accounts.beancount"));
  }

  log.info("Workspace initialized successfully");
}
