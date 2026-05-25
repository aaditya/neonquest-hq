# NeonQuest HQ — Status

A persistent RPG layer for **Armagetron Advanced** (the open-source 3D Tron-style light-cycle game). Players see normal cycle gameplay; an external Node script reads the server's `ladderlog` event stream and reacts with console commands (`SPAWN_ZONE`, `KILL`, `CONSOLE_MESSAGE`, `INCLUDE`, …) to overlay a deep RPG layer — 2000+ spells, 1000 levels, items, persistent character progression, and a planned real-money marketplace.

**Design philosophy** lives in [`neonquest_roadmap.md`](./neonquest_roadmap.md). Short version: **spells as spectacle, movement as resolution**. Exponential level scaling produces massive power differences, balanced by counter-spell mechanics that match category-for-category — so peak fights collapse into a light-cycle skill showdown when both players exhaust mana.

This document is the snapshot — what's built, what's pending, how to run it. Update it as the project evolves.

---

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Game engine | `codefossa/armagetronad:latest` (Docker) | amd64-only; emulated on Apple Silicon |
| Scripting | Node 22 LTS + TypeScript (strict) | ESM, NodeNext modules |
| DB | Postgres 16 via Prisma 5 | Single-file schema + migrations folder |
| Logger | Winston | File transport at `logs/neonquest.log` (host-mounted) + stderr |
| Orchestration | Docker Compose | `armagetron` + `postgres` services |
| Tests | Vitest | 259 unit tests covering parser, command emitter, queue, tick, scaling, level math, crafting, status engine, spell registry + family templates (6 families), visual language, cast/counter pipeline, HMAC signing, useItem flow, loot drop-table + anchors + telemetry, position-log sampling/flush, bot session lifecycle, retention sweep, bot autocast pipeline, replay read API, loot analytics views, engine probe runner |

**Stack rationale lives in** `/Users/aaditya/.claude/projects/-Users-aaditya/memory/decisions.md`.

---

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│ Docker compose                                             │
│                                                            │
│  ┌─────────────────────────────────────────┐               │
│  │ armagetron container                    │               │
│  │                                         │               │
│  │   armagetronad-dedicated                │               │
│  │      │                                  │               │
│  │      ├── ladderlog → stdin              │               │
│  │      │                                  │               │
│  │      └── SPAWN_SCRIPT → rpg_wrapper.sh  │               │
│  │             │                           │               │
│  │             └── node dist/index.js      │  ← our code   │
│  │                  ▲ stdin: events        │               │
│  │                  ▼ stdout: commands     │               │
│  │                                         │               │
│  └─────────────────┬───────────────────────┘               │
│                    │ DATABASE_URL=postgres://nq:nq@…       │
│  ┌─────────────────▼───────────────────────┐               │
│  │ postgres container                      │               │
│  └─────────────────────────────────────────┘               │
└────────────────────────────────────────────────────────────┘
   UDP 4534 ← clients
   ./logs   ← Winston file output (host-mounted)
