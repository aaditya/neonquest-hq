# Armagetron Engine Surface — codefossa/armagetronad

The set of console commands and ladderlog events we have **empirically confirmed** the running Armagetron build accepts/emits. This is the source of truth for what NeonQuest spells can actually do — every spell effect must compose from primitives listed Y here.

**Build**: `codefossa/armagetronad:latest`, reports `0.2.9_alpha`.
**Probe baseline**: 2026-05-21 session, ~4 minutes, 1 human + 3 bots (`gdb`, `gcc`, `latex`).

Status legend: ✅ verified, ❌ rejected, ❓ untested.

---

## Ladderlog events (incoming)

### Verified — fires in this build

| Event | Format | Notes |
|---|---|---|
| `PLAYER_ENTERED_GRID` | `name ip screen_name` | Humans only. Bots use `PLAYER_AI_ENTERED`. |
| `PLAYER_AI_ENTERED` | `name screen_name` | **Solves the bot-targeting gap** — wire to `onGrid` like ENTERED_GRID. |
| `PLAYER_LEFT` | `name ...` | Fires for bots too. |
| `PLAYER_COLORED_NAME` | `name 0xRRGGBB...screen_name_with_colors` | Player's display color sequence. |
| `PLAYER_GRIDPOS` | `name x y xdir ydir speed ? ? team ? ? ?` | **637 events in 4 min, ~3 Hz per player.** Fires for bots and humans. Parser only needs first 3 fields. |
| `CYCLE_CREATED` | `name x y xdir ydir team speed_factor` | Per-round, per-cycle creation. |
| `CYCLE_DESTROYED` | `name x y xdir ydir team speed CAUSE [killer]` | Richer than DEATH_*: includes position, cause type, killer. CAUSE seen: `FRAG`. |
| `DEATH_FRAG` | `prey predator` | Already wired. |
| `DEATH_SUICIDE` | `name` | Already wired. |
| `DEATH_TEAMKILL` | `prey predator` | Already wired. |
| `DEATH_DEATHZONE` | `name` | **NEW** — death-by-zone is a distinct event. Lets us attribute zone kills without geometry math. |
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

No "Command FOO unknown" messages appeared in `docker compose logs armagetron` during the probe — every command we currently emit is accepted by this build.

### Confirmed by current production use

| Command | Notes |
|---|---|
| `SAY <message>` | "Admin:" prefix; no longer used. |
| `CONSOLE_MESSAGE <message>` | Current `say()` route. No prefix. |
| `KILL <name>` | Defined; not yet exercised in production. |
| `INCLUDE <path>` | `everytime.cfg` re-INCLUDEs `freestyle.sty` each round. |
| `CYCLE_SPEED <value>` (global) | `/turbo` works. |
| `CYCLE_RUBBER <value>` (global) | `/heal` works. |
| `SPAWN_ZONE death x y r growth xdir ydir bounce r g b target penetrate` | 13 positional fields, all accepted. |
| Color codes (`0xRRGGBB ... 0xRESETT` inline in messages) | Rendered correctly. |
| `INTERCEPT_UNKNOWN_COMMANDS 1` | Required setting; works. |
| `LADDERLOG_WRITE_*` flags (every one we've tried) | All recognized. |

### Untested — to probe in Phase 1 as we need them

These are the ones whose answer drives architecture decisions:

| Command | What it would unlock |
|---|---|
| `CYCLE_SPEED <name> <value>` (per-player) | Per-player status engine without zone mediation |
| `CYCLE_RUBBER <name> <value>` (per-player) | Same |
| `CYCLE_INVULNERABLE <name>` | Iframe/godmode buffs |
| `SPAWN_ZONE` with extra positional fields (owner, seek_owner, seek_player, target_filter) | Caster-exempt zones, homing zones |
| `SPAWN_ZONE target/teleport/win/fortress` (non-death zone types) | Buff zones, movement spells |
| `PLAYER_MESSAGE <name> <msg>` | True whispers — empirically dropped silently in earlier session |
| `SEND_MESSAGE` / `CONSOLE_MESSAGE_PLAYER` | Alternative whisper paths |
| `CENTER_MESSAGE <msg>` | Centered overlay |
| `PLAY_SOUND <file>` | Spell audio cues |

We can probe these one-at-a-time as Phase 1 needs them — emit, check `docker compose logs armagetron` for `Command FOO unknown`, and move on.

---

## What Phase 0 decided

Three architecture questions are now resolved:

1. **PLAYER_GRIDPOS works.** ✅ Position-aware spells are on the menu. Status engine can be position-anchored if we end up choosing zone mediation.
2. **Bot tracking works.** ✅ `PLAYER_AI_ENTERED` and `ONLINE_AI` give us bot names. We can add them to `active`/`onGrid` just like humans. `/fireball` random-target can include bots.
3. **Zone attribution works.** ✅ `ZONE_SPAWNED` provides an ID; `DEATH_DEATHZONE` reports zone kills explicitly. Combined with our own caster-ownership map, we can attribute fireball kills cleanly.

The one architecture question deferred to Phase 1 implementation:

- **Per-player physics commands.** Untested. We'll find out by trying — first spell that needs a per-player speed override probes it. If supported, statuses are direct. If not, statuses use position-anchored ephemeral zones (we have all the pieces for this now).
