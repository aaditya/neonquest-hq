# NeonQuest HQ — Progress & Next Steps

A focused journal of what's been delivered and what's queued. For *how* the project is structured and run, see [`STATUS.md`](./STATUS.md). For *why* the design is shaped this way, see [`neonquest_roadmap.md`](./neonquest_roadmap.md).

**Where we are right now**: Phase 2 complete through CP18. 42 live spells across 6 family templates, retention sweep, bot autocast, replay read API, loot analytics, engine probe with 19 commands tested, and **CP18's full movement rewrite**: TELEPORT pulses replaced the dead per-player `CYCLE_*` path for turbo / overclock / slowed / rooted; poison + bleed lay trailing death zones; a process-side zone registry powers the lot. 294 unit tests passing. **CP18.1** (delete the now-unused `CYCLE_*_PLAYER` command kinds + serializers + `modifyBrakePlayer`) queued.

---

## Done

### Phase 0 — Engine surface audit ✅

The binary fork we couldn't move past without empirical data. One probe session resolved it.

- Verified `PLAYER_GRIDPOS` fires (~3 Hz/player) — unlocks every positional spell
- Verified `PLAYER_AI_ENTERED` + `ONLINE_AI` — bots can be first-class targets
- Verified `DEATH_DEATHZONE` is a distinct event from `DEATH_FRAG` — zone kills attributable to caster server-side
- Verified `ZONE_SPAWNED` + `ZONE_GRIDPOS` — we get zone IDs and can correlate our zones to kills
- No commands the script currently emits are rejected by the engine

Deliverable: [`docs/engine-surface.md`](./docs/engine-surface.md) — running record of what works.

### Phase 1 — Foundation infrastructure ✅

Six checkpoints in one sprint:

| CP | What landed |
|---|---|
| CP1 | Unified tick loop (`src/runtime/tick.ts`). Mana migrated off its own `setInterval`. |
| CP2 | Priority command queue (`src/armagetron/queue.ts`). Critical bypass, gameplay > UI > FX, `MAX_PER_TICK` cap. All `emit()` calls route through it. |
| CP3 | Component spell system — `src/game/spells/` with `effects/`, `defs/`, `cast.ts`, `registry.ts`; `src/game/targeting/`. Fireball / turbo / heal rewritten as 12-line declarative defs. |
| CP4 | Status engine v1 (`src/game/status/`) — registry, state, apply/remove, tick. Three statuses (poison, overclock, frost). `applyStatus` spell effect. |
| CP5 | Rebalance unwind: spell level gates dropped; brown potion repurposed as overclock-status applier (no more level inflation). |
| CP6 | `CombatLog` Prisma model + migration + per-cast writes (caster, spell, target, position, result, latency). |

### Bug fixes during Phase 1

- **INVALID_COMMAND parser broke for argument-bearing commands.** Engine emits `INVALID_COMMAND <cmd> <name> <ip> <level> [args]` — args appended after access level. Our regex anchored `\d+$` and dropped any command with args as UNKNOWN. `/drink red`, `/craft red red`, `/party invite X`, `/p hello` were all silently failing. Parser fixed; test rewritten to mirror live engine format.
- **Bot FK violation on kill drops.** `rollKillDrop` fired for bot predators without Player rows. Gated on `active.has(predator)`.
- **Fireball killing the caster.** Death zone now spawns with outward velocity > `CYCLE_SPEED` so caster physically can't catch it.
- **Prisma stdout pollution.** `log: ["warn", "error"]` writes to stdout in Prisma 5 — flooded the Armagetron command stream with fake "Command FOO unknown" bursts. Re-routed via event emission to our stderr logger.
- **Env var lost across user switch.** codefossa's `/start.sh` switches user to `tronuser` and strips env. `DATABASE_URL` invisible to our script. `entrypoint.sh` now writes `.nq_env`; `rpg_wrapper.sh` sources it before exec.
- **Admin seed used uppercase `Admin`.** Engine emits lowercase `admin`. Migration `20260522130611_admin_lowercase` reseeds correctly and removes the orphan.

### Phase 2 — In progress

#### CP18 — Zone-mediated movement rewrites (landed; four consolidated sub-checkpoints)

CP17 found the per-player `CYCLE_*` family broken on 0.2.9_alpha. CP18
retargets every affected feature onto live engine primitives:
`TELEPORT <player> <x> <y>` and `SPAWN_ZONE death ...`. Every code path
that used to emit a rejected `CYCLE_*_PLAYER` is now either gone or
replaced. The four sub-checkpoints all land here, but the work was
sequenced so each piece could ship and be reviewed independently.

##### CP18a — Zone registry (`src/game/zones/`)

Process-side proximity registry that lets gameplay code subscribe to
"player entered / is inside / exited this circle" using only the
engine's existing `PLAYER_GRIDPOS` stream + `SPAWN_ZONE` for visuals.

API:

- `registerZone(spec) → id`, `unregisterZone(id)`, `listZones`,
  `getZone`, `isInside`, `clearAll`, `clearForPlayer`, `onPosition`,
  `zoneTick`, `registerZoneTicker`.
- Spec: `{kind, x, y, radius, owner?, refreshMs?, ttlMs?, visual?,
  onEnter?, onTick?, onExit?}`. `visual: "none"` suppresses
  `SPAWN_ZONE` emission for proximity-only zones (invisible triggers).
  Default growth shrinks the zone to zero in one refresh cycle — same
  pulsing-marker pattern loot anchors use.

Wired into `session.ts`: `onPosition` hooks from `setPosition`,
`clearForPlayer` from leave / spectator / death, `clearAll` from
round-start. `registerZoneTicker()` runs on the unified loop at 100ms.

Tests (`tests/zones.test.ts`, 12): register/lookup, dup-id rejection,
unregister fires onExit for occupants, enter-once / tick-many /
exit-once, off-grid gate, `clearForPlayer`, refresh cadence,
`visual: "none"` skips emission, TTL expiry fires onExit + drops zone,
default growth math, explicit visual override.

##### CP18b — `/turbo` rewrite

New `TELEPORT` command kind in `src/armagetron/types.ts` + serializer
in `commands.ts` (Gameplay priority). CP17-verified line format
`TELEPORT <player> <x> <y>`.

Turbo's old brake-flip is gone. New mechanic: 4-second per-caster
boost driven by a 100ms ticker. Each pulse:

1. Read caster's current position via `getPosition`.
2. Compute heading from the delta against a per-turbo baseline.
3. If displacement ≥ 0.5 units, emit `TELEPORT caster cur + heading*8`.
4. Update baseline to the teleport destination so the next tick measures
   post-teleport organic motion, not the teleport jump.

Net effect ≈ +24 u/s on top of the freestyle 30 u/s baseline (roughly
doubles forward velocity for the 4s window). Visual cue: small cyan
target zone via the CP18a registry, anchored at the cast point.

Other touches:

- `session.ts` drops `clearAllTurbos` import; round cleanup now via
  `clearAllZones()` from the zone registry.
- `src/index.ts` boot adds `registerZoneTicker()` and
  `registerTurboTicker()`.
- The old `modifyBrakePlayer` effect call is gone from turbo's
  effect list (the export is still in the barrel — CP18.1 will prune).

Tests: `tests/turbo.test.ts` (8): spec, no-position refusal, zone
registration on cast, TELEPORT after movement, no pulse when
stationary, baseline non-compounding, expiry cleanup, no
`CYCLE_BRAKE` emission. Plus 1 TELEPORT serializer test in
`tests/commands.test.ts`.

##### CP18c — `overclock` / `slowed` / `rooted` rewrites

All three statuses retargeted from the dead per-player `CYCLE_*` path
onto TELEPORT pulses driven by `StatusDef.onTick`. Shared shape: each
status keeps a per-player baseline Map; `onTick` computes heading from
the delta, emits a TELEPORT, updates baseline. Different tunings:

| Status | tickEveryMs | Per-pulse displacement | Direction | Effective change |
|---|---|---|---|---|
| `overclock` (buff) | 200 | 6 | forward along heading | ~2× speed |
| `slowed` (debuff) | 200 | 4 | backward along heading | ~65% slow |
| `rooted` (cc) | 50 | back to anchor | (fixed) | 30 Hz snap-back; can't move, can turn |

`rooted` captures the anchor at apply-time. `cantCast` gate
preserved. Stationary players don't pulse for overclock/slowed (no
delta to react to); rooted skips when already on the anchor.

**Sidebar — circular import fix.** Adding
`import { getPosition } from "../../session.js"` to status-effect
files created a load-time cycle:

```
session → loot/anchors → drop-table → items/registry → potion-brown
  → effects/index → apply-status → status/apply → status/registry
  → overclock → session (mid-load)
```

When potion-brown.ts evaluated `applyStatus(...)` during its
top-level `effects: [...]` array literal, the const export was still
in the TDZ — `applyStatus is not a function`. Fix:
`src/game/positions.ts` is a leaf module with zero game imports,
owning the position Map. session.ts now delegates and re-exports
`getPosition` / `Position` for backwards-compat; status effects and
turbo import from positions.ts directly. Cycle broken for every
present and future status-effect consumer.