```

**Two hard rules baked into the design**

1. **Stdout discipline.** Armagetron treats every line our process writes on stdout as a console command. Logging goes to stderr exclusively. The `npm run lint:stdout` script grep-fails the build if any source file outside `src/armagetron/commands.ts` or `src/log.ts` writes to stdout.
2. **Env propagation.** `codefossa`'s `/start.sh` switches user (root → tronuser) and strips the env. Without intervention, `DATABASE_URL` is missing in our spawned process. `docker/entrypoint.sh` writes the env to `/app/server/server/scripts/.nq_env` before handoff, and `docker/rpg_wrapper.sh` sources it before exec'ing Node.

---

## Project layout

```
neonquest/hq/
├── docker-compose.yml          # armagetron + postgres services
├── Dockerfile                  # node:lts-alpine build → codefossa runtime
├── package.json                # Node 22+, ESM
├── tsconfig.json               # strict, NodeNext
├── vitest.config.ts
├── prisma/
│   ├── schema.prisma           # Player, Item, ItemTransfer, XpLedger, Session, CombatLog
│   └── migrations/             # init → combatlog → seed_admin → admin_lowercase → castresult_counter_values → item_provenance
├── arma-cfg/
│   ├── settings_custom.cfg     # ladderlog enablement, INTERCEPT_UNKNOWN_COMMANDS
│   ├── server_info.cfg
│   ├── script.cfg              # SPAWN_SCRIPT rpg_wrapper.sh
│   ├── everytime.cfg           # re-INCLUDE freestyle.sty each round
│   └── styles/freestyle.sty    # base physics (rubber 50, finite walls)
├── docker/
│   ├── entrypoint.sh           # prisma migrate deploy → write .nq_env → exec /start.sh
│   └── rpg_wrapper.sh          # source .nq_env → exec node
├── scripts/
│   └── check-stdout.mjs        # CI guard: no console.log outside allowlist
├── src/
│   ├── index.ts                # event loop, dispatch, shutdown
│   ├── config.ts               # tuning constants
│   ├── log.ts                  # winston, stderr + file
│   ├── armagetron/
│   │   ├── types.ts            # Event + Command discriminated unions
│   │   ├── ladderlog.ts        # line → Event parser
│   │   ├── commands.ts         # Command → stdout serializer + helpers
│   │   └── colors.ts           # 0xRRGGBB palette helpers
│   ├── chat/
│   │   ├── router.ts           # /command dispatcher (also logs every cmd)
│   │   └── handlers/           # help, stats, spells, inv, drink, craft, top, party, partychat, cast
│   ├── game/
│   │   ├── session.ts          # active set, onGrid set, position tracking
│   │   ├── leveling.ts         # XP awards, sqrt curve, level-ups
│   │   ├── spells.ts           # fireball, turbo, heal
│   │   ├── inventory.ts        # drop rolls
│   │   ├── crafting.ts         # recipe matcher
│   │   ├── party.ts            # in-memory parties
│   │   ├── mana.ts             # regen tick (setInterval)
│   │   └── level-math.ts       # pure xpForLevel / levelForXp
│   └── db/
│       ├── client.ts           # PrismaClient singleton (event-emit logging)
│       └── repo.ts             # domain repository
├── tests/                      # vitest: 25 tests
├── logs/                       # winston file output (gitignored)
└── STATUS.md                   # this file
```

---

## What's working (MVP vertical slice)

| Feature | State | Notes |
|---|---|---|
| Persistent characters | ✅ | Keyed on `username@authority` (or bare nickname if unauth'd) |
| XP from kills | ✅ | `floor(sqrt(xp/5))` curve, uncapped; 2s anti-farm cooldown |
| Mana regen | ✅ | `+2` every 5s up to `manaMax = 100 + level × 10` |
| `/stats` | ✅ | Level, XP, mana |
| `/help` | ✅ | Color-coded command list |
| `/spells` | ✅ | Filtered to only show unlocked spells |
| `/fireball` | ✅* | Spawns moving death zone away from caster (see Known Issues). Cast time = `scaling.castTime(level)`. |
| `/turbo` | ✅ | Per-caster `CYCLE_BRAKE -40` (brake button accelerates only the caster) until round end. Cast time = `scaling.castTime(level)`. |
| `/heal` | ✅ | `CYCLE_RUBBER 20`. Cast time = `scaling.castTime(level)`. |
| `/ward` | ✅ | Instant counter spell. Negates any in-window attack-projectile/aoe/targeted/zone cast. Pays proportional mana (0.7× incoming). |
| `/status` | ✅ | Lists every active status on the caller with remaining duration, sorted soonest-first. |
| `/inv` | ✅ | Lists held potions |
| `/drink red`, `/drink brown` | ✅ | Restore mana / gain level |
| `/craft red red` | ✅ | Atomic Prisma transaction → 1 brown potion |
| `/top` | ✅ | Leaderboard top 10 by XP |
| `/party invite|accept|leave` | ✅ | In-memory parties, 30s invite expiry |
| `/p <msg>` | ✅ | Party-only chat (broadcast with `[party]` tag) |
| Color-coded UI | ✅ | Brand/info/ok/warn/err/spell/loot/stat palette in `armagetron/colors.ts` |
| No "Admin:" prefix | ✅ | All output uses `CONSOLE_MESSAGE` |
| On-grid gating for spells | ✅ | Reject casts from dead/spectator players |
| Bot kills don't crash | ✅ | XP awards and kill drops gate on `active.has(name)` |
| Persistence across restarts | ✅ | Postgres volume; Prisma migrations idempotent |

---

## Deferred (referenced from `nq-shadow/DESIGN.md`)

Each is an incremental milestone off the MVP. None block each other.

1. **Wands** + charges (one file in `game/`, two extra columns on `InventoryItem`)
2. **Status effects** — poisoned, confused, disabled, etc. — with periodic tick scheduler
3. **Cycle-type roles** (`.ct` files) — Scout/Tank/Striker/Sentinel, switchable via `/role`
4. **Shop + economy** — money on kills, `/shop`, `/buy`
5. **Access policy tiers** (`.ap`) for hard level gates
6. **Rings** with passive effects + durability
7. **Web admin / leaderboard API** — separate Node app, same Postgres
8. **Guilds** — replace in-memory parties with persistent groups
9. **Own authentication authority** — currently relying on `forums3.armagetronad.net`

---

## Recent work / changelog

Newest first. Each entry summarizes a session.

- **Phase 2 CP17: engine command probe**
  - 19 speculative console commands fired against codefossa/armagetronad 0.2.9_alpha. `src/diag/probe.ts` runs at boot under `NQ_PROBE_COMMANDS=1`; `scripts/parse-probe-results.mjs` correlates engine-log responses by marker. Full table in `docs/engine-surface.md`.
  - **Big negative**: per-player `CYCLE_*` (SPEED / RUBBER / BRAKE / DELAY / ACCEL) all return "Input error reading CYCLE_X: invalid format." Only the documented global `CYCLE_X <value>` form works. `/turbo` has been a silent no-op; modify-physics primitives are no-ops. Zone mediation is the only viable per-player physics path (CP18).
  - **Big positives**: TELEPORT, RESPAWN_PLAYER, SPAWN_ZONE teleport/win/fortress/ball, CENTER_MESSAGE all valid. Unlocks `mobility-blink`, `resurrection`, `terrain`, and `meta` categories. PLAYER_MESSAGE works with a quoted message + online recipient — true whispers achievable.
  - Code flagging: `src/armagetron/types.ts`, `src/armagetron/commands.ts`, `src/game/spells/defs/turbo.ts` annotated with CP17 verdicts so future readers don't trip on the no-op paths.
  - 7 new tests (probe catalog shape, queue emission, env-gate); 259 total.
- **Phase 2 CP16: second family wave (heal-self / cc-applier / static-zone)**
  - Three more family templates seeded with 12 new variants. Catalog 30 → 42, family count 3 → 6.
  - `heal-self` locks category `healing` + `self` targeting; variants tune rubber amount, mana, cooldown. Refactor: `heal`. New: `mend`, `triage`, `regenerate` (gated). Notes that `modifyRubber` currently sets `CYCLE_RUBBER` globally — a per-caster primitive is a Phase 3 follow-up.
  - `cc-applier` locks `category: control` but takes status (rooted / silenced / slowed / confused) and targeting (single-random or AoE-at-target) per variant. Refactor: `binding-coil`, `snare`. New: `hush` (silence), `disorient` (confuse), `web` (AoE slow), `paralyze` (gated root), `silence-veil` (gated AoE silence), `chaos-touch` (cheap confuse). Proves a single family can compose two orthogonal axes without explosion.
  - `static-zone` locks `category: attack-zone` + `targeting: aoe-at-caster` + zero outward velocity. Inverse of `projectile`. Refactor: `minefield`. New: `tarpit`, `smolder`, `crater` (gated).
  - 12 new tests (11 family invariants + 1 catalog floor); 252 total.
- **Phase 2 CP15: loot analytics views**
  - Three Postgres materialised views over `LootDrop` (migration `20260525090000_loot_analytics`): `loot_drop_rate_by_level`, `loot_drops_per_item_by_level`, `loot_drops_per_anchor`. Each has a unique index for non-blocking `REFRESH MATERIALIZED VIEW CONCURRENTLY`.
  - `src/game/loot-analytics/index.ts` exposes typed `$queryRaw` helpers that coerce Postgres `bigint` counts to JS `number` at the boundary (JSON.stringify chokes on BigInt).
  - Refresh ticker (default every 10 min, `LOOT_ANALYTICS_REFRESH_MS`) issues `REFRESH ... CONCURRENTLY` per view in sequence; a failure on one view logs and continues so the others still refresh.
  - New `GET /loot-analytics` endpoint on the replay API returns all three datasets in parallel (latest snapshot — does not force a refresh).
  - 6 new tests (`tests/loot-analytics.test.ts`); 240 total.
- **Phase 2 CP14: replay-viewer read API**
  - Sibling Node process at `src/replay-api/`. Exposes `GET /replay?from=&to=&player=&limit=` returning joined PositionLog + CombatLog over the time window. `GET /health` for liveness. Wire format pinned in `src/replay-api/types.ts` so a future frontend can depend on a stable shape.
  - Why a separate process: the main script's stdout is reserved for Armagetron console commands. HTTP framework noise on stdout would corrupt the engine command stream. Sibling process, same Postgres + Prisma client.
  - Node built-in `http` (no Express). Two parallel `findMany`s (no SQL UNION); the consumer interleaves client-side. Player filter, when set, applies to both `PositionLog.playerAuth` and `CombatLog.caster`. Limit defaults to 10k and clamps at 50k.
  - `npm run replay-api` / `npm run dev:replay-api` scripts. Auto-start guard so importing the file in tests doesn't bind a port.
  - 19 new tests (`tests/replay-api.test.ts`): 10 parse cases, 5 handler cases, 4 live-HTTP integration cases on an ephemeral port; 234 total.
- **Phase 2 CP13: bot autocaster**
  - New `castAsBot(name, spellId, level?)` in `src/game/spells/cast.ts` runs the same two-phase pipeline as humans (validate → cast window → resolve) without touching the DB. No `getPlayer` / `setMana` calls — bots have no Player row. Synthetic level (default 100, ~2.7s cast windows) is the only knob.
  - `src/game/bot-autocaster/` walks the `bots` slice on a configurable interval (`BOT_AUTOCAST_INTERVAL_MS`, default 5s) and rolls per-bot `BOT_AUTOCAST_CHANCE` (default 0.3). Hits pick from a curated 9-spell allowlist (projectiles, dots, single-target CC, self-buffs — counter spells deliberately excluded since they need a reactive trigger).
  - Random source is swappable (`_setRandom`) so tests can pin both the chance roll and the spell pick deterministically.
  - Bot casts feed the cast/counter pipeline: humans see the broadcast "is casting…" line and can `ward` or `reflect-shield` a bot cast normally.
  - Disabled mode (`BOT_AUTOCAST_ENABLED=0`) skips ticker registration.
  - 10 new tests (`tests/bot-autocaster.test.ts`); 215 total.
- **Phase 2 CP12: retention sweep**
  - `src/game/retention/` runs on the unified tick loop (default hourly), deleting PositionLog/CombatLog/LootDrop rows past per-table retention windows. Without it the three telemetry tables grow without bound — PositionLog alone is ~35k rows/hour at the 16-player cap.
  - Batched DELETE via `$executeRaw` with a `LIMIT` subquery: `DELETE FROM "T" WHERE id IN (SELECT id FROM "T" WHERE at < $cutoff LIMIT $n)`. Bounds lock duration and transaction size — Prisma's `deleteMany` has no LIMIT and would try to delete every eligible row on the first sweep of an aged server.
  - Per-table `RETENTION_*_DAYS` env vars (default 30; set to `0` to skip a table). Sweep interval, batch size, and per-sweep iteration cap are also env-tuned. Disabled mode (`RETENTION_ENABLED=0`) skips ticker registration entirely.
  - Table whitelist via a `PurgeableTable` union + switch over literal SQL — table names never interpolated dynamically.
  - 8 new tests (`tests/retention.test.ts`); 205 total.
- **Phase 2 CP11: spell family templates + second content sprint**
  - Three parametric `SpellFamily` builders under `src/game/spells/families/`: `projectile` (locks attack-projectile + aoe-at-target, parametric on radius/growth/velocity/cost), `dot-applier` (locks debuff, parametric on status id + targeting + duration), `buff-self` (locks `self` targeting, takes `category` per-variant so overclock/warded/phased pick their natural bucket).
  - Refactored existing spells to use the families: `bolt` → projectile; `hex-of-decay` → dot-applier; `dash`, `bulwark`, `phase-shift` → buff-self.
  - Shipped 11 new variants: `dart`, `shard`, `lance`, `javelin` (projectile); `bleeding-curse`, `mana-blight`, `contagion` (dot-applier); `adrenaline`, `iron-skin`, `blur`, `second-wind` (buff-self). Catalog 19 → 30 spells; each new spell is a 7–13 line config call.
  - `levelGate` is conditionally spread into the SpellDef literal so the `exactOptionalPropertyTypes: true` check stays clean.
  - 16 new tests (13 in `tests/spell-families.test.ts`, 3 in `tests/spells.test.ts`); 197 total.
- **Phase 2 CP5: item system + provenance**
  - `InventoryItem` qty-per-(player, kind) replaced by first-class `Item` rows (cuid, defId text, ownerAuth nullable, charges, quality). `ItemKind` Postgres enum dropped — the in-process `ItemKind` union (consumable / wand / ring / weapon / trinket) is the type model now, so adding a def doesn't need a migration.
  - Append-only signed `ItemTransfer` log. HMAC-SHA256 over `(itemId, fromAuth, toAuth, reason, at)` keyed on `ITEM_HMAC_SECRET` (env var; dev default with a startup warning). `verifyTransfer` uses `timingSafeEqual` and rejects any field tamper. This is the marketplace prerequisite landing on day one — no retrofit required.
  - `ItemDef` registry mirrors `SpellDef`. Two defs to date: `potion-red` (restoreMana 50) and `potion-brown` (apply overclock). Adding a new item is one file + one import.
  - `CastContext.spell` is now optional so items reuse the spell effect primitives. The `counter` effect guards against missing `spell`; every other primitive (spawnZone, restoreMana, applyStatus, etc.) is spell-agnostic and works against items unchanged.
  - New `useItem(actor, itemId)` — runs def effects then consumes (CONSUME transfer for consumables, decrement-or-destroy for charge-bearing items). `drink`/`craft`/`inv`/kill-drop all migrated.
  - 17 new tests; 138 total.
- **Phase 2 CP4: status engine v2**
  - `StatusDef` extended with `category` (5 categories), `dispellable`, `stacking` (`stack`/`refresh`/`ignore`), and `gates` (`cantCast`, `cantUseItems`, `randomTargeting`, `castTimeMult`, `manaCostMult`).
  - Canonical 12-status catalog landed: poison, mana-burn, bleed (dot); silenced, rooted (cc); slowed, confused (debuff); overclock, warded, phased (buff); doom, marked (hex). `frost` dropped; CP3 placeholder statuses (`entropy`/`slipstream`/`fracture`/`weakened`) dropped.
  - Per-player immunity store (`src/game/status/immunity.ts`) — applied via the new `applyImmunity` counter primitive and self-applied by `phased`'s `onApply`.
  - Cast validation is now data-driven: `gatesFor(player)` walks active statuses' defs and composes the gates. Adding a new gate-bearing status no longer touches cast.ts.
  - Counter primitives as `EffectFn`s: `cleanse(category?)`, `dispel()`, `purify(category)`, `removeStatus(id)`, `applyImmunity(category, ms)`.
  - `/status` chat command lists active ailments coloured by category, sorted soonest-first.
  - `registerStatusTicker()` now actually runs at boot — pre-existing bug where the ticker was defined but never registered.
  - 22 new tests; 121 total.
- **`/turbo` redesign — per-caster brake-to-boost**
  - Now sets `CYCLE_BRAKE <caster> -40` instead of the global `CYCLE_SPEED 50`. Only the caster gets the buff, and they have to hold brake to feel it. New `CYCLE_BRAKE_PLAYER` Command kind serializes to `CYCLE_BRAKE <name> <value>` (same speculative per-player pattern as CYCLE_SPEED_PLAYER).
  - turbo.ts tracks active casters in a module-level set; `session.onRoundStarted` calls `clearAllTurbos()` to emit a baseline-30 reset for each before re-grounding everyone, since per-player overrides don't get wiped by the round-start freestyle.sty re-INCLUDE.
- **Phase 2 CP3: cast/counter pipeline rewrite**
  - `cast()` is now two-phase. Validation deducts mana, registers an `ActiveCast`, schedules a setTimeout for resolution at `now + castTimeMs`. During the cast window opponents can fire counter-spells. Interrupt window is the first 40% of cast time.
  - New `src/game/spells/active-casts.ts` indexes in-flight casts. `findInterruptable({categories, nowMs, excludeCaster})` is the core query counters use.
  - `SpellDef` adds `category` (one of 17), `castTimeMs?` override, `instant?`, `counters?`. Existing 3 spells declare categories; ward (new) seeds the counter pattern.
  - `effects/counter.ts` scans active casts, marks one countered, refunds mana to `incoming.manaCost × manaCostFraction` (default 0.7). If no intercept, counter eats its own base cost.
  - Status gates: `silenced` rejects in validation, `weakened` raises effective mana cost 1.5×, `confused` re-rolls random-other targeting at resolve. Status defs land in CP4; the `StatusId` union got those three members so the gate hooks are usable now.
  - `CastResult` enum + Prisma migration adds `INTERRUPTED` and `REFLECTED`.
  - 14 new tests in `tests/cast.test.ts`; 99 total passing.
- **Phase 2 CP1: roadmap pivot — spells as spectacle**
  - `neonquest_roadmap.md` rewritten end-to-end. Movement-first retired. Scaling matrix authoritative (`castTime(L) = 5000 × e^(-0.00621L)`, `manaMax(L) = 1000 + L²`, `xpForLevel(L) = 4 × L²`, target L1000 in ~600h). Cast/counter pillar added. Status v2 spec, 17 spell categories, 5 status categories. Marketplace explicitly scoped as a separate post-Phase-3 workstream with compliance gates.
- **INVALID_COMMAND parser fix**
  - Engine emits `INVALID_COMMAND <cmd> <name> <ip> <level> [args]` — args appended after access level, not embedded in cmd. Old regex anchored `\d+$` and dropped every argument-bearing command (/drink X, /craft …, /party invite, /p …) as UNKNOWN. Fixed regex + replaced the misdocumented test with one that mirrors the live probe format.
- **Phase 1 CP1–CP6 (Phase 1 foundation)** — six checkpoints in one sprint
  - CP1 unified tick loop (`src/runtime/tick.ts`), mana migrated off its own setInterval
  - CP2 command queue with priorities (`src/armagetron/queue.ts`), critical bypass, MAX_PER_TICK cap
  - CP3 component spell system (`src/game/spells/` with `effects/`, `defs/`, `cast.ts`, `registry.ts`) + targeting (`src/game/targeting/`). The 3 existing spells now run as declarative defs.
  - CP4 status engine v1 (`src/game/status/`) with 3 statuses (poison, overclock, frost). Speculative per-player physics commands (`CYCLE_SPEED_PLAYER` etc).
  - CP5 rebalance unwind: dropped spell level gates; brown potion → overclock status (no more level inflation).
  - CP6 CombatLog Prisma model + migration; cast.ts writes a row per cast attempt with caster, target, position, latency, result.
- **Phase 0: engine surface audit complete** — `docs/engine-surface.md`. `PLAYER_GRIDPOS` (637 events / 4 min), `PLAYER_AI_ENTERED` for bot tracking, `DEATH_DEATHZONE` for zone-attributed kills, `ZONE_SPAWNED`/`ZONE_GRIDPOS` for zone tracking — all confirmed flowing. No commands rejected by current build.
- **Fireball caster-safety, /spells filter, FK fix, position diagnostic**
  - Fireball now spawns with outward velocity 45 > `CYCLE_SPEED` 30 + steep `-1.0` shrink so caster physically can't catch it
  - `/spells` only lists spells the player can cast
  - `rollKillDrop` gated on `active.has(predator)` (was crashing with FK violation on bot kills)
  - First `PLAYER_GRIDPOS` per player logs once as diagnostic — confirms whether the ladderlog flag is honored
- **Grid presence + freestyle tuning**
  - `freestyle.sty`: `CYCLE_RUBBER 50`, `WALLS_LENGTH 400` (finite)
  - New events parsed: `PLAYER_ENTERED_SPECTATOR`, `PLAYER_GRIDPOS`
  - `session.ts` owns `active`, `onGrid`, and `positions`
  - Spells require `onGrid.has(name)` — blocks dead and spectator players
- **Colors + no Admin prefix**
  - New `src/armagetron/colors.ts` with `0xRRGGBB` palette helpers
  - `say()` and `sayTo()` route through `CONSOLE_MESSAGE` instead of `SAY`
  - Per-player messages use bracketed `[name]` prefix since vanilla `PLAYER_MESSAGE` was dropping silently on 0.2.9_alpha
  - Diagnostic `chat-cmd` log line added to router for every dispatch
- **Winston + host-mounted log file**
  - `logs/neonquest.log` (10MB × 5 rotation), bind-mounted to host
  - Console transport forced to all-stderr via `stderrLevels`
- **Env var propagation fix**
  - `entrypoint.sh` writes `.nq_env`; `rpg_wrapper.sh` sources it
  - Without this, `DATABASE_URL` was lost across codefossa's user switch and every Prisma call exploded
  - Also reconfigured Prisma logging to event-emission so errors no longer flood stdout as fake commands
- **Build hygiene**
  - Migrated build stage to `node:lts-alpine`; runtime Node bumped to 22.11.0
  - Added `PRISMA_CLI_BINARY_TARGETS=rhel-openssl-3.0.x` so the schema engine works in the Fedora runtime
  - Moved `prisma` to dependencies so `npm prune --omit=dev` doesn't yank the CLI used at boot
  - `--platform=linux/amd64` moved from `FROM` lines into compose (`platform: linux/amd64`, `build.platforms`)
- **Initial scaffold**
  - Plan, repo layout, Prisma schema, ladderlog parser, command emitter, game core, chat handlers, 24 unit tests, initial migration

---

## Known issues / open questions

- **Per-player physics commands speculative.** `CYCLE_SPEED <player> <value>` etc. are typed and emitted by the status engine + the new modify-physics effects, but no probe has confirmed Armagetron accepts the per-player form. First time `/turbo` or any per-player status fires in-game, `docker compose logs armagetron | grep -i "command .* unknown"` will reveal whether the syntax is honored. If rejected: switch to zone-mediated effect application (we have all the pieces — `PLAYER_GRIDPOS` + ephemeral target zones).
- **Bot inclusion in `onGrid`.** Bots emit `PLAYER_AI_ENTERED` (verified in the probe) but our session.ts only listens to `PLAYER_ENTERED_GRID`. Easy follow-up: wire `PLAYER_AI_ENTERED` into the same handler so bots become valid targets for /fireball etc. Tracked as a sub-task of Phase 2 CP4.
- **Per-player private whispers.** Vanilla `PLAYER_MESSAGE` empirically silently drops in 0.2.9_alpha. Current workaround broadcasts with `[name]` prefix. Could revisit with `SEND_MESSAGE` once we identify the right command syntax.

---

## How to run

```bash
# First time (or after any source / schema change):
docker compose up -d --build

