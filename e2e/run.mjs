#!/usr/bin/env node
// Player-level acceptance runner. Builds the app against a disposable local
// PostgreSQL database and drives it in Chromium the way a player would.
//
// Safety: every variable named in the developer's .env files is blanked first,
// so production DATABASE_URL, SMS, Blob and AI keys can never leak into a run.
// Next only fills variables that are undefined, so blank values win.
//
//   npm run e2e              full run (build + all specs), zero AI spend
//   npm run e2e -- --no-build  reuse the last e2e build
//   npm run e2e:live         adds the single live-AI brainstorm check (Haiku, capped)
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { userInfo } from "node:os";

const args = process.argv.slice(2);
const noBuild = args.includes("--no-build");
const live = args.includes("--live");
const passthrough = args.filter((a) => !["--no-build", "--live"].includes(a));

// Concurrent worktrees need separate servers as well as separate test databases.
const port = Number(process.env.E2E_PORT ?? 3100);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid E2E_PORT");
const env = { ...process.env };
for (const file of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const key = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1];
    if (key) env[key] = "";
  }
}
const liveKey = live ? process.env.BWIZ_LIVE_ANTHROPIC_KEY || readKey() : "";
Object.assign(env, {
  DATABASE_URL: process.env.E2E_DATABASE_URL || `postgresql://${userInfo().username}@localhost:5432/bwiz_e2e`,
  NEXTAUTH_URL: `http://localhost:${port}`,
  E2E_PORT: String(port),
  NEXTAUTH_SECRET: "e2e-only-secret",
  CRON_SECRET: "e2e-cron",
  BWIZ_AI_FIXTURES: live ? "" : "1",
  ANTHROPIC_API_KEY: liveKey,
  BWIZ_E2E: "1",
  BWIZ_DB_LATENCY_MS: process.env.BWIZ_DB_LATENCY_MS ?? "70",
  NEXT_TELEMETRY_DISABLED: "1",
});
delete env.NODE_ENV;

const db = new URL(env.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(db.hostname) || !db.pathname.includes("e2e")) {
  console.error("Refusing to run: E2E database must be local and named *e2e*");
  process.exit(1);
}

function readKey() {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    const m = readFileSync(file, "utf8").match(/^ANTHROPIC_API_KEY=["']?([^"'\n]+)/m);
    if (m) return m[1];
  }
  console.error("--live needs ANTHROPIC_API_KEY in .env.local or BWIZ_LIVE_ANTHROPIC_KEY");
  process.exit(1);
}

const run = (cmd, argv) => execFileSync(cmd, argv, { env, stdio: "inherit" });
run("node_modules/.bin/prisma", ["generate"]);
run("node_modules/.bin/prisma", ["db", "push", "--force-reset", "--skip-generate", "--accept-data-loss"]);
if (!noBuild) run("node_modules/.bin/next", ["build"]);
const result = spawnSync("node_modules/.bin/playwright", ["test", ...(live ? ["--grep", "@live"] : ["--grep-invert", "@live"]), ...passthrough], { env, stdio: "inherit" });
process.exit(result.status ?? 1);