Tests: `tests/status-movement.test.ts` (9 across overclock / slowed /
rooted + 1 lifecycle): heading-driven TELEPORT, stationary no-pulse,
anchor snap-back, cantCast gate retained, `removeAll` wipes
baselines, no `CYCLE_SPEED` / `CYCLE_BRAKE` emission.

##### CP18d — `poison` / `bleed` rewrites

Per-player `CYCLE_RUBBER` was the dot mechanic; engine rejects it.
New mechanic: each tick spawns a small death zone BEHIND the player
along their heading. A moving cycle leaves a hazardous trail; touching
their own trail (or being shoved into it by an opponent) costs rubber
through honest collision instead of a faked stat. Stationary players
don't pulse — acceptable because cycles in Armagetron rarely sit
still, and the trail metaphor only makes sense if you're moving.

Same baseline-tracking pattern as CP18c. Tunings:

| Status | tickEveryMs | Zone radius | Trail offset | Growth |
|---|---|---|---|---|
| `poison` | 1000 | 3 | 5 (further behind) | -3/s (gone in 1s) |
| `bleed` | 500 | 4 | 3 (tighter) | -8/s (gone in 0.5s) |

Bleed: shorter overall duration (4s vs 8s) but double the trail
density + wider zone, keeping per-cast damage budgets comparable.
Poison is sustained pressure; bleed is burst.

Tests: `tests/status-movement.test.ts` adds 5 (poison + bleed spawn
coords, stationary no-pulse, no `CYCLE_RUBBER` emission). Existing
poison smoke test in `tests/status.test.ts` updated from asserting
`CYCLE_RUBBER` to asserting `SPAWN_ZONE death`.

##### Post-CP18 audit — dead callers

After CP18d, every per-player CYCLE_* command kind has **zero
callers**. Same for the `modifyBrakePlayer` effect (`src/game/spells/effects/modify-physics.ts`)
and the stale CP17 comments in `src/armagetron/types.ts`. All of it is
**CP18.1**'s cleanup task — held off so the present CP18 diff is
purely additive + behavioral.

Total new tests across all four sub-CPs: 35 (12 zones + 9 turbo + 1
TELEPORT serializer + 9 status movement + 5 poison/bleed + 1 updated
poison smoke test offsetting one of the new ones — net delta 35).
Suite: 259 → 294.

#### CP17 — Engine command probe (landed)

19 speculative console commands fired against a live
codefossa/armagetronad 0.2.9_alpha boot. Major findings reshape the
roadmap: per-player physics is dead, but TELEPORT / RESPAWN_PLAYER /
non-death zone types are live.

Tooling:

- `src/diag/probe-commands.ts` — catalog of 19 probes (per-player
  CYCLE_*, alternate zone types, messaging variants, teleport,
  resurrection).
- `src/diag/probe.ts` — `runProbeSet()` emits a marker line then the
  raw command via the existing command queue; gated on
  `NQ_PROBE_COMMANDS=1`.
- `scripts/parse-probe-results.mjs` — reads `docker compose logs
  armagetron` on stdin and correlates "Command X unknown" / "invalid
  format" lines with the marker that preceded them. Prints a per-probe
  verdict.
- `docker-compose.yml` + `docker/entrypoint.sh` forward
  `NQ_PROBE_COMMANDS` through the user-switch barrier.

Verdicts (full table in `docs/engine-surface.md`):

- ❌ **Per-player CYCLE_* (SPEED / RUBBER / BRAKE / DELAY / ACCEL).**
  Engine returns "Input error reading CYCLE_X: invalid format." for all
  five. The command name is recognised but the per-player syntax
  doesn't exist on this build. Impact:
  - `/turbo` is a silent no-op today (it sets `CYCLE_BRAKE admin -40`,
    which the engine rejects).
  - `status-engine modify-physics` primitives are no-ops.
  - The per-caster rubber primitive flagged as a CP17 candidate is
    impossible via this syntax. Zone mediation is the path.
- ❌ `CYCLE_INVULNERABLE` / `SEND_MESSAGE` / `CONSOLE_MESSAGE_PLAYER` /
  `PLAY_SOUND` / `SET_POSITION` — `Command X unknown`. Don't exist.
- ✅ `SPAWN_ZONE teleport` / `win` / `fortress` / `ball` —
  `Must be called while a grid exists!` (recognised, needs active
  round). Unlocks `mobility-blink` (teleport zones), `terrain`
  (fortress), and objective primitives (win / ball).
- ✅ `TELEPORT <name> <x> <y>` — accepted; needs a grid. **Direct
  teleport primitive** for mobility-blink without zone mediation.
- ✅ `RESPAWN_PLAYER <name>` — accepted; needs a grid. **Unlocks the
  `resurrection` category.**
- ✅ `CENTER_MESSAGE <msg>` — accepted; visible to clients. Boss
  telegraph primitive for `meta` category.
- ✅ `PLAYER_MESSAGE <name> "<msg>"` — accepted; needs an online
  recipient and a quoted message. Earlier "silently drops" reports
  were the no-match path firing the same way.

Code-level flagging:

- `src/armagetron/types.ts` — `CYCLE_*_PLAYER` kinds kept in the union
  but annotated with the CP17 verdict so future readers know every
  call site is a no-op pending the rewrite.
- `src/armagetron/commands.ts` — emit cases for those kinds get a
  matching comment.
- `src/game/spells/defs/turbo.ts` — top-of-file comment promoted to
  "KNOWN BROKEN" with a sketch of the zone-mediated rewrite (CP18).

Tests (`tests/probe.test.ts`, 7 tests):

- Catalog has ≥15 entries, unique slug-safe labels, non-empty
  command + note for each.
- `runProbeSet` emits `2N + 1` queue entries (marker + raw + final
  done marker).
- `maybeRunProbeAtBoot` honours the env gate (`NQ_PROBE_COMMANDS != 1`
  → no-op).

How to re-run:

```bash
NQ_PROBE_COMMANDS=1 docker compose up -d --build
# Wait for "engine probe — done" in logs/neonquest.log
docker compose logs armagetron | node scripts/parse-probe-results.mjs
docker compose down
```

#### CP16 — Second family wave (landed)

Three more family templates seeded with multiple variants each. CP11
landed 3 families × 19 spells; CP16 adds 3 more families × 23 spells
collectively. Catalog 30 → 42; family count 3 → 6. The roadmap's
"past 50 spells" target carries to CP17 (a third wave or expanding the
existing six).

New family templates (`src/game/spells/families/`):

- `heal-self.ts` — `targeting: "self"`, category `healing`. Param:
  rubber amount + mana cost + cooldown + level gate. Effects:
  `modifyRubber` + `notify`. Notes the existing global-rubber semantics
  (a heal grants rubber to everyone on grid) and flags a per-caster
  rubber primitive as a Phase 3 follow-up.
- `cc-applier.ts` — category `control` (locked), per-variant `status`
  (rooted / silenced / slowed / confused), per-variant `targeting`
  (single random or AoE-at-target). Proves family templates compose
  across two orthogonal axes (status × targeting) without explosion.
- `static-zone.ts` — category `attack-zone` (locked), `targeting:
  "aoe-at-caster"`, zero outward velocity. Inverse of `projectile`:
  bigger radius, slower shrink, area denial.

Refactored existing spells onto the new templates:

- `heal` → `heal-self`
- `binding-coil`, `snare` → `cc-applier`
- `minefield` → `static-zone`

New variants (12 total):

| Family | New ids |
|---|---|
| heal-self | `mend`, `triage`, `regenerate` (level-gated) |
| cc-applier | `hush` (silence), `disorient` (confuse), `web` (AoE slow), `paralyze` (gated root), `silence-veil` (gated AoE silence), `chaos-touch` (cheap confuse) |
| static-zone | `tarpit`, `smolder`, `crater` (gated huge) |

Tests:

- `tests/spell-families.test.ts` gains 11 tests across the three new
  families (locked category/targeting invariants, levelGate forwarding
  for each, per-variant axis flexibility for `cc-applier`, effect-count
  discipline).
- `tests/spells.test.ts` gains CP16 ids assertion, cc-applier-cohesion
  + static-zone-cohesion checks, and the `>= 42 spells` catalog floor.

#### CP15 — Loot analytics view (landed)

Three Postgres materialised views over `LootDrop`, exposed both as
typed helpers and as a `GET /loot-analytics` endpoint on the replay API.

Views (migration `20260525090000_loot_analytics`):

- `loot_drop_rate_by_level (player_level, attempts, drops, hit_rate)` —
  the canonical "is the decay curve healthy?" dataset. `hit_rate` is
  `COUNT(defId)::float / COUNT(*)` (uses CP9's deliberate empty-roll
  rows in the denominator).
- `loot_drops_per_item_by_level (def_id, player_level, appearances)` —
  drop incidence per item per level. Spots items that overperform or
  never appear at a given level band.
- `loot_drops_per_anchor (anchor_id, visits, pickups, hit_rate, avg_player_level)` —
  per-anchor traffic + average visitor level. Catches hot spots / dead
  spots on the map.

