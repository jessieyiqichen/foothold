#!/usr/bin/env node
/** PreToolUse hook for Foothold: the two rules that must never be missed (docs/ownership.md, AGENTS.md).
 *  1. Agents never touch env files, by any tool or shell command. The keys in them are the user's to place.
 *  2. Staging names files one by one: no `git add -A`, `git add .`, a whole directory, or `git commit -a`.
 *     Another agent's uncommitted work may be sitting in the tree.
 *  Claude Code runs this before every file tool and Bash call; exit 2 refuses the call and hands the reason back.
 *  A shell command is judged by its text, so this is a net, not a proof. */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ENV_REASON =
  "Blocked by the Foothold hook: agents do not read, copy or write env files (AGENTS.md, Never). Tell the user what is needed and let them place it.";
const ADD_REASON =
  "Blocked by the Foothold hook: stage files by name, one by one (docs/ownership.md). No `git add -A`, `git add .`, a directory, or `git commit -a`. Run `git status --short` first and add only your own files.";

const FILE_TOOLS = { Read: "file_path", Edit: "file_path", Write: "file_path", MultiEdit: "file_path", NotebookEdit: "notebook_path" };

/** ".env", ".env.local", "dir/.env.production" as a path token. Not "process.env" or "environment". */
const ENV_TOKEN = /(^|[\s"'`=(;|&<>/{,])\.env(\.[A-Za-z0-9_-]+)?($|[\s"'`);|&<>{},])/m;
/** A shell or file glob that could expand to an env file: ".e*", ".en?", ".env*", ".env.*", ".e[n]v", ".env{,.local}", ".{env,x}" (security pass, 2026-12-01). */
const ENV_GLOB = /(^|[\s"'`=(;|&<>/{,])\.e(n(v(\.[A-Za-z0-9_-]*)?)?)?[*?[{]|(^|[\s"'`=(;|&<>/])\.\{[^}]*\benv/m;

/** Grep and Glob: the fields that name where to look (never Grep's search pattern, which may say "process.env"). */
const SEARCH_TOOLS = { Grep: ["path", "glob"], Glob: ["pattern", "path"] };

export const isEnvPath = (filePath) =>
  typeof filePath === "string" && /^\.env(\.[A-Za-z0-9_-]+)?$/.test(path.basename(filePath));

/** A path or glob that names or could match an env file. */
const reachesEnv = (value) => typeof value === "string" && (isEnvPath(value) || ENV_TOKEN.test(value) || ENV_GLOB.test(value));

/** The arguments of each `git add` in a command line, split on shell separators. */
function gitAddArgs(command) {
  const out = [];
  for (const part of command.split(/&&|\|\||[;|\n]/)) {
    const m = part.match(/\bgit\s+(?:-C\s+\S+\s+)?add(?:\s+(.*))?$/);
    if (m) out.push((m[1] ?? "").trim().split(/\s+/).filter(Boolean).map((a) => a.replace(/^["']|["']$/g, "")));
  }
  return out;
}

function isDirectory(p, root) {
  try {
    return fs.statSync(path.resolve(root, p)).isDirectory();
  } catch {
    return false; // a path that does not exist is not a directory we can stage
  }
}

export function stagesTooMuch(command, root, isDir = isDirectory) {
  if (/\bgit\s+(?:-C\s+\S+\s+)?commit\s+(?:\S+\s+)*-[a-zA-Z]*a[a-zA-Z]*(\s|$)/.test(command)) return true;
  for (const args of gitAddArgs(command)) {
    if (args.length === 0) return true;
    for (const a of args) {
      if (["-A", "--all", "-u", "--update", ".", "*", ":/"].includes(a)) return true;
      if (!a.startsWith("-") && (a.endsWith("/") || isDir(a, root))) return true;
    }
  }
  return false;
}

/** @returns {{allow: boolean, reason: string}} */
export function decide(toolName, toolInput, root, isDir = isDirectory) {
  const input = toolInput ?? {};
  const field = FILE_TOOLS[toolName];
  if (field) return isEnvPath(input[field]) ? { allow: false, reason: ENV_REASON } : { allow: true, reason: "" };
  const searchFields = SEARCH_TOOLS[toolName];
  if (searchFields) return searchFields.some((f) => reachesEnv(input[f])) ? { allow: false, reason: ENV_REASON } : { allow: true, reason: "" };
  if (toolName === "Bash") {
    const command = typeof input.command === "string" ? input.command : "";
    if (ENV_TOKEN.test(command) || ENV_GLOB.test(command)) return { allow: false, reason: ENV_REASON };
    if (stagesTooMuch(command, root, isDir)) return { allow: false, reason: ADD_REASON };
  }
  return { allow: true, reason: "" };
}

/** The hook event, or null when it is not a JSON object: an event the hook cannot read is refused, never allowed
 *  (security pass, 2026-12-01: it used to let the call through). */
export function parseEvent(raw) {
  try {
    const event = JSON.parse(raw);
    return event && typeof event === "object" && !Array.isArray(event) ? event : null;
  } catch {
    return null;
  }
}

async function main() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  const event = parseEvent(raw);
  if (event === null) {
    console.error("Blocked by the Foothold hook: it could not read this call, so it refuses it rather than guess.");
    process.exit(2);
  }
  const root = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
  const verdict = decide(event.tool_name, event.tool_input, root);
  if (!verdict.allow) {
    console.error(verdict.reason);
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
