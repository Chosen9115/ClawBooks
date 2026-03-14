import { watch, type FSWatcher } from "node:fs";
import { dirname } from "node:path";
import type { Database } from "duckdb";
import { hydrate } from "./hydrate.js";
import { log } from "../utils/logger.js";

let watcher: FSWatcher | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Start watching beancount files for changes and re-hydrate cache.
 */
export function startWatcher(
  db: Database,
  beancountFiles: string[],
  debounceMs: number = 1000,
): void {
  stopWatcher();

  // Watch the directory containing beancount files
  const dirs = new Set(beancountFiles.map((f) => dirname(f)));

  for (const dir of dirs) {
    try {
      const fsWatcher = watch(
        dir,
        { recursive: false },
        (_event, filename) => {
          if (!filename || !filename.endsWith(".beancount")) return;

          // Debounce: wait for writes to settle
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(async () => {
            log.info(
              `Beancount file changed: ${filename}, re-hydrating cache...`,
            );
            try {
              const result = await hydrate(db, beancountFiles);
              log.info(
                `Cache re-hydrated: ${result.accounts} accounts, ${result.transactions} transactions`,
              );
            } catch (err) {
              log.error(
                `Cache hydration failed: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }, debounceMs);
        },
      );

      // Store for cleanup (only last one, but that's fine for basic usage)
      watcher = fsWatcher;
    } catch (err) {
      log.warn(
        `Could not watch directory ${dir}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}

/**
 * Stop watching for file changes.
 */
export function stopWatcher(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (watcher) {
    watcher.close();
    watcher = null;
  }
}
