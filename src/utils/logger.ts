/**
 * Structured logger that writes to stderr to avoid interfering with ink's stdout.
 * Respects LOG_LEVEL env var: debug | info | warn | error (default: info).
 */

import chalk from "chalk";

const LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
} as const;

type LogLevel = keyof typeof LEVELS;

function getLevel(): number {
  const env = (process.env.LOG_LEVEL ?? "info").toLowerCase();
  return LEVELS[env as LogLevel] ?? LEVELS.info;
}

function write(level: LogLevel, msg: string): void {
  if (LEVELS[level] < getLevel()) return;

  const timestamp = new Date().toISOString().slice(11, 23);
  let prefix: string;

  switch (level) {
    case "debug":
      prefix = chalk.gray(`[${timestamp}] DBG`);
      break;
    case "info":
      prefix = chalk.blue(`[${timestamp}] INF`);
      break;
    case "warn":
      prefix = chalk.yellow(`[${timestamp}] WRN`);
      break;
    case "error":
      prefix = chalk.red(`[${timestamp}] ERR`);
      break;
  }

  process.stderr.write(`${prefix} ${msg}\n`);
}

export const log = {
  debug: (msg: string) => write("debug", msg),
  info: (msg: string) => write("info", msg),
  warn: (msg: string) => write("warn", msg),
  error: (msg: string) => write("error", msg),
};
