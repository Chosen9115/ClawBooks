import { join } from "node:path";

/**
 * Get the workspace path from environment or default.
 * Users set CLAWBOOKS_WORKSPACE env var to point to their beancount workspace.
 */
export function getWorkspacePath(): string {
  return process.env.CLAWBOOKS_WORKSPACE ?? process.cwd();
}

export function getLedgerPath(): string {
  const workspace = getWorkspacePath();
  return join(workspace, "main.beancount");
}
