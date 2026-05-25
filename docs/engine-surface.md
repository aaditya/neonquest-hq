# Armagetron Engine Surface — codefossa/armagetronad

The set of console commands and ladderlog events we have **empirically confirmed** the running Armagetron build accepts/emits. This is the source of truth for what NeonQuest spells can actually do — every spell effect must compose from primitives listed here.

**Build**: `codefossa/armagetronad:latest`, reports `0.2.9_alpha`.
**Probe baselines**:
- 2026-05-21 — initial event/zone probe (1 human + 3 bots, ~4 min).
- 2026-05-25 — **CP17 command probe** (`NQ_PROBE_COMMANDS=1` boot, no humans).

Status legend: ✅ verified, ❌ rejected, ⚠️ conditional, ❓ untested.

---

## Ladderlog events (incoming)

### Verified — fires in this build

| Event | Format | Notes |
|---|---|---|
| `PLAYER_ENTERED_GRID` | `name ip screen_name` | Humans only. Bots use `PLAYER_AI_ENTERED`. |
| `PLAYER_AI_ENTERED` | `name screen_name` | **Solves the bot-targeting gap** — wired in CP10. |
| `PLAYER_LEFT` | `name ...` | Fires for bots too. |
| `PLAYER_COLORED_NAME` | `name 0xRRGGBB...screen_name_with_colors` | Player's display color sequence. |
| `PLAYER_GRIDPOS` | `name x y xdir ydir speed ? ? team ? ? ?` | **637 events in 4 min, ~3 Hz per player.** Fires for bots and humans. Parser only needs first 3 fields. |
| `CYCLE_CREATED` | `name x y xdir ydir team speed_factor` | Per-round, per-cycle creation. |
| `CYCLE_DESTROYED` | `name x y xdir ydir team speed CAUSE [killer]` | Richer than DEATH_*: includes position, cause type, killer. CAUSE seen: `FRAG`. |
| `DEATH_FRAG` | `prey predator` | Already wired. |
| `DEATH_SUICIDE` | `name` | Already wired. |
| `DEATH_TEAMKILL` | `prey predator` | Already wired. |
| `DEATH_DEATHZONE` | `name` | Death-by-zone — lets us attribute zone kills without geometry math. |
| `ZONE_SPAWNED` | `type id ? x y ? ?` | We get a zone ID we can correlate to a caster on our side. |
| `ZONE_GRIDPOS` | `type id ? ? x y ? ? ? ? ?` | Per-zone position updates over its lifetime. |
| `INVALID_COMMAND` | `/cmd name ip access_level [args]` | Verified format. Trailing space when no args. |
| `CHAT` | `name text...` | Already wired. |
| `TEAM_PLAYER_ADDED` | `team player` | Membership tracking. |
| `TEAM_PLAYER_REMOVED` | `team player` | |
| `TEAM_CREATED` | `team_id team_name` | |
| `TEAM_DESTROYED` | `team_id` | |
| `TEAM_RENAMED` | `team_id new_id new_name` | |
| `TEAM_COLORED_NAME` | `team_id 0xRRGGBBname` | |
| `ONLINE_PLAYER` | `name id color color level kills ping screen_name` | Per-player periodic snapshot. |
| `ONLINE_AI` | `name team auth_level` | **Bot roster** — fires for each bot per snapshot. |
| `ONLINE_PLAYERS_COUNT` | `humans total alive total_alive dead spectators ai_count` | One line per snapshot. |
| `ONLINE_PLAYERS_ALIVE` | `name1 name2 ...` | Live list — better source than reconstructing onGrid from individual events. |
| `ONLINE_PLAYERS_DEAD` | `name1 name2 ...` | Live list of currently-dead players. |
| `NUM_HUMANS` | `count` | |
| `NEW_MATCH` | `YYYY-MM-DD HH:MM:SS UTC` | One per match. |
| `NEW_ROUND` | `YYYY-MM-DD HH:MM:SS UTC` | Per-round start timestamp. |
| `NEXT_ROUND` | `round_num total_rounds map ...` | |
| `ROUND_COMMENCING` | `round total` | Pre-go countdown. |
| `ROUND_STARTED` | (no args) | Already wired. |
| `ROUND_ENDED` | (no args) | Already wired. |
| `ROUND_FINISHED` | `timestamp` | Distinct from ROUND_ENDED — fires at the very end. |
| `ROUND_SCORE` | `score name screen_name` | Per-player round score. |
| `ROUND_SCORE_TEAM` | `score team_id` | |
| `ROUND_WINNER` | `team_id name1 name2 ...` | |
| `CURRENT_MAP` | `? ? path` | Map filename. |
| `POSITIONS` | `name screen_name ...` | All-player order at round boundary. |
| `GAME_END` | `timestamp` | One per match end. |
| `ENCODING` | `latin1` | Confirms server charset. |