# Tail logs:
tail -f logs/neonquest.log                 # our script
docker compose logs -f armagetron          # engine output
docker compose logs -f postgres            # db output

# Peek at DB state:
docker compose exec postgres psql -U nq -d nq -c 'SELECT * FROM "Player";'
docker compose exec postgres psql -U nq -d nq -c 'SELECT * FROM "XpLedger" ORDER BY at DESC LIMIT 10;'

# Connect: Armagetron client → Network Game → Custom Connect → localhost:4534
# For real auth, log in via "Player Setup" → "Login Name" against forums3.armagetronad.net.

# Shutdown:
docker compose down            # keeps player data
docker compose down -v         # wipes postgres volume (fresh start)
```

Local development outside Docker:

```bash
npm install
npm run typecheck
npm run test
npm run lint:stdout      # checks stdout discipline
npm run build            # tsc → dist/
```

---

## References

- **Design philosophy + roadmap**: [`neonquest_roadmap.md`](./neonquest_roadmap.md) — the canonical vision doc post-pivot. Read this for the spells-as-spectacle / movement-as-resolution rationale and the full scaling matrix.
- **Engine surface**: [`docs/engine-surface.md`](./docs/engine-surface.md) — Phase 0 audit. What Armagetron 0.2.9_alpha actually accepts and emits. Update with empirical findings as we probe new commands.
- Plan file: `/Users/aaditya/.claude/plans/fancy-soaring-fiddle.md`
- Prior (retired) implementation: `/Users/aaditya/Desktop/Work/nq-shadow/` — Lua + flat-file, mechanically complete design spec in `DESIGN.md`. Source of inspiration but **not authoritative** post-pivot. The current roadmap supersedes it.
- Armagetron wiki: <https://wiki.armagetronad.org/>