Each view has a unique index (required for non-blocking
`REFRESH MATERIALIZED VIEW CONCURRENTLY`).

Module (`src/game/loot-analytics/index.ts`):

- `getDropRateByLevel()`, `getDropsPerItemByLevel()`, `getDropsPerAnchor()`
  — typed `$queryRaw` helpers. Each coerces Postgres `bigint` counts to
  plain JS `number` at the boundary (JSON.stringify rejects BigInt).
- `refreshAll()` — issues `REFRESH MATERIALIZED VIEW CONCURRENTLY` for
  each view in sequence. A failure on one view logs and continues; the
  others still refresh. View names come from a `const` array — no
  dynamic interpolation of identifiers.
- `registerLootAnalyticsRefresh()` — schedules `refreshAll` on the
  unified tick loop (default every 10 min via
  `LOOT_ANALYTICS_REFRESH_MS`; `LOOT_ANALYTICS_ENABLED=0` skips
  registration).

Replay API (`src/replay-api/server.ts`):

- New `GET /loot-analytics` returns `{ dropRateByLevel, dropsPerItemByLevel, dropsPerAnchor }`
  in one response. Three views fetched in parallel; reads the last
  refreshed snapshot (does not force a refresh on the hit).

Wiring (`src/index.ts`): boot adds `registerLootAnalyticsRefresh()` after
the autocaster.

Tests (`tests/loot-analytics.test.ts`, 6 tests):

- BigInt → number coercion on each view's count columns.
- Each query helper hits the correct view name in its SQL.
- `refreshAll` issues exactly one `REFRESH ... CONCURRENTLY` per view
  in canonical order.
- A failed refresh on view 1 doesn't block views 2 and 3 from
  refreshing.

#### CP14 — Replay-viewer read API (landed)

Wire-format pin for the Phase 3 frontend scrubber. A small HTTP service
(`src/replay-api/`) exposes `GET /replay?from=&to=&player=&limit=`
returning joined PositionLog + CombatLog rows over the time window.

Why a separate process and not a route on the main script: the main
process's stdout is reserved for Armagetron console commands. Any HTTP
framework noise on stdout would be interpreted as a "command FOO
unknown" by the engine. Sibling process, same Postgres, same Prisma
client.

Wire format (`src/replay-api/types.ts`):

- `ReplayResponse { from, to, player, positions[], casts[] }` — ISO-8601
  string timestamps, raw Armagetron-grid float coordinates,
  `CastResult` enum carried as a plain string (avoids coupling clients
  to our Prisma generated types).
- Per-table cap (`limit`) defaults to 10_000 and clamps at 50_000.

Modules:

- `parse.ts` — pure `URLSearchParams → ParseResult` validator. Rejects
  missing `from` / `to`, unparseable dates, `from >= to`, empty `player`
  (frontend bug — fail fast), non-positive `limit`. Clamps `limit` to
  `MAX_LIMIT`.
- `handlers.ts` — two parallel Prisma `findMany`s (no SQL UNION; the
  consumer interleaves client-side). When `player` is set, it filters
  both `PositionLog.playerAuth` and `CombatLog.caster`. Both queries
  share `at: { gte: from, lt: to }` and `take: limit`.
- `server.ts` — Node built-in `http` (no Express). Two endpoints:
  `/replay` and `/health`. JSON responses with the
  `application/json; charset=utf-8` header. SIGINT/SIGTERM closes the
  listener and disconnects Prisma. Auto-starts only when invoked as
  the entry script.

Scripts (`package.json`):

- `npm run replay-api` — `node dist/replay-api/server.js`
- `npm run dev:replay-api` — `tsx watch src/replay-api/server.ts`

Tests (`tests/replay-api.test.ts`, 19 tests):

- 10 `parseReplayQuery` cases: missing/invalid `from`/`to`, `from>=to`,
  empty / non-empty `player`, negative `limit`, clamp to `MAX_LIMIT`,
  default `limit`, `player: null` when absent.
- 5 `getReplay` cases: wire-shaped response with both tables, player
  filter applied to both `playerAuth` and `caster`, no filter when
  `player: null`, `limit` forwarded to both `take`s, null preservation
  on optional `CombatLog` columns.
- 4 HTTP integration cases (ephemeral port + `http.request`):
  `/health` → 200, valid `/replay` → 200 with wire shape, invalid
  `/replay` → 400 + reason, unknown path → 404.

#### CP13 — Bot autocaster (landed)

Bots became valid spell *targets* in CP10. CP13 makes them initiators
too. A periodic ticker walks the `bots` slice, rolls a per-bot chance,
and on hit picks a random spell from a curated allowlist and pushes it
through `castAsBot` — a new entry point in `cast.ts` that bypasses the
human `getPlayer` / `setMana` calls but otherwise runs the full
cast/counter pipeline.

`castAsBot` in `src/game/spells/cast.ts`:

- No DB lookup; treats the caster as having synthetic level (default 100)
  and uncapped mana.
- Still runs `validateCast` with on-grid / silenced / cooldown /
  already-casting gates. Failed validation is silent (bots don't chat
  rejection reasons).
- Same cast-window pipeline as humans: registers an `ActiveCast`, emits
  the broadcast announce so humans can see "bot is casting X...",
  schedules `resolveActiveCast(id)` at `now + castTimeMs`. Counter
  spells from humans can intercept a bot cast normally.
- `level` parameter controls scaled cast time only — bots don't level up.
  Default 100 ≈ 2.7s windows.

Autocaster module (`src/game/bot-autocaster/index.ts`):

- Env config: `BOT_AUTOCAST_ENABLED` (`1`/`0`, default `1`),
  `BOT_AUTOCAST_INTERVAL_MS` (default 5000), `BOT_AUTOCAST_CHANCE`
  (default 0.3), `BOT_AUTOCAST_LEVEL` (default 100).
- Curated `BOT_SPELLS` allowlist: `dart`, `bolt`, `shard`, `hex-of-decay`,
  `mana-blight`, `snare`, `dash`, `iron-skin`, `bulwark`. Excludes
  counter spells (need reactive triggering) and gated late-game spells.
- `autocastTick()` is exported so tests drive it without the tick loop.
  Random source (`Math.random`) is swappable via `_setRandom` for
  deterministic tests.
- `registerBotAutocaster()` schedules the tick on the unified loop;
  disabled mode skips registration.

Wiring (`src/index.ts`): boot registers the autocaster after the
retention sweeper and before `startTick()`.

Tests (`tests/bot-autocaster.test.ts`, 10 tests):

- `castAsBot` never calls `getPlayer` / `setMana` (mock fails loud).
- Off-grid / unknown-spell / silenced / cooldown rejections are silent
  (no CombatLog row, no chat).
- `autocastTick` with no bots is a no-op (random source not even queried).
- `chance = 0` → never casts; `chance = 1` with seeded rolls → both bots
  initiate. Cooldown blocks the immediate re-roll on the next tick.
- Curated allowlist excludes counter spells; every id resolves in the
  registry (no stale references).

#### CP12 — Retention sweep (landed)

PositionLog, CombatLog, and LootDrop now have bounded growth. A single
unified-tick-loop sweeper deletes rows past per-table retention windows
in batched DELETEs, hourly by default.

Module (`src/game/retention/index.ts`):

- Env config (read once at module load, overridable in tests):
  - `RETENTION_ENABLED` (`1`/`0`, default `1`)
  - `RETENTION_POSITION_LOG_DAYS` (default 30; `0` disables that table)
  - `RETENTION_COMBAT_LOG_DAYS` (default 30)
  - `RETENTION_LOOT_DROP_DAYS` (default 30)
  - `RETENTION_SWEEP_INTERVAL_MS` (default 3,600,000)
  - `RETENTION_BATCH_SIZE` (default 1000)
  - `RETENTION_MAX_ITERATIONS` (default 50 — bounds per-sweep work)
- `sweepOnce(now?)` returns `{ positionLog, combatLog, lootDrop }`
  row-deletion counts. Each enabled table iterates batched DELETEs until
  a partial batch (no more eligible rows) or the iteration cap fires.
- Batched DELETE via `$executeRaw` with a `LIMIT` subquery:
  `DELETE FROM "T" WHERE id IN (SELECT id FROM "T" WHERE at < $cutoff LIMIT $n)`.
  Bounds lock duration and transaction size; `deleteMany` has no LIMIT
  and would try to delete everything past the cutoff in one statement on
  the first run.
- Table whitelist is enforced by a `PurgeableTable` union + a switch over
  literal SQL — no string interpolation of table names. Audits stay
  grep-able by SQL text.
- `registerRetentionSweeper()` registers a ticker on the unified loop
  (`everyMs: sweepIntervalMs`). When disabled, registration is skipped.

Wiring (`src/index.ts`):

- Boot adds `registerRetentionSweeper()` after the position-log flusher
  and before `startTick()`.

Tests (`tests/retention.test.ts`, 8 tests):