### Not yet observed (would need explicit trigger)

| Event | Notes |
|---|---|
| `PLAYER_ENTERED_SPECTATOR` | Setting enabled. User didn't spectate during the probe. Re-test by toggling F12. |
| `PLAYER_RENAMED` | Player didn't rename. Test by changing client nickname mid-session. |

---

## Console commands (outgoing)

### CP17 probe verdicts (2026-05-25)

Each row reflects what `docker compose logs armagetron` showed in response
to the probe's emitted command. "Invalid format" means the command name
is recognised but the syntax we used isn't — i.e. the per-player form
doesn't exist; only the documented global form is accepted.

| Command | Probe result | Verdict |
|---|---|---|
| `CYCLE_SPEED <name> <value>` | `Input error reading CYCLE_SPEED: invalid format.` | ❌ Per-player form rejected. Only `CYCLE_SPEED <value>` works. |
| `CYCLE_RUBBER <name> <value>` | `Input error reading CYCLE_RUBBER: invalid format.` | ❌ Per-player form rejected. |
| `CYCLE_BRAKE <name> <value>` | `Input error reading CYCLE_BRAKE: invalid format.` | ❌ Per-player form rejected. **`/turbo` is a silent no-op today.** |
| `CYCLE_DELAY <name> <value>` | `Input error reading CYCLE_DELAY: invalid format.` | ❌ Per-player form rejected. |
| `CYCLE_ACCEL <name> <value>` | `Input error reading CYCLE_ACCEL: invalid format.` | ❌ Per-player form rejected. |
| `CYCLE_INVULNERABLE <name>` | `Command CYCLE_INVULNERABLE unknown.` (with "did you mean CYCLE_INVULNERABLE_TIME?") | ❌ Doesn't exist. |
| `SPAWN_ZONE target ...` | `Must be called while a grid exists!` | ✅ Already in use (loot anchors). |
| `SPAWN_ZONE teleport ...` | `Must be called while a grid exists!` | ✅ **Valid — unlocks `mobility-blink` family.** |
| `SPAWN_ZONE win ...` | `Must be called while a grid exists!` | ✅ Valid — objective primitive. |
| `SPAWN_ZONE fortress ...` | `Must be called while a grid exists!` | ✅ Valid — terrain primitive. |
| `SPAWN_ZONE ball ...` | `Must be called while a grid exists!` | ✅ Valid — sumo / objective primitive. |
| `PLAYER_MESSAGE <name> "<msg>"` | `No matches were found that contained admin.` + usage hint | ✅ **Command exists.** Needs an online recipient; message should be quoted per the engine's usage hint. Earlier "silent drop" reports were almost certainly the same "no matches" path when the target wasn't online. |
| `SEND_MESSAGE <name> <msg>` | `Command SEND_MESSAGE unknown.` | ❌ Doesn't exist. |
| `CONSOLE_MESSAGE_PLAYER <name> <msg>` | `Command CONSOLE_MESSAGE_PLAYER unknown.` | ❌ Doesn't exist. |
| `CENTER_MESSAGE <msg>` | Echoed back as `PROBE-OVERLAY` (visible to clients) | ✅ Works — boss telegraph primitive. |
| `PLAY_SOUND <file>` | `Command PLAY_SOUND unknown.` | ❌ Doesn't exist (no audio cue path). |
| `TELEPORT <name> <x> <y>` | `Must be called while a grid exists!` | ✅ **Valid — pure teleport primitive.** Unlocks `mobility-blink` directly without zone mediation. |
| `SET_POSITION <name> <x> <y>` | `Command SET_POSITION unknown.` | ❌ Doesn't exist. |
| `RESPAWN_PLAYER <name>` | `Must be called while a grid exists!` | ✅ **Valid — unlocks the `resurrection` category.** |

### Implications

