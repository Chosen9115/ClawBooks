import type { Database } from "duckdb";
import { runExec } from "./db.js";

export async function createSchema(db: Database): Promise<void> {
  await runExec(
    db,
    `
    CREATE TABLE IF NOT EXISTS transactions (
      id VARCHAR PRIMARY KEY,
      date DATE NOT NULL,
      flag VARCHAR DEFAULT '*',
      payee VARCHAR,
      narration VARCHAR NOT NULL,
      tags VARCHAR[],
      links VARCHAR[],
      source_file VARCHAR,
      source_line INTEGER
    );

    CREATE TABLE IF NOT EXISTS postings (
      id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid()::VARCHAR,
      transaction_id VARCHAR NOT NULL REFERENCES transactions(id),
      account VARCHAR NOT NULL,
      amount DOUBLE,
      currency VARCHAR,
      cost_number DOUBLE,
      cost_currency VARCHAR,
      price_number DOUBLE,
      price_currency VARCHAR
    );

    CREATE TABLE IF NOT EXISTS accounts (
      name VARCHAR PRIMARY KEY,
      type VARCHAR NOT NULL,
      open_date DATE NOT NULL,
      close_date DATE,
      currencies VARCHAR[],
      parent VARCHAR
    );

    CREATE TABLE IF NOT EXISTS bank_connections (
      id VARCHAR PRIMARY KEY,
      provider VARCHAR NOT NULL,
      name VARCHAR NOT NULL,
      mapped_account VARCHAR,
      last_sync TIMESTAMP,
      status VARCHAR DEFAULT 'pending',
      config_json VARCHAR
    );

    CREATE TABLE IF NOT EXISTS sync_transactions (
      id VARCHAR PRIMARY KEY,
      connection_id VARCHAR REFERENCES bank_connections(id),
      date DATE NOT NULL,
      description VARCHAR NOT NULL,
      amount DOUBLE NOT NULL,
      currency VARCHAR DEFAULT 'USD',
      status VARCHAR DEFAULT 'pending',
      suggested_account VARCHAR,
      confidence DOUBLE
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id VARCHAR PRIMARY KEY,
      number VARCHAR NOT NULL,
      date DATE NOT NULL,
      due_date DATE NOT NULL,
      client VARCHAR NOT NULL,
      amount DOUBLE NOT NULL,
      currency VARCHAR DEFAULT 'USD',
      status VARCHAR DEFAULT 'draft',
      line_items_json VARCHAR
    );

    CREATE TABLE IF NOT EXISTS receipts (
      id VARCHAR PRIMARY KEY,
      date DATE NOT NULL,
      vendor VARCHAR NOT NULL,
      amount DOUBLE NOT NULL,
      currency VARCHAR DEFAULT 'USD',
      source VARCHAR NOT NULL,
      linked_transaction_id VARCHAR,
      file_path VARCHAR
    );
  `,
  );
}
