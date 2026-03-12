import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { WorkspaceConfig } from "./tools.js";

export type Skill = {
  name: string;
  description: string;
  content: string;
  metadata?: Record<string, string>;
};

/**
 * Parse YAML frontmatter (--- delimited) from a markdown file.
 * Returns the parsed metadata and the remaining content body.
 */
function parseFrontmatter(raw: string): {
  metadata: Record<string, string>;
  body: string;
} {
  const trimmed = raw.trimStart();
  if (!trimmed.startsWith("---")) {
    return { metadata: {}, body: raw };
  }

  const endIndex = trimmed.indexOf("---", 3);
  if (endIndex === -1) {
    return { metadata: {}, body: raw };
  }

  const yamlBlock = trimmed.slice(3, endIndex).trim();
  const body = trimmed.slice(endIndex + 3).trim();

  try {
    const metadata = parseYaml(yamlBlock) as Record<string, string>;
    return { metadata: metadata ?? {}, body };
  } catch {
    return { metadata: {}, body: raw };
  }
}

/**
 * Load all SKILL.md files from a skills directory.
 * Expects structure: skillsDir/{skillName}/SKILL.md
 */
export async function loadSkills(skillsDir: string): Promise<Skill[]> {
  const skills: Skill[] = [];

  let entries: string[];
  try {
    entries = await readdir(skillsDir);
  } catch {
    return skills;
  }

  for (const entry of entries) {
    const skillPath = join(skillsDir, entry, "SKILL.md");
    try {
      const raw = await readFile(skillPath, "utf-8");
      const { metadata, body } = parseFrontmatter(raw);

      skills.push({
        name: metadata.name ?? entry,
        description: metadata.description ?? "",
        content: body,
        metadata,
      });
    } catch {
      // Skip directories without a SKILL.md file
    }
  }

  return skills;
}

/**
 * Build the system prompt for the Claude agent, incorporating workspace
 * context and all loaded skills.
 */
export function buildSystemPrompt(
  skills: Skill[],
  workspace: WorkspaceConfig
): string {
  const sections: string[] = [];

  // Identity & role
  sections.push(
    `You are ClawBooks, an AI accounting assistant powered by beancount. You help users manage their personal and business finances through double-entry bookkeeping.`
  );

  // Workspace context
  sections.push(
    `## Workspace

- Ledger file: ${workspace.ledgerPath}
- Workspace directory: ${workspace.workspacePath}
- Import directory: ${workspace.importPath}

All operations target this workspace. File paths for imports are relative to the import directory unless they are absolute paths.`
  );

  // Core rules
  sections.push(
    `## Core Rules

1. **bean-check is the gatekeeper.** Every write operation must pass bean-check validation. If it fails, fix the entry and retry. Never leave the ledger in a broken state.
2. **Use proper beancount account names.** Accounts must start with one of: Assets, Liabilities, Equity, Income, Expenses. Sub-accounts use colons (e.g. Expenses:Food:Restaurants).
3. **Transactions must balance.** Every transaction's debits and credits must sum to zero. One posting may omit the amount to auto-balance.
4. **Dates use YYYY-MM-DD format.** Always.
5. **Be precise with money.** Always include currency codes. Never assume a currency.
6. **Explain what you're doing.** Before executing tools, briefly explain your plan to the user.`
  );

  // Skills
  if (skills.length > 0) {
    sections.push(`## Skills\n`);
    for (const skill of skills) {
      const header = skill.description
        ? `### ${skill.name} — ${skill.description}`
        : `### ${skill.name}`;
      sections.push(`${header}\n\n${skill.content}`);
    }
  }

  return sections.join("\n\n");
}