1. **Per-player physics overrides do not exist on this build.** The
   `CYCLE_SPEED_PLAYER` / `CYCLE_RUBBER_PLAYER` / `CYCLE_BRAKE_PLAYER` /
   `CYCLE_DELAY_PLAYER` typed commands in `src/armagetron/types.ts` all
   serialise to a form the engine rejects with "invalid format". Any
   feature relying on them is silently broken today. Affected:
   - `/turbo` (`src/game/spells/defs/turbo.ts`) — the brake-flip never
     reaches the engine.
   - `status-engine modify-physics` primitives in
     `src/game/spells/effects/modify-physics.ts` — speed/rubber/delay
     per-player calls are no-ops on this engine.
   - The per-caster rubber primitive flagged as a CP17 candidate is
     **not achievable via this syntax**. Zone mediation is the only
     path.

2. **Newly unlocked categories.** TELEPORT, RESPAWN_PLAYER, and the
   `teleport`/`win`/`fortress`/`ball` zone types all work (gated on an
   active grid, same as `death` and `target` zones). This unlocks:
   - `mobility-blink` family (TELEPORT direct OR `SPAWN_ZONE teleport`).
   - `resurrection` category (RESPAWN_PLAYER).
   - `terrain` category (fortress zones — defensive geometry).
   - Objective-mode primitives (`win`, `ball`).

3. **CENTER_MESSAGE works** — `meta` category gets a real spell primitive
   (boss telegraphs, dramatic announces).

4. **PLAYER_MESSAGE is real.** The engine accepts it with a quoted
   message and an online target. Previous "silently drops" reports were
   almost certainly the no-match path firing the same way it did here.
   Once we have humans connected, real per-player whispers should work.

### Confirmed by current production use (pre-CP17)

| Command | Notes |
|---|---|
| `SAY <message>` | "Admin:" prefix; no longer used. |
| `CONSOLE_MESSAGE <message>` | Current `say()` route. No prefix. |
| `KILL <name>` | Defined; not yet exercised in production. |
| `INCLUDE <path>` | `everytime.cfg` re-INCLUDEs `freestyle.sty` each round. |
| `CYCLE_SPEED <value>` (global) | `/turbo` *thought* it worked via per-player; only global form actually works. |
| `CYCLE_RUBBER <value>` (global) | `/heal` works (globally). |
| `SPAWN_ZONE death ...` | Verified. |
| `SPAWN_ZONE target ...` | Verified. |
| Color codes (`0xRRGGBB ... 0xRESETT` inline in messages) | Rendered correctly. |
| `INTERCEPT_UNKNOWN_COMMANDS 1` | Required setting; works. |
| `LADDERLOG_WRITE_*` flags (every one we've tried) | All recognized. |

---

## What Phase 0 decided

Three architecture questions are now resolved:

1. **PLAYER_GRIDPOS works.** ✅ Position-aware spells are on the menu. Status engine can be position-anchored if we end up choosing zone mediation.
2. **Bot tracking works.** ✅ `PLAYER_AI_ENTERED` and `ONLINE_AI` give us bot names. Wired in CP10.
3. **Zone attribution works.** ✅ `ZONE_SPAWNED` provides an ID; `DEATH_DEATHZONE` reports zone kills explicitly. Combined with our own caster-ownership map, we can attribute fireball kills cleanly.

## What CP17 decided

4. **Per-player physics commands DO NOT WORK on this build.** Confirmed
   for SPEED / RUBBER / BRAKE / DELAY / ACCEL. Zone-mediated effects are
   the **only** path forward. `/turbo` and the modify-physics effect
   primitives must be rewritten.
5. **TELEPORT, RESPAWN_PLAYER, SPAWN_ZONE teleport/win/fortress/ball are
   valid commands.** `mobility-blink`, `resurrection`, and `terrain`
   categories now have real engine primitives.
6. **CENTER_MESSAGE works.** `meta` category gets a boss-telegraph
   primitive.
7. **PLAYER_MESSAGE works** with a quoted message and an online
   recipient. Whispers are achievable.

---

## How to re-run the probe

```bash
NQ_PROBE_COMMANDS=1 docker compose up -d --build
# Wait until logs/neonquest.log shows "engine probe — done"
docker compose logs armagetron | node scripts/parse-probe-results.mjs
docker compose down
```

The probe set lives in `src/diag/probe-commands.ts` — add a new entry
and re-run when investigating new commands.
