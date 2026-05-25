// Replay API tests — three layers:
//   1. parseReplayQuery: pure URLSearchParams → query / error.
//   2. getReplay: mocked Prisma calls, asserts wire shape + filter wiring.
//   3. HTTP server: live listen on an ephemeral port; request /health,
//      /replay (valid), /replay (invalid), and an unknown path.

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

const { positionRows, castRows, prismaMock } = vi.hoisted(() => {
  const positionRows: Array<{ at: Date; playerAuth: string; x: number; y: number }> = [];
  const castRows: Array<{
    at: Date;
    caster: string;
    spellId: string;
    result: string;
    targetName: string | null;
    targetX: number | null;
    targetY: number | null;
    latencyMs: number | null;
  }> = [];
  const prismaMock = {
    positionLog: {
      findMany: vi.fn(async (args: unknown) => {
        positionLastArgs = args;
        return positionRows;
      }),
    },
    combatLog: {
      findMany: vi.fn(async (args: unknown) => {
        castLastArgs = args;
        return castRows;
      }),
    },
  };
  return { positionRows, castRows, prismaMock };
});

// Hoisted variables for inspecting Prisma call args.
let positionLastArgs: unknown = null;
let castLastArgs: unknown = null;

vi.mock("../src/db/client.js", () => ({ prisma: prismaMock }));

import { parseReplayQuery } from "../src/replay-api/parse.js";
import { getReplay } from "../src/replay-api/handlers.js";
import { createServer } from "../src/replay-api/server.js";

beforeEach(() => {
  positionRows.length = 0;
  castRows.length = 0;
  positionLastArgs = null;
  castLastArgs = null;
  prismaMock.positionLog.findMany.mockClear();
  prismaMock.combatLog.findMany.mockClear();
});

describe("parseReplayQuery", () => {
  function q(s: string): URLSearchParams {
    return new URLSearchParams(s);
  }

  it("requires 'from'", () => {
    const r = parseReplayQuery(q("to=2026-05-25T01:00:00Z"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/missing 'from'/);
  });

  it("requires 'to'", () => {
    const r = parseReplayQuery(q("from=2026-05-25T00:00:00Z"));
    expect(r.ok).toBe(false);
  });

  it("rejects unparseable 'from'", () => {
    const r = parseReplayQuery(q("from=not-a-date&to=2026-05-25T01:00:00Z"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/invalid 'from'/);
  });

  it("rejects from >= to", () => {
    const r = parseReplayQuery(q("from=2026-05-25T01:00:00Z&to=2026-05-25T01:00:00Z"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/must be strictly before/);
  });

  it("rejects empty player param", () => {
    const r = parseReplayQuery(q("from=2026-05-25T00:00:00Z&to=2026-05-25T01:00:00Z&player="));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/non-empty/);
  });

  it("rejects non-positive limit", () => {
    const r = parseReplayQuery(q("from=2026-05-25T00:00:00Z&to=2026-05-25T01:00:00Z&limit=-1"));
    expect(r.ok).toBe(false);
  });

  it("clamps limit to MAX_LIMIT (50_000)", () => {
    const r = parseReplayQuery(q("from=2026-05-25T00:00:00Z&to=2026-05-25T01:00:00Z&limit=999999"));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.query.limit).toBe(50_000);
  });

  it("uses default limit of 10_000 when unspecified", () => {
    const r = parseReplayQuery(q("from=2026-05-25T00:00:00Z&to=2026-05-25T01:00:00Z"));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.query.limit).toBe(10_000);
  });

  it("returns player = null when unspecified", () => {
    const r = parseReplayQuery(q("from=2026-05-25T00:00:00Z&to=2026-05-25T01:00:00Z"));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.query.player).toBe(null);
  });

  it("forwards a non-empty player to the query", () => {
    const r = parseReplayQuery(q("from=2026-05-25T00:00:00Z&to=2026-05-25T01:00:00Z&player=alice"));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.query.player).toBe("alice");
  });
});

