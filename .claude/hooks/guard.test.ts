import { describe, expect, it } from "vitest";
import { decide, isEnvPath, parseEvent, stagesTooMuch } from "./guard.mjs";

const ROOT = "/repo";
const dirs = new Set(["docs", "supabase/functions/fh-jobs", "src"]);
const isDir = (p: string) => dirs.has(p.replace(/\/$/, ""));
const bash = (command: string) => decide("Bash", { command }, ROOT, isDir).allow;

describe("env files", () => {
  it("refuses file tools on any env file", () => {
    for (const p of [".env", ".env.local", "/repo/.env.production", "apps/web/.env.test"]) {
      expect(isEnvPath(p)).toBe(true);
      expect(decide("Read", { file_path: p }, ROOT, isDir).allow).toBe(false);
      expect(decide("Write", { file_path: p }, ROOT, isDir).allow).toBe(false);
    }
  });
  it("refuses shell commands that name an env file, however they touch it", () => {
    // 2026-11-10: `cp ../dbs-a5/.env.local .env.local` got past the Read/Edit deny rules
    expect(bash("cp ~/projects/dbs-a5/.env.local .env.local")).toBe(false);
    expect(bash("cat .env")).toBe(false);
    expect(bash("grep -c GEMINI .env.local")).toBe(false);
    expect(bash("source ./.env && npm test")).toBe(false);
  });
  it("refuses shell globs that would reach an env file (security pass, 2026-12-01)", () => {
    expect(bash("cat .e*")).toBe(false);
    expect(bash("cat .env*")).toBe(false);
    expect(bash("head apps/web/.en?.local")).toBe(false);
    expect(bash("cp .e[n]v.local /tmp/x")).toBe(false);
    expect(bash("cat apps/web/.env.loc*")).toBe(false);
    expect(bash("cat .env{,.local}")).toBe(false);
    expect(bash("cat .{env,x}")).toBe(false);
    expect(decide("Grep", { pattern: "KEY", glob: "{.env,x}" }, ROOT, isDir).allow).toBe(false);
    expect(decide("Glob", { pattern: "**/{.env,.envrc}" }, ROOT, isDir).allow).toBe(false);
  });
  it("refuses Grep and Glob aimed at env files (security pass, 2026-12-01)", () => {
    expect(decide("Grep", { pattern: "KEY", path: ".env.local" }, ROOT, isDir).allow).toBe(false);
    expect(decide("Grep", { pattern: "KEY", glob: ".env*" }, ROOT, isDir).allow).toBe(false);
    expect(decide("Grep", { pattern: "KEY", path: "apps/web", glob: "**/.env.*" }, ROOT, isDir).allow).toBe(false);
    expect(decide("Glob", { pattern: "**/.env*" }, ROOT, isDir).allow).toBe(false);
    expect(decide("Glob", { pattern: ".e*" }, ROOT, isDir).allow).toBe(false);
    expect(decide("Grep", { pattern: "process.env", path: "apps/web/src" }, ROOT, isDir).allow).toBe(true);
    expect(decide("Glob", { pattern: "**/*.ts" }, ROOT, isDir).allow).toBe(true);
  });
  it("lets through things that only look similar", () => {
    expect(isEnvPath("src/lib/env.ts")).toBe(false);
    expect(bash("node -e 'console.log(process.env.HOME)'")).toBe(true);
    expect(bash("npm run dev -- --environment test")).toBe(true);
    expect(decide("Edit", { file_path: "README.md" }, ROOT, isDir).allow).toBe(true);
    expect(bash("ls -la .eslintrc.json .editorconfig")).toBe(true);
    expect(bash("git log --oneline -3")).toBe(true);
  });
});

describe("staging", () => {
  it("refuses adding everything, a directory, or committing all tracked changes", () => {
    for (const c of ["git add -A", "git add --all", "git add .", "git add -u", "git add docs/", "git add docs",
      "git status && git add supabase/functions/fh-jobs", "git add", "git commit -am 'x'", "git commit -a -m x",
      "git -C /repo add ."]) {
      expect(stagesTooMuch(c, ROOT, isDir), c).toBe(true);
      expect(bash(c), c).toBe(false);
    }
  });
  it("allows adding files by name and ordinary commits", () => {
    for (const c of ["git add README.md docs/v1-plan.md", "git add supabase/functions/fh-jobs/index.ts && git commit -m 'feat: x'",
      "git commit -m 'docs: add a thing'", "git commit --amend -m x", "git status --short", "echo add -A"]) {
      expect(bash(c), c).toBe(true);
    }
  });
});

describe("an event the hook cannot read", () => {
  it("is refused, not allowed (security pass, 2026-12-01: the hook used to fail open)", () => {
    expect(parseEvent("not json")).toBeNull();
    expect(parseEvent("")).toBeNull();
    expect(parseEvent("[]")).toBeNull();
    expect(parseEvent('{"tool_name":"Read","tool_input":{"file_path":"a"}}')).toEqual({ tool_name: "Read", tool_input: { file_path: "a" } });
  });
});
