#!/usr/bin/env node

/**
 * ClawBooks CLI — AI Agent Accountant
 *
 * Entry point: parses commands with commander and dispatches to
 * the ink chat app, fava server, or beancount utilities.
 */

import { Command } from "commander";
import chalk from "chalk";
import { resolve } from "node:path";
import { loadConfig, initWorkspace, findLedger } from "./utils/config.js";
import { log } from "./utils/logger.js";
import { validate } from "./beancount/validator.js";
import { startFava, stopFava } from "./fava/server.js";
import { execa } from "execa";

const program = new Command();

program
  .name("clawbooks")
  .description("AI Agent Accountant — beancount + Claude + Fava")
  .version("0.1.0")
  .option("-w, --workspace <path>", "workspace directory", process.cwd())
  .option("--api-key <key>", "Anthropic API key (or set ANTHROPIC_API_KEY)");

// ── Helper ──────────────────────────────────────────────────────────────────

function getApiKey(opts: { apiKey?: string }): string {
  const key = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!key) {
    console.error(
      chalk.red("Error: ") +
        "No API key provided. Set ANTHROPIC_API_KEY or use --api-key."
    );
    process.exit(1);
  }
  return key;
}

function resolveWorkspace(opts: { workspace?: string }): string {
  return resolve(opts.workspace ?? process.cwd());
}

// ── Default command: interactive chat ───────────────────────────────────────

program
  .command("chat", { isDefault: true })
  .description("Start interactive chat with your AI accountant")
  .action(async () => {
    const opts = program.opts();
    const apiKey = getApiKey(opts);
    const workspacePath = resolveWorkspace(opts);

    let config;
    try {
      config = loadConfig(workspacePath);
    } catch (err: unknown) {
      console.error(
        chalk.red("Error: ") +
          (err instanceof Error ? err.message : String(err))
      );
      process.exit(1);
    }

    log.info(`Starting chat in workspace: ${config.workspacePath}`);

    // Dynamic import to avoid loading ink/react unless needed
    const { renderApp } = await import("./cli/app.js");

    renderApp({
      apiKey,
      workspace: {
        ledgerPath: config.ledgerPath,
        workspacePath: config.workspacePath,
        importPath: config.importPath,
      },
      skillsDir: resolve(config.workspacePath, "..", "skills"),
    });
  });

// ── init ────────────────────────────────────────────────────────────────────

program
  .command("init [template]")
  .description("Initialize a new ClawBooks workspace")
  .option("-p, --path <dir>", "target directory", process.cwd())
  .action(async (template: string | undefined, cmdOpts: { path: string }) => {
    const targetPath = resolve(cmdOpts.path);

    try {
      await initWorkspace(targetPath, template ?? "personal");
      console.log(
        chalk.green("\u2713 ") +
          `Workspace initialized at ${chalk.bold(targetPath)}`
      );
      console.log(
        chalk.dim("  Run ") +
          chalk.cyan("clawbooks") +
          chalk.dim(" to start chatting with your AI accountant.")
      );
    } catch (err: unknown) {
      console.error(
        chalk.red("Error: ") +
          (err instanceof Error ? err.message : String(err))
      );
      process.exit(1);
    }
  });

// ── import ──────────────────────────────────────────────────────────────────

program
  .command("import <file>")
  .description("Import a bank CSV/OFX file")
  .action(async (file: string) => {
    const opts = program.opts();
    const apiKey = getApiKey(opts);
    const workspacePath = resolveWorkspace(opts);

    let config;
    try {
      config = loadConfig(workspacePath);
    } catch (err: unknown) {
      console.error(
        chalk.red("Error: ") +
          (err instanceof Error ? err.message : String(err))
      );
      process.exit(1);
    }

    const filePath = resolve(file);
    log.info(`Importing ${filePath} into workspace ${config.workspacePath}`);

    // Launch chat mode with the import as the first message
    const { renderApp } = await import("./cli/app.js");

    renderApp({
      apiKey,
      workspace: {
        ledgerPath: config.ledgerPath,
        workspacePath: config.workspacePath,
        importPath: config.importPath,
      },
      skillsDir: resolve(config.workspacePath, "..", "skills"),
    });

    // The import instruction will be sent as the first user message
    // by the agent when it sees the file path
    console.log(
      chalk.cyan("Importing: ") + chalk.bold(filePath)
    );
    console.log(
      chalk.dim(
        "The AI agent will guide you through categorizing transactions."
      )
    );
  });