describe("getReplay", () => {
  it("returns wire-shaped response with both tables", async () => {
    positionRows.push({ at: new Date("2026-05-25T00:30:00Z"), playerAuth: "alice", x: 100, y: 200 });
    castRows.push({
      at: new Date("2026-05-25T00:31:00Z"),
      caster: "alice", spellId: "fireball", result: "OK",
      targetName: "bob", targetX: 150, targetY: 250, latencyMs: 12,
    });
    const out = await getReplay({
      from: new Date("2026-05-25T00:00:00Z"),
      to: new Date("2026-05-25T01:00:00Z"),
      player: null,
      limit: 1000,
    });
    expect(out.from).toBe("2026-05-25T00:00:00.000Z");
    expect(out.to).toBe("2026-05-25T01:00:00.000Z");
    expect(out.player).toBe(null);
    expect(out.positions).toEqual([
      { at: "2026-05-25T00:30:00.000Z", playerAuth: "alice", x: 100, y: 200 },
    ]);
    expect(out.casts).toEqual([
      {
        at: "2026-05-25T00:31:00.000Z",
        caster: "alice", spellId: "fireball", result: "OK",
        targetName: "bob", targetX: 150, targetY: 250, latencyMs: 12,
      },
    ]);
  });

  it("when player is set, filters both PositionLog.playerAuth and CombatLog.caster", async () => {
    await getReplay({
      from: new Date("2026-05-25T00:00:00Z"),
      to: new Date("2026-05-25T01:00:00Z"),
      player: "alice",
      limit: 1000,
    });
    const posArgs = positionLastArgs as { where: { playerAuth?: unknown } };
    const castArgs = castLastArgs as { where: { caster?: unknown } };
    expect(posArgs.where.playerAuth).toEqual({ equals: "alice" });
    expect(castArgs.where.caster).toEqual({ equals: "alice" });
  });

  it("when player is null, omits the player filter from both queries", async () => {
    await getReplay({
      from: new Date("2026-05-25T00:00:00Z"),
      to: new Date("2026-05-25T01:00:00Z"),
      player: null,
      limit: 1000,
    });
    const posArgs = positionLastArgs as { where: { playerAuth?: unknown } };
    const castArgs = castLastArgs as { where: { caster?: unknown } };
    expect("playerAuth" in posArgs.where).toBe(false);
    expect("caster" in castArgs.where).toBe(false);
  });

  it("forwards the limit to each table's take", async () => {
    await getReplay({
      from: new Date("2026-05-25T00:00:00Z"),
      to: new Date("2026-05-25T01:00:00Z"),
      player: null,
      limit: 250,
    });
    const posArgs = positionLastArgs as { take: number };
    const castArgs = castLastArgs as { take: number };
    expect(posArgs.take).toBe(250);
    expect(castArgs.take).toBe(250);
  });

  it("preserves nulls in CombatLog optional columns", async () => {
    castRows.push({
      at: new Date("2026-05-25T00:31:00Z"),
      caster: "alice", spellId: "fireball", result: "REJECTED",
      targetName: null, targetX: null, targetY: null, latencyMs: null,
    });
    const out = await getReplay({
      from: new Date("2026-05-25T00:00:00Z"),
      to: new Date("2026-05-25T01:00:00Z"),
      player: null,
      limit: 1000,
    });
    expect(out.casts[0]!.targetName).toBe(null);
    expect(out.casts[0]!.targetX).toBe(null);
    expect(out.casts[0]!.latencyMs).toBe(null);
  });
});

describe("HTTP server", () => {
  const server = createServer();

  async function listen(): Promise<number> {
    await new Promise<void>((resolve) => server.listen(0, resolve));
    return (server.address() as AddressInfo).port;
  }

  function get(port: number, path: string): Promise<{ status: number; body: unknown }> {
    return new Promise((resolve, reject) => {
      const req = http.get({ host: "127.0.0.1", port, path }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => {
          const buf = Buffer.concat(chunks).toString("utf8");
          try {
            resolve({ status: res.statusCode ?? 0, body: JSON.parse(buf) as unknown });
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on("error", reject);
    });
  }

  afterAll(() => {
    server.close();
  });

  it("/health returns 200 OK", async () => {
    const port = await listen();
    const r = await get(port, "/health");
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
  });

  it("/replay with valid params returns 200 with wire shape", async () => {
    const port = (server.address() as AddressInfo).port;
    const r = await get(port, "/replay?from=2026-05-25T00:00:00Z&to=2026-05-25T01:00:00Z");
    expect(r.status).toBe(200);
    const body = r.body as { from: string; to: string; positions: unknown[]; casts: unknown[] };
    expect(body.from).toBe("2026-05-25T00:00:00.000Z");
    expect(Array.isArray(body.positions)).toBe(true);
    expect(Array.isArray(body.casts)).toBe(true);
  });

  it("/replay with bad params returns 400 + error reason", async () => {
    const port = (server.address() as AddressInfo).port;
    const r = await get(port, "/replay?from=not-a-date&to=2026-05-25T01:00:00Z");
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ error: expect.stringMatching(/invalid 'from'/) });
  });

  it("unknown paths return 404", async () => {
    const port = (server.address() as AddressInfo).port;
    const r = await get(port, "/nope");
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "not found" });
  });
});