- No eligible rows → 0 deletions, one probe DELETE per enabled table.
- Partial-batch return ends the per-table loop after a single iteration.
- Full-batch returns trigger another iteration; partial-batch stops it.
- `maxIterationsPerSweep` caps total work even if the feed never empties.
- `retentionDays = 0` skips that table entirely (no SQL emitted).
- Cutoff math is `now − retentionDays` per table (independent windows).
- Each DELETE is parameterised with `(cutoff, batchSize)`.
- A rejected `$executeRaw` bubbles up so the ticker logs and the next
  sweep can retry; the buffer isn't being held.

#### CP11 — Spell family templates + second content sprint (landed)

The roadmap's path from ~20 spells to 2000 is ~50 parametric families × ~40
variants each. CP11 seeds the pattern with three families, refactors the
existing spells that fit them, and ships 11 new variants. Catalog jumps
from 19 to 30 spells; every new spell is a 7-to-13 line config call into
a family builder, not a hand-written def.

Family templates (`src/game/spells/families/`):

- `projectile.ts` — attack-projectile category, `aoe-at-target` targeting,
  one `spawnZone` + one `announce`. Variants tune radius, growth, outward
  velocity, cost, cooldown, optional `levelGate`. Locks category +
  targeting; everything else is parametric.
- `dot-applier.ts` — debuff category, applies one of `poison`/`bleed`/
  `mana-burn`. Targeting is per-variant (`random-other-on-grid` for
  single, `aoe-at-target` for AoE). Optional duration override.
- `buff-self.ts` — `targeting: "self"`, applies a status to the caster.
  `category` is per-variant — overclock → `buff`/`mobility`, warded →
  `defense`, phased → `phasing`. Proves the templates don't lock category.

Refactors (existing spells now thin family calls):

- `bolt` → `projectile`
- `hex-of-decay` → `dot-applier`
- `dash`, `bulwark`, `phase-shift` → `buff-self`

New spells (11 total):

| Family | New ids |
|---|---|
| projectile | `dart`, `shard`, `lance`, `javelin` (level-gated) |
| dot-applier | `bleeding-curse` (bleed), `mana-blight` (mana-burn), `contagion` (poison AoE, level-gated) |
| buff-self | `adrenaline` (overclock 8s), `iron-skin` (warded 3s), `blur` (phased 1.5s), `second-wind` (overclock 15s, level-gated) |

`exactOptionalPropertyTypes` interaction: `levelGate` is conditionally
spread into the SpellDef literal so `undefined` doesn't leak into the
type — the family builder takes `levelGate?: number` but only emits the
field when set.

Tests:

- `tests/spell-families.test.ts` (13 tests, new) — per-family invariants:
  locked category/targeting for `projectile` and `dot-applier`,
  per-variant category for `buff-self`, effect-count discipline, gate
  forwarding, purity (same params → equivalent SpellDef shape), and
  variant coverage across all three dot status ids.
- `tests/spells.test.ts` gains a CP11 ids assertion, a projectile-family
  cohesion check (same category, distinct tuning), and a `>= 30 spells`
  catalog floor.

#### CP10 — Bot-on-grid wiring (landed)

Bots were already verified by the Phase 0 probe (`PLAYER_AI_ENTERED`,
`ONLINE_AI`) but never routed into the runtime. Now they are:
random-other targeting picks bots, AoE chained CC lands on bot
targets, and the dev loop no longer needs three humans to test spells
that target other players.

Parser (`src/armagetron/ladderlog.ts` + `src/armagetron/types.ts`):

- New `PLAYER_AI_ENTERED` event: `<name> <screen_name with spaces>`.
  Distinguished from `PLAYER_ENTERED_GRID` only by the missing IP
  field — bots don't have one.

Session (`src/game/session.ts`):

- New `bots` Set alongside `active`. Two distinct slices on purpose:
  `active` is humans-with-Player-rows (XP / loot / cast eligible),
  `bots` is AI players (valid spell targets but no DB side effects).
- `onBotEntered(name, screenName)` mirrors `onPlayerEntered` minus the
  DB upsert and welcome chat. Adds to `bots` + `onGrid`.
- `onPlayerLeft` now clears every slice — `PLAYER_LEFT` fires for
  bots too, and the cleanup is identical.
- `onRoundStarted` refills `onGrid` from both `active` and `bots` so
  the bot roster respawns alongside humans.

