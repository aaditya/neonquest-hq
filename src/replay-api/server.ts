// Read-only HTTP service exposing /replay (CP14). The wire-format pin
// for the Phase 3 frontend scrubber — frontend lands later, but the API
// shape locks in now so client-side consumers can be built and the
// schema can evolve under it without breaking subscribers.
//
// Uses Node's built-in `http` instead of pulling in a framework. The
// surface is two endpoints (/replay + /health) and the handlers are pure
// — pulling Express for ~30 lines of routing is gratuitous.
//
// Runs as a *separate process* (`npm run replay-api`). It must NOT live
// in the main script process: the main one's stdout is reserved for
// Armagetron console commands, and HTTP framework noise would violate
// that invariant. Sibling process reads the same Postgres.

import http from "node:http";
import type { AddressInfo } from "node:net";
import { log } from "../log.js";
import { prisma } from "../db/client.js";
import { parseReplayQuery } from "./parse.js";
import { getReplay } from "./handlers.js";
import {
  getDropRateByLevel,
  getDropsPerAnchor,
  getDropsPerItemByLevel,
} from "../game/loot-analytics/index.js";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" } as const;

function writeJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, JSON_HEADERS);
  res.end(JSON.stringify(body));
}

export function createServer(): http.Server {
  return http.createServer(async (req, res) => {
    try {
      if (!req.url || !req.method) {
        writeJson(res, 400, { error: "bad request" });
        return;
      }
      const u = new URL(req.url, "http://localhost");

      if (req.method === "GET" && u.pathname === "/health") {
        writeJson(res, 200, { ok: true });
        return;
      }

      if (req.method === "GET" && u.pathname === "/replay") {
        const parsed = parseReplayQuery(u.searchParams);
        if (!parsed.ok) {
          writeJson(res, 400, { error: parsed.reason });
          return;
        }
        const body = await getReplay(parsed.query);
        writeJson(res, 200, body);
        return;
      }

      if (req.method === "GET" && u.pathname === "/loot-analytics") {
        // Three materialised views fetched in parallel. They refresh on
        // a 10-minute ticker by default (CP15); a hit here doesn't
        // trigger a refresh — query the latest snapshot.
        const [dropRate, perItem, perAnchor] = await Promise.all([
          getDropRateByLevel(),
          getDropsPerItemByLevel(),
          getDropsPerAnchor(),
        ]);
        writeJson(res, 200, { dropRateByLevel: dropRate, dropsPerItemByLevel: perItem, dropsPerAnchor: perAnchor });
        return;
      }

      writeJson(res, 404, { error: "not found" });
    } catch (err: unknown) {
      log.error("replay-api error", { err: err instanceof Error ? err.stack : String(err) });
      writeJson(res, 500, { error: "internal error" });
    }
  });
}

export async function start(port: number): Promise<http.Server> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(port, resolve));
  const addr = server.address() as AddressInfo;
  log.info("replay-api listening", { port: addr.port });
  return server;
}

export async function main(): Promise<void> {
  const port = Number(process.env["REPLAY_API_PORT"] ?? 4000);
  const server = await start(port);

  const shutdown = async (reason: string): Promise<void> => {
    log.info("replay-api shutdown", { reason });
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect().catch((err: unknown) => log.error("prisma disconnect failed", { err: String(err) }));
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

// Run only when this file is invoked directly (e.g. `node dist/replay-api/server.js`).
// Doesn't auto-start during imports (tests, etc.).
const isMain = process.argv[1]?.endsWith("replay-api/server.js") || process.argv[1]?.endsWith("replay-api/server.ts");
if (isMain) {
  void main();
}