// ── fava ────────────────────────────────────────────────────────────────────

program
  .command("fava")
  .description("Launch Fava web UI")
  .option("-p, --port <number>", "port number", "5000")
  .action(async (cmdOpts: { port: string }) => {
    const opts = program.opts();
    const workspacePath = resolveWorkspace(opts);
    const port = parseInt(cmdOpts.port, 10);

    if (isNaN(port) || port < 1 || port > 65535) {
      console.error(chalk.red("Error: ") + "Invalid port number.");
      process.exit(1);
    }

    let config;
    try {
      config = loadConfig(workspacePath);
    } catch (err: unknown) {
      console.error(
        chalk.red("Error: ") +
          (err instanceof Error ? err.message : String(err))
      );
      process.exit(1);
    }

    console.log(
      chalk.cyan("Starting Fava") +
        chalk.dim(` on port ${port}...`)
    );

    let proc;
    try {
      proc = await startFava(config.ledgerPath, port);
      console.log(
        chalk.green("\u2713 ") +
          `Fava is running at ${chalk.bold.underline(proc.url)}`
      );
      console.log(chalk.dim("  Press Ctrl+C to stop."));
    } catch (err: unknown) {
      console.error(
        chalk.red("Error: ") +
          (err instanceof Error ? err.message : String(err))
      );
      process.exit(1);
    }

    // Keep the process alive until Ctrl+C
    const shutdown = async () => {
      console.log(chalk.dim("\nShutting down Fava..."));
      await stopFava(proc);
      process.exit(0);
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  });

// ── check ───────────────────────────────────────────────────────────────────

program
  .command("check")
  .description("Run bean-check on the workspace ledger")
  .action(async () => {
    const opts = program.opts();
    const workspacePath = resolveWorkspace(opts);

    let config;
    try {
      config = loadConfig(workspacePath);
    } catch (err: unknown) {
      console.error(
        chalk.red("Error: ") +
          (err instanceof Error ? err.message : String(err))
      );
      process.exit(1);
    }

    console.log(
      chalk.dim("Checking ") + chalk.bold(config.ledgerPath) + chalk.dim("...")
    );

    const result = await validate(config.ledgerPath);

    if (result.valid && result.warnings.length === 0) {
      console.log(chalk.green("\u2713 ") + "Ledger is valid. No errors or warnings.");
      process.exit(0);
    }

    if (result.warnings.length > 0) {
      console.log(
        chalk.yellow(`\u26A0 ${result.warnings.length} warning(s):`)
      );
      for (const w of result.warnings) {
        console.log(
          chalk.yellow("  ") +
            chalk.dim(`${w.file}:${w.line}`) +
            ` ${w.message}`
        );
      }
    }

    if (result.errors.length > 0) {
      console.log(chalk.red(`\u2717 ${result.errors.length} error(s):`));
      for (const e of result.errors) {
        console.log(
          chalk.red("  ") +
            chalk.dim(`${e.file}:${e.line}`) +
            ` ${e.message}`
        );
        if (e.context) {
          console.log(chalk.dim(`    ${e.context}`));
        }
      }
      process.exit(1);
    }

    process.exit(0);
  });

// ── query ───────────────────────────────────────────────────────────────────

program
  .command("query <bql>")
  .description("Run a bean-query on the workspace ledger")
  .action(async (bql: string) => {
    const opts = program.opts();
    const workspacePath = resolveWorkspace(opts);

    let config;
    try {
      config = loadConfig(workspacePath);
    } catch (err: unknown) {
      console.error(
        chalk.red("Error: ") +
          (err instanceof Error ? err.message : String(err))
      );
      process.exit(1);
    }

    log.info(`Running query: ${bql}`);

    try {
      const result = await execa("bean-query", [config.ledgerPath, bql]);
      console.log(result.stdout);
      if (result.stderr) {
        console.error(chalk.yellow(result.stderr));
      }
    } catch (err: unknown) {
      if (err && typeof err === "object" && "stderr" in err) {
        console.error(chalk.red("Query error: ") + String((err as { stderr: string }).stderr));
      } else {
        console.error(
          chalk.red("Error: ") +
            (err instanceof Error ? err.message : String(err))
        );
      }
      process.exit(1);
    }
  });

// ── Parse and run ───────────────────────────────────────────────────────────

program.parse();
