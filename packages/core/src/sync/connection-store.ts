import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { parse, stringify } from "yaml";

// ── Types ──────────────────────────────────────────────────────────────────

export interface BankConnection {
  id: string;
  provider: "simplefin" | "csv";
  name: string;
  accessUrl?: string;
  mappedAccount: string;
  lastSync?: string;
  status: "active" | "error" | "pending";
}

interface ConnectionsFile {
  connections: BankConnection[];
}

// ── Helpers ────────────────────────────────────────────────────────────────

async function readConnectionsFile(configPath: string): Promise<ConnectionsFile> {
  try {
    const content = await readFile(configPath, "utf-8");
    const parsed = parse(content) as ConnectionsFile | null;
    return parsed ?? { connections: [] };
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return { connections: [] };
    }
    throw err;
  }
}

async function writeConnectionsFile(
  configPath: string,
  data: ConnectionsFile,
): Promise<void> {
  await mkdir(dirname(configPath), { recursive: true });
  const yaml = stringify(data, { indent: 2 });
  await writeFile(configPath, yaml, "utf-8");
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Load all bank connections from the connections YAML file.
 */
export async function loadConnections(
  configPath: string,
): Promise<BankConnection[]> {
  const file = await readConnectionsFile(configPath);
  return file.connections;
}

/**
 * Save (upsert) a bank connection. If a connection with the same ID exists,
 * it is replaced; otherwise the new connection is appended.
 */
export async function saveConnection(
  configPath: string,
  connection: BankConnection,
): Promise<void> {
  const file = await readConnectionsFile(configPath);
  const idx = file.connections.findIndex((c) => c.id === connection.id);
  if (idx >= 0) {
    file.connections[idx] = connection;
  } else {
    file.connections.push(connection);
  }
  await writeConnectionsFile(configPath, file);
}

/**
 * Remove a bank connection by ID.
 */
export async function removeConnection(
  configPath: string,
  id: string,
): Promise<void> {
  const file = await readConnectionsFile(configPath);
  file.connections = file.connections.filter((c) => c.id !== id);
  await writeConnectionsFile(configPath, file);
}
