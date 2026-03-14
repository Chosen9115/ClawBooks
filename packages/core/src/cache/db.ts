import { Database, OPEN_READWRITE, OPEN_CREATE } from "duckdb";
import { join } from "node:path";

let db: Database | null = null;

export function getDb(workspacePath: string): Database {
  if (db) return db;

  const dbPath = join(workspacePath, ".clawbooks", "cache.duckdb");
  db = new Database(dbPath, OPEN_READWRITE | OPEN_CREATE);
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

// Promisified query helper
export function runQuery(
  database: Database,
  sql: string,
  params: unknown[] = [],
): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    database.all(
      sql,
      ...params,
      (err: Error | null, rows: Record<string, unknown>[]) => {
        if (err) reject(err);
        else resolve(rows ?? []);
      },
    );
  });
}

export function runExec(database: Database, sql: string): Promise<void> {
  return new Promise((resolve, reject) => {
    database.exec(sql, (err: Error | null) => {
      if (err) reject(err);
      else resolve();
    });
  });
}
