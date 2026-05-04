import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

const ignoredDirs = new Set([
  ".git",
  "dist",
  "node_modules",
  ".symphony",
  ".supabase",
]);

const ignoredFiles = new Set([
  "package-lock.json",
  "bun.lockb",
]);

const allowedPlaceholderFragments = [
  "your_",
  "placeholder",
  "example",
  "$STACK_T_LINEAR_API_KEY",
  "lin_api_your_stack_t_token",
];

const secretPatterns = [
  {
    label: "Linear API key",
    pattern: /\blin_api_[A-Za-z0-9_-]{12,}\b/g,
  },
  {
    label: "Supabase personal access token",
    pattern: /\bsbp_[A-Za-z0-9]{20,}\b/g,
  },
  {
    label: "Supabase service-role JWT",
    pattern: /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/g,
  },
  {
    label: "OpenAI API key",
    pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  },
  {
    label: "Slack token",
    pattern: /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/g,
  },
];

function shouldIgnoreFile(relativePath) {
  if (ignoredFiles.has(path.basename(relativePath))) {
    return true;
  }

  if (relativePath === ".env" || relativePath === ".env.local") {
    return true;
  }

  if (relativePath.endsWith(".env") || relativePath.endsWith(".env.local")) {
    return true;
  }

  return false;
}

async function listFiles(dir = root) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relativePath = path.relative(root, fullPath);

    if (entry.isDirectory()) {
      if (ignoredDirs.has(entry.name)) {
        continue;
      }

      files.push(...await listFiles(fullPath));
      continue;
    }

    if (!entry.isFile() || shouldIgnoreFile(relativePath)) {
      continue;
    }

    const fileStat = await stat(fullPath);
    if (fileStat.size > 1_000_000) {
      continue;
    }

    files.push({ fullPath, relativePath });
  }

  return files;
}

function isAllowedPlaceholder(value) {
  return allowedPlaceholderFragments.some((fragment) => value.includes(fragment));
}

const findings = [];

for (const file of await listFiles()) {
  const source = await readFile(file.fullPath, "utf8").catch(() => "");

  for (const { label, pattern } of secretPatterns) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      const value = match[0];
      if (isAllowedPlaceholder(value)) {
        continue;
      }

      const line = source.slice(0, match.index).split("\n").length;
      findings.push(`${file.relativePath}:${line} ${label}`);
    }
  }
}

assert.deepEqual(findings, [], `Potential committed secrets found:\n${findings.join("\n")}`);

console.log("Secret hygiene verification passed.");
