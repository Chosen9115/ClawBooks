/**
 * Fava process management: start, stop, and check the Fava web UI.
 */

import type { ChildProcess } from "node:child_process";
import { createConnection } from "node:net";
import { execa, type ResultPromise } from "execa";
import { log } from "../utils/logger.js";

// ── Types ───────────────────────────────────────────────────────────────────

export type FavaProcess = {
  process: ChildProcess;
  port: number;
  url: string;
};

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Check if a port is already in use.
 */
export async function isFavaRunning(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: "127.0.0.1" });
    socket.setTimeout(500);

    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });

    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });

    socket.on("error", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

/**
 * Wait until fava is accepting connections, with a timeout.
 */
async function waitForReady(port: number, timeoutMs: number = 10000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isFavaRunning(port)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Fava did not start within ${timeoutMs / 1000}s on port ${port}`);
}

/**
 * Spawn a Fava process serving the given ledger file.
 *
 * @param ledgerPath - Absolute path to the main.beancount file
 * @param port - Port to serve on (default 5000)
 * @returns A FavaProcess handle for later management
 */
export async function startFava(
  ledgerPath: string,
  port: number = 5000
): Promise<FavaProcess> {
  // Check if something is already on that port
  if (await isFavaRunning(port)) {
    throw new Error(
      `Port ${port} is already in use. Fava may already be running, or choose a different port with --port.`
    );
  }

  log.info(`Starting Fava on port ${port} for ${ledgerPath}`);

  const subprocess = execa("fava", [ledgerPath, "--port", String(port)], {
    stdio: ["ignore", "pipe", "pipe"],
    cleanup: true, // kill on parent exit
  }) as ResultPromise;

  // Capture early stderr for error reporting
  let stderrOutput = "";
  subprocess.stderr?.on("data", (chunk: Buffer) => {
    stderrOutput += chunk.toString();
  });

  // If the process exits immediately, something is wrong
  const earlyExit = new Promise<never>((_, reject) => {
    subprocess.on("exit", (code) => {
      reject(
        new Error(
          `Fava exited immediately with code ${code}.\n${stderrOutput.trim()}`
        )
      );
    });
  });

  const url = `http://localhost:${port}`;

  // Race: either fava becomes ready, or it crashes
  await Promise.race([waitForReady(port), earlyExit]);

  log.info(`Fava is running at ${url}`);

  // Auto-open browser
  try {
    const openCmd =
      process.platform === "darwin"
        ? "open"
        : process.platform === "win32"
          ? "start"
          : "xdg-open";
    await execa(openCmd, [url]);
  } catch {
    // Non-fatal: browser open is best-effort
    log.warn("Could not auto-open browser");
  }

  return {
    process: subprocess as unknown as ChildProcess,
    port,
    url,
  };
}

/**
 * Stop a running Fava process.
 */
export async function stopFava(proc: FavaProcess): Promise<void> {
  log.info(`Stopping Fava on port ${proc.port}`);

  if (proc.process.killed) {
    return;
  }

  proc.process.kill("SIGTERM");

  // Give it a moment to shut down gracefully, then force kill
  await new Promise<void>((resolve) => {
    const timeout = setTimeout(() => {
      if (!proc.process.killed) {
        proc.process.kill("SIGKILL");
      }
      resolve();
    }, 3000);

    proc.process.on("exit", () => {
      clearTimeout(timeout);
      resolve();
    });
  });

  log.info("Fava stopped");
}
