#!/usr/bin/env node
// Guard: in our project, stdout belongs to Armagetron's console.
// Any console.log / process.stdout.write outside src/log.ts will desync the
// game protocol. Run in CI; fail if a stray call is found.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../src/", import.meta.url).pathname;
// Files allowed to touch stdout: queue.ts is the single stdout writer in the
// codebase (drains commands to Armagetron's stdin). log.ts only writes to
// stderr but stays whitelisted for symmetry.
const allow = new Set(["log.ts", "queue.ts"]);
const patterns = [/\bconsole\.(log|info|warn|error|debug)\s*\(/, /process\.stdout\.write\s*\(/];

let bad = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else if (p.endsWith(".ts") && !allow.has(name)) {
      const text = readFileSync(p, "utf8");
      for (const re of patterns) {
        if (re.test(text)) bad.push(`${p}: ${re}`);
      }
    }
  }
}

walk(root);

if (bad.length) {
  process.stderr.write(`stdout-discipline violations:\n${bad.join("\n")}\n`);
  process.exit(1);
}
process.stderr.write("stdout discipline OK\n");