Existing guards already gate on `active.has(name)`:
- `inventory.rollKillDrop` (no FK violation on bot predators)
- `leveling.award` (no XP for bots)
- `loot/anchors.onPosition` (bots don't trip anchors)

These continue to work — bots-in-onGrid doesn't leak into any of the
human-only paths.

Dispatch (`src/index.ts`): one new case calling `onBotEntered`.

Tests:

- `tests/ladderlog.test.ts`: 3 new parser tests (with screen name, with
  single-word screen name, missing-screen-name → UNKNOWN).
- `tests/session-bots.test.ts` (new, 5 tests): bot enters → bots+onGrid;
  PLAYER_LEFT cleans both paths; ROUND_STARTED refills onGrid from both
  rosters; a bot in onGrid is eligible for random-other targeting.

#### CP9 — LootDrop telemetry (landed)

Every anchor pickup now writes one `LootDrop` row, including empty rolls
(`defId = null`). This is the dataset that lets us tune CP6's drop
curve from observed distributions instead of intuition.

Schema (`prisma/schema.prisma` + migration `20260524091500_loot_drop`):

- `LootDrop { id BigSerial, at, playerAuth, playerLevel Int, anchorId,
  anchorX Float, anchorY Float, defId String?, quality Int? }`.
- `playerLevel` is a snapshot — analytics need the level *at pickup*,
  not the player's current level (which keeps changing).
- `defId` and `quality` are nullable; both null means the roll returned
  nothing. Empty rolls are essential — without them the drop-rate
  denominator is unknowable.
- Indexes: `(at)`, `(playerAuth)`, `(defId)`. Anchor-grouped queries
  scan well at 5 anchors; no index there yet.
- No FK to Player — matches CombatLog / PositionLog precedent so bots
  trip telemetry too.

Wiring (`src/game/loot/anchors.ts`):

- `triggerPickup` calls `logLootDrop` after `createItem` (or directly
  in the empty-roll branch), fire-and-forget so a telemetry outage
  can't break the loot path.
- Captures both `def?.id ?? null` and the created `Item.quality` so
  when quality scaling lands the historical record is meaningful.

Repo helper (`src/db/repo.ts`):

- `logLootDrop(entry)` — single Prisma `create`. Volume is ~10/min at
  the current anchor cadence (5 anchors × 30–60 s respawns), so no
  batching needed.

Sample queries the schema is designed for:

```sql
-- drop rate by level
SELECT "playerLevel",
       COUNT(*)                                     AS attempts,
       COUNT("defId")                               AS drops,
       (COUNT("defId")::float / COUNT(*))           AS hit_rate
  FROM "LootDrop"
 GROUP BY "playerLevel" ORDER BY "playerLevel";

-- per-item appearance by level
SELECT "defId", "playerLevel", COUNT(*)
  FROM "LootDrop" WHERE "defId" IS NOT NULL
 GROUP BY "defId", "playerLevel";

-- which anchors get visited
SELECT "anchorId", COUNT(*) FROM "LootDrop" GROUP BY "anchorId";
```

Tests: `tests/loot-anchors.test.ts` gains 3 new tests asserting the
row shape (player level + anchor metadata), that empty rolls write
`defId = null`, and that pickups without a Player record skip
telemetry (no orphan rows).

#### CP8 — PositionLog (landed)

Sampled per-player position writes to a new `PositionLog` table. Unblocks
the Phase 3 replay viewer and feeds "which anchors actually get visited?"
analytics for CP6 tuning.

Schema (`prisma/schema.prisma` + migration `20260524083000_position_log`):

- `PositionLog { id BigSerial, at, playerAuth, x Float, y Float }`.
- Indexes: `(at)` for time-range scans, `(playerAuth, at)` for per-player
  replay slices.
- No FK to Player — matches CombatLog precedent; bot positions are valid
  for replay and FK validation would dominate write cost at our volume.

Sampling + buffering (`src/game/position-log/index.ts`):

- Per-player counter; the Nth call samples (default N=5). At engine's
  ~3 Hz that's ~0.6 Hz/player → ~35k rows/hr at the 16-player cap.
- In-memory row buffer, flushed by:
  - the unified tick loop every `POSITION_LOG_FLUSH_MS` (default 1000ms),
  - synchronously on overflow once the buffer hits `POSITION_LOG_MAX_BATCH`
    (default 200 — bounds memory if the DB stalls),
  - a final drain in `shutdown()` so a graceful exit doesn't drop the
    in-flight buffer.
- Flush errors drop the in-flight rows rather than retry; the next tick
  collects fresh ones. Bounded-memory matters more than completeness for
  this kind of telemetry.
- Env config: `POSITION_LOG_ENABLED` / `_SAMPLE_RATE` / `_FLUSH_MS` /
  `_MAX_BATCH`. Setting `POSITION_LOG_ENABLED=0` skips registration of
  the flusher (no idle tick work).

Wiring:

- `src/game/session.ts` `setPosition` calls `recordPosition` after the
  loot proximity check. Synchronous, cheap (Map lookup + push).
- `onPlayerLeft` calls `clearForPlayer` so a returning player starts
  sampling from their first event instead of inheriting a stale offset.
- `src/index.ts` boot registers the flusher alongside the other tickers;
  `shutdown()` does a final drain before disconnecting Prisma.

Tests (`tests/position-log.test.ts`, 9 tests):

- Sampling: every Nth per player, per-player counter independence,
  `clearForPlayer` resets cleanly, disabled mode is a no-op, rate=1
  records every call.
- Flush: empty buffer no-op, drain → `createMany`, overflow triggers
  microtask flush, DB error drops rows (buffer stays bounded).

#### CP7 — First spell-content sprint (landed)

15 new declarative spell defs land the original Phase 2 goal: prove the
component spell system scales by composition, not special cases. Every
new spell is ~15 lines, every effect is reused from the existing
primitive library, and the catalog now covers 13 of the 17 categories
(summon / terrain / meta / resurrection still require engine work).

New spells (`src/game/spells/defs/`):

| Category           | Spells                                                |
|--------------------|-------------------------------------------------------|
| attack-projectile  | `bolt`                                                |
| attack-zone        | `minefield`                                           |
| attack-targeted    | `execute` (killTarget), `rend`, `mana-leech`          |
| debuff             | `hex-of-decay`, `mind-spike`, `mark-of-doom`          |
| control            | `binding-coil`, `snare`                               |
| mobility           | `dash`                                                |
| defense            | `bulwark`                                             |
| phasing            | `phase-shift`                                         |
| utility            | `antidote`                                            |
| counter            | `reflect-shield` (action `reflect`, vs ward's `negate`) |

Primitive coverage summary (existing + CP7):

- `spawnZone` — fireball, bolt, minefield (3 variants from small/fast to
  large/slow)
- `killTarget` — execute (first user)
- `applyStatus` — 10 spell uses across all 5 status categories
- `restoreMana` — mana-leech via the new `toCaster` option (also used
  by potion-red)
- `counter` — ward (negate), reflect-shield (reflect)
- `purify` — antidote

API tweak (`src/game/spells/effects/restore-mana.ts`): `restoreMana`
gains a `{ toCaster?: boolean }` option so drain-style spells (target
the enemy, recover the mana yourself) can compose with `applyStatus`
without a custom effect.

`/spells` handler (`src/chat/handlers/spells.ts`):

- Now groups output by category with `-- category --` headers.
- Optional category filter: `/spells attack-aoe` (exact) or `/spells
  attack` (prefix match — single match only, else "unknown").
- Listing past 10 spells is the threshold the roadmap called out for
  this change.

Test catalog (`tests/spells.test.ts`):

- Dropped the brittle `["fireball","heal","turbo","ward"]` exact match.
- New invariants: every spell has a canonical category, manaCost > 0,
  cooldown >= 0, at least one effect; counter spells have a `counters`
  config with at least one category; catalog covers >= 12 categories.
- Existing `validateCast` smoke suite unchanged.

#### CP6 — Position-based loot anchors (landed)

Loot is now picked up off the floor, not handed out for kills. Five fixed
anchors on the freestyle map; players walk through one and roll a single
item out of the ItemDef registry. Rate scales by `dropLevel`: items
designed for low-level players become rare for high-level players.

Drop math (`src/game/loot/drop-table.ts`):

- Each ItemDef gains optional `dropLevel` + `dropBaseRate`. Without both,
  the item is not droppable from anchors.
- Per-pickup chance: `dropBaseRate * min(1, dropLevel / max(playerLevel, 1))`.
- Items are rolled INDEPENDENTLY in registry order — first hit wins. This
  prioritises rare items on overlap and naturally tapers everything at
  high levels.
- Worked example: at L1 the rainbow potion fires at 95%; at L1000 the same
  potion fires at 0.095% (validated statistically + via direct chance
  assertions in `tests/loot-drop-table.test.ts`).

New item — `potion-rainbow` (`src/game/items/defs/potion-rainbow.ts`):

- Effect: `grantLevelXp()` — awards XP equivalent to one level at the
  consumer's current level (`xpForLevel(L+1) - xpForLevel(L) = (2L+1)*5`).
  May or may not cause a level-up depending on the recipient's progress —
  by design, so timing doesn't dominate the potion's value.
- Drop tuning: `dropLevel: 1`, `dropBaseRate: 0.95`. Built for new players.
- `/drink rainbow` routes through the existing `useItem` flow.
- New `XpReason.POTION_RAINBOW` enum value + migration
  `20260524072800_xpreason_rainbow`.

Existing item drops backfilled:

- `potion-red`: `dropLevel: 5`, `dropBaseRate: 0.5` — common early-game loot.
- `potion-brown`: `dropLevel: 20`, `dropBaseRate: 0.3` — mid-tier mobility tool.

Anchors (`src/game/loot/anchors.ts`):

- Hardcoded `LootAnchor[]` for the freestyle map: four quadrant anchors
  (radius 8, 30s respawn) + one centre anchor (radius 6, 60s respawn).
- Per-anchor `available` flag + `respawnTimers` map. On pickup the anchor
  is reserved *synchronously* before the async DB roll, so a burst of
  GRIDPOS events for the same player can't double-pick.
- `onPosition(name, x, y)` is called from `session.setPosition` on every
  `PLAYER_GRIDPOS` event. Fire-and-forget; errors caught locally.
- Pickup flow: reserve → schedule respawn timer → load Player → `rollLoot`
  → `createItem` (+ signed CRAFT transfer from CP5) → `sayTo` with the
  loot color. If the roll returns null the anchor still cools down — the
  attempt counts.
- Visual: `registerLootTicker` re-emits a yellow `target` zone every 4s
  for each available anchor, with shrink rate matched to the refresh
  cadence so the marker pulses smoothly. Anchors in cooldown stop
  refreshing; the in-flight zone shrinks out and the spot looks empty.

Wiring:

- `src/index.ts` boot calls `registerLootTicker()` alongside mana / status
  tickers.
- `src/game/session.ts` `setPosition` delegates to `lootOnPosition(...)`
  after recording the position.

Tests:

- `tests/loot-drop-table.test.ts` (11 tests) — `dropChances` shape and
  scaling at L1/L20/L1000; `rollLoot` deterministic-sequence behaviour;
  statistical drop-rate checks for the rainbow potion at L1 and L1000.
- `tests/loot-anchors.test.ts` (7 tests) — anchor catalog; non-active
  player ignored; positions outside any radius are no-ops; synchronous
  reservation before async work; respawn timer boundary; double-pickup
  prevention when a second player enters during cooldown.

#### CP5 — Item system + provenance (landed)

Items are now first-class entities with their own ownership history, baking marketplace prerequisites in from day one. `InventoryItem` (qty-per-(player, kind)) is gone; in its place: `Item` rows and an append-only, HMAC-signed `ItemTransfer` log.

Schema:

- `Item` — cuid `id`, `defId` (plain text, references the in-process registry — no FK so adding a def doesn't require a migration), `ownerAuth?` (null for unowned / destroyed), `charges?`, `quality` (1–5), `createdAt`.
- `ItemTransfer` — BigSerial id, `itemId`, `fromAuth?`, `toAuth?`, `reason` (`CRAFT`/`DROP`/`PICKUP`/`CONSUME`/`TRADE`/`DESTROY`), `at`, `signature`. ON DELETE CASCADE from `Item`.
- `ItemKind` Postgres enum dropped — the in-process `ItemKind` union (consumable / wand / ring / weapon / trinket) replaces it.

HMAC signing (`src/db/signing.ts`):

- HMAC-SHA256 over `${itemId}|${fromAuth ?? ""}|${toAuth ?? ""}|${reason}|${at.toISOString()}`, keyed on `ITEM_HMAC_SECRET` env var.
- Dev-default secret with a startup warning if the env var is unset.
- `verifyTransfer()` uses `timingSafeEqual`; rejects on any field tamper, signature-length mismatch, or bogus hex.

Repo (`src/db/repo.ts` additions):

- `createItem({ defId, ownerAuth, charges?, quality? })` → creates Item + initial CRAFT transfer in one Prisma transaction.
- `transferItem({ itemId, fromAuth, toAuth, reason })` → updates `Item.ownerAuth`, writes signed transfer. Guarded on `fromAuth === currentOwner` so concurrent grabs can't double-spend.
- `destroyItem({ itemId, fromAuth, reason })` → soft-destroy: sets `ownerAuth = null` + writes signed transfer. Item row stays so transfer history persists. `getOwnedItems` filters by `ownerAuth = name`.
- `findOwnedByDef(authName, defId)` → oldest-first lookup for "/drink red"-style flows.

ItemDef registry (`src/game/items/`):

- `types.ts` — `ItemDef` mirrors `SpellDef`: `id`, `kind`, `name`, `display?`, `defaultCharges?`, `effects: EffectFn[]`.
- `registry.ts` — static list of defs + lookup helpers.
- `defs/potion-red.ts` (consumable, `restoreMana(50)`).
- `defs/potion-brown.ts` (consumable, `applyStatus("overclock", { toCaster: true })`).

Reusing spell effects from items:

- `CastContext.spell` is now optional. Items build a context with `caster`, `casterLevel`, and a self-`target`, leaving `spell` undefined.
- `counter` effect guards against missing `spell` (it's spell-only); every other primitive is spell-agnostic and works against items unchanged.
- New `restoreMana(value)` effect (`src/game/spells/effects/restore-mana.ts`) raises target mana to min(current + value, manaMax). Items + a future mana-restore spell share it.

useItem (`src/game/items/use.ts`):

- Loads + verifies the Item, checks ownership, looks up the def, builds the CastContext, runs `def.effects` in order, then consumes — destroy with CONSUME for consumables, decrement charges otherwise.
- Errors per-effect caught so a half-running item still completes consumption.

Handler rewrites:

- `drink.ts` — token → defId → `findOwnedByDef` → `useItem`. No more `ItemKind` enum.
- `craft.ts` — recipe matcher works on defIds; canonical key is sorted defIds joined by `+`. Whole craft (reserve N inputs by id, destroy each with signed transfer, create output with signed transfer) is one Prisma transaction.
- `inv.ts` — groups owned items by defId, falls back to defId text for orphaned types.
- `inventory.ts` (kill drop) — `createItem({ defId: "potion-red", ownerAuth: predator })`.

Tests:

- `tests/signing.test.ts` (10 tests) — determinism, tamper detection on every field, signature-length checks, null vs empty-string discrimination.
- `tests/items.test.ts` (7 tests) — registry shape, useItem ownership/def/effect/consume flow with mocked prisma.
- `tests/crafting.test.ts` updated to defId-based recipes.

#### CP4 — Status engine v2 (landed)

The status engine grew from "three flavours of debuff" into the data backbone for every gate, counter primitive, and future item. Catalog is now the 12 canonical statuses, plumbing is generic.

Type shape changes (`src/game/status/types.ts`):

- New `StatusCategory` union (`dot`/`cc`/`debuff`/`buff`/`hex`) declared in `src/game/status/categories.ts`.
- `StatusDef` requires `category`, `dispellable`, `stacking`. Optional `gates: { cantCast, cantUseItems, randomTargeting, castTimeMult, manaCostMult }`.
- `StatusId` is now the canonical 12: `poison, mana-burn, bleed` (dot), `silenced, rooted` (cc), `slowed, confused` (debuff), `overclock, warded, phased` (buff), `doom, marked` (hex). `frost` removed; `entropy/slipstream/fracture/weakened` (CP3 stubs) removed too.

Apply / lifecycle (`src/game/status/apply.ts`):

- `stack` (default): remaining + new duration, capped at 60s.
- `refresh`: replaces with the new duration.
- `ignore`: no-op when already active.
- Immunity (`src/game/status/immunity.ts`) blocks new applications per (player, category). `phased`'s `onApply` self-immunises against dot/cc/debuff for the buff window.
- `removeAll` walks live status ids instead of a hardcoded list.

Data-driven gates (`src/game/spells/cast.ts`):

- `gatesFor(player)` walks active statuses and composes `cantCast` / `randomTargeting` (OR) and `castTimeMult` / `manaCostMult` (multiply).
- Validation reads the composite — specific status ids no longer appear in cast.ts. Adding a new gate-bearing status is one def file with `gates: {...}` and no engine changes.

Counter primitives (`src/game/spells/effects/status-primitives.ts`):

- `cleanse(category?)` — remove all dispellable statuses on the target (filter by category if given).
- `dispel()` — remove one random dispellable cc/debuff.
- `purify(category)` — remove all dispellable in category.
- `removeStatus(id)` — targeted removal (antidote → "poison").
- `applyImmunity(category, ms)` — register an immunity window.

UI / lifecycle:

- `/status` chat handler (`src/chat/handlers/status.ts`) lists active statuses sorted by remaining time, coloured by category, registered in `src/chat/router.ts`.
- `index.ts` now calls `registerStatusTicker()` at boot. The status ticker was wired but never registered — pre-existing bug from Phase 1 CP4.
- `session.onPlayerLeft` also clears immunity entries.

Tests:

- `tests/status-v2.test.ts` (22 tests) — catalog metadata invariants, stacking modes, immunity blocking, counter primitives (cleanse / dispel / purify / removeStatus / applyImmunity), removeAll lifecycle, phased self-immunisation.
- `tests/cast.test.ts` gains two CP4 tests verifying the gates are data-driven (silenced/confused active → cast behaviour without cast.ts knowing the id).

#### CP3 — Cast/counter pipeline (landed)

The biggest behavioral change of Phase 2. `cast()` was fire-and-forget; now it's a two-phase machine.

```
1. /spell invoked
2. Pure validation — on-grid, level, cooldown, mana, silenced, alreadyCasting
3. Deduct mana (multiplied by 1.5× if weakened) + set cooldown
4. Resolve target
5. Open cast window — castTimeMs override > scaling.castTime(level) > instant
   ├─ announce "{caster} is casting {spell}..." for opponents
   └─ register an ActiveCast row (id, caster, spell, target, startedAt, resolveAt, interruptUntil)
6. setTimeout(resolveAtMs) → resolveActiveCast(id)
   ├─ If countered-negate / countered-absorb: skip effects, write INTERRUPTED log
   ├─ If countered-reflect: redirect target to caster, run effects, write REFLECTED log
   ├─ If confused: re-roll random-other-on-grid targets
   └─ Else: run effects in order, write OK log
```

Counter-spells (e.g. `ward`) are `instant: true` — they resolve same-tick, scan active casts in their interrupt window matching the configured categories, and mark exactly one match as countered. Mana cost is proportional: `incoming.manaCost × counters.manaCostFraction` (default 0.7). If no match, the counter pays its own base cost.

Files added / modified:

- `src/game/spells/categories.ts` (new) — `SpellCategory` union (17 categories) + `ALL_CATEGORIES`
- `src/game/spells/types.ts` — `SpellDef` gains required `category`, optional `castTimeMs`, `instant`, `counters`. New `CounterConfig` + `CounterAction`.
- `src/game/spells/active-casts.ts` (new) — `ActiveCast` record, `register/get/getActiveForCaster/findInterruptable/markCountered/markResolved/remove/reset`
- `src/game/spells/cast.ts` — rewritten as the two-phase machine. `validateCast` gains `silenced`, `effectiveManaCost`, `alreadyCasting` gates. `resolveActiveCast(id)` exported for tests + the setTimeout callback.
- `src/game/spells/effects/counter.ts` (new) — `counter()` effect: finds an interruptable cast by category, marks it, settles proportional mana cost
- `src/game/spells/defs/ward-of-still-air.ts` (new) — seed counter (id `ward`, category `counter`, intercepts all attack-* categories with `negate`)
- `src/game/spells/defs/{fireball,turbo,heal}.ts` — declare `category` (attack-aoe / buff / healing). Now use scaled cast times.
- `src/game/status/types.ts` — `StatusId` union expanded with `silenced`, `confused`, `weakened` (def files come in CP4)
- `prisma/schema.prisma` — `CastResult` gains `INTERRUPTED` + `REFLECTED`
- `prisma/migrations/20260523014637_castresult_counter_values/migration.sql` (new)
- `tests/cast.test.ts` (new, 13 tests) — validateCast status gates, active-casts store, integration: cast registration, double-cast rejection, ward intercept, proportional mana, INTERRUPTED log row
- `tests/spells.test.ts` — registry assertion updated for ward; new "every spell declares a category" test


| CP | Status | What landed |
|---|---|---|
| **CP1** | ✅ Done | Roadmap rewrite (`neonquest_roadmap.md`): movement-first retired, spells-as-spectacle pivot, scaling matrix, cast/counter pillar, 17 spell categories, 5 status categories, marketplace scoped as Phase 4+. STATUS.md updated. |
| **CP2** | ✅ Done | Scaling matrix as pure functions (`src/game/scaling/index.ts` + `constants.ts`). 15 new tests pin reference values at L1/L100/L500/L1000. Constants are now the single source of truth for every level-dependent number. |
| **CP3** | ✅ Done | Cast/counter pipeline rewrite — two-phase machine (validate → cast window → resolve). `src/game/spells/active-casts.ts` tracks in-flight casts; `effects/counter.ts` intercepts by category with proportional mana cost (0.7× incoming). `ward-of-still-air` seed counter spell. Status gates wired (silenced rejects, weakened raises mana cost, confused re-rolls target at resolve). Existing 3 spells now use `castTime(level)` from scaling. CombatLog enum gains `INTERRUPTED` and `REFLECTED`. 14 new tests. |
| **CP4** | ✅ Done | Status engine v2 — `StatusDef` gains `category` (one of 5), `dispellable`, `stacking` (`stack`/`refresh`/`ignore`), `gates` (cantCast / cantUseItems / randomTargeting / castTimeMult / manaCostMult). Canonical 12-status catalog: poison, mana-burn, bleed, silenced, rooted, slowed, confused, overclock, warded, phased, doom, marked. Per-player immunity store. cast.ts validation now reads gates from active defs (no hardcoded ids). Counter primitives: `cleanse`/`dispel`/`purify`/`removeStatus`/`applyImmunity`. `/status` chat command. Status ticker is now actually registered at boot (was a pre-existing bug). 22 new tests. |
| **CP5** | ✅ Done | Item system + provenance — replaces `InventoryItem` with `Item` (cuid, defId, ownerAuth, charges, quality) + signed `ItemTransfer` log. HMAC-SHA256 over `(itemId, fromAuth, toAuth, reason, at)` keyed on `ITEM_HMAC_SECRET`. ItemDef registry mirrors SpellDef; items reuse spell effect primitives via an optional-`spell` CastContext. New `restoreMana` effect. `useItem` runs effects then writes a CONSUME transfer. `drink`/`craft`/`inv`/kill-drop all migrated. 17 new tests. |
| **CP6** | ✅ Done | Position-based loot — five fixed anchors on the freestyle map. Drop chance = `dropBaseRate * min(1, dropLevel / max(playerLevel, 1))`, rolled independently per item in registry order. New `potion-rainbow` (grants `(2L+1)*5` XP, drop peak at L1 / 95%, ~0.1% at L1000). Anchor reserved synchronously before async DB work; respawn via setTimeout. Visual yellow target zones pulse via the unified tick loop. 18 new tests. |
| **CP7** | ✅ Done | First content sprint — 15 new declarative spell defs across 9 categories using only existing effect primitives. `restoreMana` gains a `{ toCaster }` option so drain spells (`mana-leech`) can compose with `applyStatus`. `/spells` now groups by category with headers and accepts an optional `/spells <category>` filter. Catalog: 19 spells total spanning 13/17 categories. 5 new tests. |
| **CP8** | ✅ Done | `PositionLog` — sampled per-player positions to a new BigSerial table. Per-player counter samples every Nth event (default 5 of ~3 Hz → ~0.6 Hz/player). In-memory buffer flushes via the unified tick loop, on overflow, and during graceful shutdown. Env-driven enable/sample/flush/batch knobs. No FK (bot positions land too, matches CombatLog). 9 new tests. |
| **CP9** | ✅ Done | `LootDrop` telemetry — per-pickup row including empty rolls (defId nullable). Captures `playerLevel` snapshot + anchor id/position so the dataset can answer drop-rate-by-level, per-item appearance, and per-anchor visit-rate queries. Fire-and-forget write, no batching (volume ~10/min). 3 new tests. |
| **CP10** | ✅ Done | Bot-on-grid wiring — new `PLAYER_AI_ENTERED` parser + `onBotEntered` mirrors humans into a separate `bots` slice (no DB row, no XP/loot path). `onGrid` now refills from both rosters at ROUND_STARTED; random-other / AoE targeting picks bots. Existing `active.has` guards keep bots out of all human-only paths unchanged. 8 new tests. |
| **CP11** | ✅ Done | Family templates + second content sprint — three parametric `SpellFamily` builders (`projectile`, `dot-applier`, `buff-self`) seed the path from 30 to 2000 spells. Refactor `bolt`, `hex-of-decay`, `dash`, `bulwark`, `phase-shift` to use them. Ship 11 new variants. Catalog 19 → 30 spells; every new spell is a 7–13 line config call. `buff-self` proves families can take category as a per-variant param (overclock → buff/mobility, warded → defense, phased → phasing). 16 new tests. |
| **CP12** | ✅ Done | Retention sweep — `src/game/retention/` runs hourly on the unified tick loop, deleting PositionLog/CombatLog/LootDrop rows past per-table retention windows. Batched DELETEs via `$executeRaw` with a `LIMIT` subquery; iteration cap bounds per-sweep work. Env-driven knobs for days-per-table + interval + batch size. Whitelisted tables only. 8 new tests. |
| **CP13** | ✅ Done | Bot autocaster — new `castAsBot` in `cast.ts` (no DB lookup, synthetic level, bypasses mana — still runs the full cast/counter pipeline). `src/game/bot-autocaster/` walks the `bots` slice on a ticker, rolls per-bot chance, picks from a curated 9-spell allowlist. Env-tunable interval/chance/level. Counter spells excluded; bot casts are countersable by humans. 10 new tests. |
| **CP14** | ✅ Done | Replay-viewer read API — sibling Node process exposes `GET /replay?from=&to=&player=&limit=` joining `PositionLog` + `CombatLog` over the window. Wire format pinned in `types.ts`. Pure `parseReplayQuery` validator + parallel Prisma `findMany`s in `handlers.ts`. Node built-in `http` server (no framework). `/health` endpoint. `npm run replay-api` / `npm run dev:replay-api` scripts. 19 new tests (parse + handler + HTTP integration). |
| **CP15** | ✅ Done | Loot analytics views — three Postgres materialised views over `LootDrop`: drop rate by level, drops per item × level, drops per anchor. Unique indexes for `REFRESH ... CONCURRENTLY`. Typed `$queryRaw` helpers with bigint→number coercion. Refresh ticker (default 10 min) + new `GET /loot-analytics` endpoint on the replay API. 6 new tests. |
| **CP16** | ✅ Done | Second family wave — three new family templates (`heal-self`, `cc-applier`, `static-zone`). Refactors `heal`, `binding-coil`, `snare`, `minefield` onto them. 12 new spells; catalog 30 → 42. Family count 3 → 6. `cc-applier` proves a family can compose two orthogonal axes (status × targeting) without explosion. 12 new tests (11 family invariants + 1 cohesion). |
| **CP17** | ✅ Done | Engine probe — `src/diag/probe.ts` fires 19 speculative commands at boot under `NQ_PROBE_COMMANDS=1`; `scripts/parse-probe-results.mjs` correlates engine-log responses by marker. Findings: per-player `CYCLE_*` is rejected ("invalid format") — `/turbo` + modify-physics are no-ops today. `TELEPORT`, `RESPAWN_PLAYER`, `SPAWN_ZONE teleport/win/fortress/ball`, `CENTER_MESSAGE`, `PLAYER_MESSAGE` (quoted, online recipient) all confirmed working — unlock mobility-blink / resurrection / terrain / meta / true whisper. 7 new tests. |
| **CP18** | ✅ Done | Zone-mediated movement rewrites (consolidated a/b/c/d). New `src/game/zones/` proximity registry; `TELEPORT` command kind. `/turbo` becomes a per-caster 4s TELEPORT-pulse boost via a 100ms ticker; `overclock`/`slowed`/`rooted` drive heading-based pulses through `StatusDef.onTick`; `poison`/`bleed` lay trailing death zones. Extracted `src/game/positions.ts` as a leaf module to break a circular-import cycle through status effects. 35 new tests; 259 → 294. |
| CP18.1 | ⬜ Next | Cleanup — delete the four dead `CYCLE_*_PLAYER` command kinds + their serializer cases, remove `modifyBrakePlayer` and the modify-physics barrel export, prune the stale CP17 comments in `src/armagetron/types.ts`. All callers were removed in CP18; this is a pure-removal diff with no behaviour change. |

### ChatGPT-driven design refinements (pre-CP3, signed off)

- **Visual language as a P0 design constraint.** `src/game/visual/category-style.ts` — 17-category style table (hue, marker, zone growth, intent). Tests pin uniqueness of markers and validity of hues.
- **Spell families pattern.** Documented in the roadmap as the path to 2000+ spells: ~50 parametric family templates × ~40 variants each. Variants are 8-line declarative defs.
- **Reaction → prediction curve.** Cast time decay (`5s @ L1 → 10ms @ L1000`) is intentional: early-game teaches reaction; high-level forces prediction. Documented as a design property.
- **Counter cost rule.** Counter-spells consume mana proportional to the *incoming* spell (60–80%). Prevents "everything cancels everything"; makes countering a real resource choice.
- **`echo` counter action added** alongside negate / reflect / absorb / weaken.
- **Status catalog cut from ~25 to 12.** Final authoritative list: `poison, mana-burn, bleed` (dot), `silenced, rooted` (cc), `slowed, confused` (debuff), `overclock, warded, phased` (buff), `doom, marked` (hex).
- **Tick rate 100ms → 33ms (30 TPS).** Cast/interrupt windows benefit from sub-100ms granularity. CPU cost trivial at 16-20 player cap.
- **`Ticker.everyMs` API.** Callers declare cadence in milliseconds; framework converts. Status defs use `tickEveryMs` analogously. New code doesn't need to know `TICK_MS`.
- **Replay viewer promoted from Phase 5 → Phase 3.** YouTube spectacle marketing depends on it. Driven by `CombatLog` + future `PositionLog`.

### Infrastructure

- 9 Prisma migrations: `init`, `combatlog`, `seed_admin`, `admin_lowercase`, `castresult_counter_values`, `item_provenance`, `xpreason_rainbow`, `position_log`, `loot_drop`
- Docker compose stack runs cleanly: codefossa/armagetronad + Postgres 16, env propagation hardened, host-mounted log volume at `./logs/`
- 42 live spell defs across 13 categories, 6 family templates (`projectile` / `dot-applier` / `buff-self` / `heal-self` / `cc-applier` / `static-zone`); counter-spells in two flavours (`ward` negate, `reflect-shield` reflect)
- **Engine surface verified by CP17 probe**: TELEPORT / RESPAWN_PLAYER / `SPAWN_ZONE teleport|win|fortress|ball` / CENTER_MESSAGE / PLAYER_MESSAGE all confirmed working. Per-player CYCLE_* (SPEED / RUBBER / BRAKE / DELAY / ACCEL) confirmed **broken** — every affected feature retargeted in CP18 onto TELEPORT pulses + trailing death zones; zero callers of the broken kinds remain (CP18.1 will delete the kinds themselves)
- Bots fully routed: parsed at `PLAYER_AI_ENTERED`, tracked in a `bots` slice, on the grid at round-start, valid spell targets for random-other / AoE, and initiators via the autocaster (curated 9-spell allowlist, cast/counter pipeline visible to humans)
- Retention sweep keeps PositionLog/CombatLog/LootDrop growth bounded (30-day default windows, hourly batched DELETE)
- Replay read API (`src/replay-api/`) — sibling Node process; `/replay?from=&to=&player=&limit=` returns joined PositionLog + CombatLog; `/loot-analytics` returns the three materialised-view datasets; wire format pinned ahead of frontend
- 10 Prisma migrations: `init`, `combatlog`, `seed_admin`, `admin_lowercase`, `castresult_counter_values`, `item_provenance`, `xpreason_rainbow`, `position_log`, `loot_drop`, `loot_analytics`
- 294 unit tests across 27 files: ladderlog parser, command emitter, queue priorities, tick loop, scaling matrix (all four reference points), level math, crafting, status apply/expire, spell registry + validation + catalog invariants, visual language consistency, cast/counter pipeline + active-casts, status v2 catalog + stacking + immunity + counter primitives, HMAC transfer signing + useItem flow, loot drop-table + anchor proximity/respawn + LootDrop telemetry, position-log sampling + flush, bot session lifecycle, spell-family builders + parametric variant invariants (6 families), retention sweep batched DELETE / iteration cap / per-table cutoff, bot autocast pipeline (no DB lookup) + ticker selection / cooldown gating, replay-api parse + handler + live HTTP integration, loot-analytics bigint coercion + view-name dispatch + refresh fault-tolerance, probe-runner catalog + queue emission + env-gated boot, **CP18a zone registry (enter/tick/exit lifecycle, TTL expiry, visual: "none" suppression)**, **CP18b turbo TELEPORT-pulse + baseline non-compounding**, **CP18c status movement rewrites (overclock / slowed / rooted heading-driven pulses + cantCast gate retention)**, **CP18d poison / bleed trailing death zones**
- Stdout discipline guard (`scripts/check-stdout.mjs`) — fails build if any source file outside `queue.ts` / `log.ts` writes to stdout
- Git: commit `9a6bd7a` was the CP2 baseline; CP3 adds the cast/counter pipeline on top

---

## Pending — Phase 2 detail

### Upcoming CPs

CP18 closed the broken-physics gap. Per-player CYCLE_* is gone from
all call sites; turbo + four statuses + two dots are all running on
the live `TELEPORT` / `SPAWN_ZONE death` primitives. The next thread
is a tiny cleanup CP, then the unlocked primitives from CP17 open up
new families and the `meta` / `resurrection` / `terrain` categories.

- **CP18.1 — CYCLE_*_PLAYER cleanup.** Delete the four dead command
  kinds from `src/armagetron/types.ts`, prune their serializer cases
  in `src/armagetron/commands.ts`, remove `modifyBrakePlayer` from
  the effects barrel, strip the stale CP17 "kept for the rewrite
  path" comments. Pure-removal diff; no behaviour change. Bundle a
  one-line update to the `CYCLE_BRAKE_PLAYER` serializer test (now
  testing a kind that no longer exists — delete it).
- **CP19 — `mobility-blink` family.** TELEPORT works (probe-confirmed).
  Family takes a target offset / direction; effect emits TELEPORT.
- **CP20 — `resurrection` category.** RESPAWN_PLAYER works. New family
  + 2–3 variants (revive-self after delay, revive-target, mass-revive
  AoE).
- **CP21 — `terrain` family.** SPAWN_ZONE fortress / win unlock
  defensive geometry primitives.
- **`meta` category seed** — CENTER_MESSAGE works; family templates
  for boss-style telegraphs / dramatic announces.
- **True whispers via PLAYER_MESSAGE** — works with quoted message +
  online recipient. Wire `sayTo` to prefer PLAYER_MESSAGE when the
  target is in `active`, fall back to bracketed broadcast otherwise.
- **Push past 50 spells** — content sprint across the newly unlocked
  categories; mechanically easy now.
- **Frontend scrubber** — independent of engine work; thin React/Svelte
  page over the replay-api + loot-analytics wires.

---

## Pending — Beyond Phase 2

### Phase 3 — Content + replay viewer

- 10 spell families seeded (`projectile`, `aoe-burst`, `dot-applier`, `cc-applier`, `buff-applier`, `counter`, `mobility-dash`, `mobility-blink`, `heal-self`, `summon-decoy`)
- ~50 spell variants distributed across the 17 categories
- 30 items across 5 kinds (consumable, wand, ring, weapon, trinket)
- `PositionLog` Prisma model — sampled positions per tick
- Read-only web viewer (sibling Node app) for scrubbing past matches via `CombatLog` + `PositionLog`

### Phase 4 — Persistent / social

- Cycle-type roles (Scout / Sentinel / Striker / Tank) via `.ct` files
- Persistent guilds (replace in-memory parties)
- Leaderboard API + read-only web admin
- AI boss / PvE encounters with telegraphed AoEs
- Authentication strategy: own authority vs. piggyback on `forums3.armagetronad.net`

### Phase 5 — Competitive ecosystem

- Tournaments, seasonal resets
- Balance dashboards from `CombatLog` distributions
- Anti-cheat hardening
- Spectator-mode polish (live HUDs)

### Phase 6 — Marketplace (separate workstream)

Real-money trading for items. Compliance gates *first*:
- Payments (Stripe/Razorpay), PCI scope, refunds, chargebacks
- Legal review — real-money trading is gambling in some jurisdictions
- Tax reporting, custodial obligations, KYC, age gates
- Anti-cheat — item provenance already baked into Phase 2 CP5

Treated as its own product, not an Armagetron mod feature.

---

## Open questions / known risks

- **CP18 in-engine smoke test still pending.** Unit suite is green against synthetic positions + queue, but no `docker compose up` session has confirmed the CP18 rewrites *feel* right in-engine. Specific things to watch: TELEPORT pulse cadence vs the engine's natural GRIDPOS interleaving (jitter); whether poison/bleed's trail-offset is large enough to keep the caster from clipping their own zone; whether overclock at 6 units/200ms feels like a buff or a teleport-induced glitch. Worth one playtest before CP18.1 cleanup.
- **CP18.1 cleanup deferred.** Documented in "Upcoming CPs" above. Tracked as the immediate next thread.
- **Per-player private whispers.** CP17 verified `PLAYER_MESSAGE <name> "<msg>"` works when the recipient is online and the message is quoted. `sayTo` still uses the bracketed-broadcast workaround; switching to PLAYER_MESSAGE for online recipients (with a fall back) is a small follow-up.
- **Visual noise at 2000 spells.** This is the biggest non-technical risk. Every new spell must pull from `CATEGORY_STYLE`. Code review must enforce this. If the visual language slips, players can't read combat and the spectacle pitch collapses.
- **Marketplace compliance.** Real-money trading needs legal review before shipping. Phase 4+ workstream — flagged but not scheduled.

---

## Resume cheat sheet

When picking the project back up:

```bash
cd /Users/aaditya/Desktop/Work/neonquest/hq

# State check
git log --oneline                 # last commit
npm test                          # expect 294 passing
docker compose ps                 # is anything still running?

# Read in order of priority
cat PROGRESS.md                   # this file — what & next
cat STATUS.md                     # how the code/runtime is structured
cat neonquest_roadmap.md          # why the design is shaped this way

# Resume by deciding CP18.1 (cleanup) or CP19+
# (see "Pending — Phase 2 detail" for the candidate set)
```

After CP18.1 lands, update this file's "Done" section, move it above the line, and pick the next pending CP.

---

## Reference docs

- [`STATUS.md`](./STATUS.md) — code state, architecture, how-to-run
- [`neonquest_roadmap.md`](./neonquest_roadmap.md) — vision, philosophy, scaling matrix, phased plan
- [`docs/engine-surface.md`](./docs/engine-surface.md) — empirical engine capabilities (incoming events + outgoing commands)
- [`prisma/schema.prisma`](./prisma/schema.prisma) — DB schema
- Plan file (for Claude Code sessions): `/Users/aaditya/.claude/plans/fancy-soaring-fiddle.md`
- Prior implementation (reference, retired): `/Users/aaditya/Desktop/Work/nq-shadow/`
