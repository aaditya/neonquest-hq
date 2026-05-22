# NeonQuest — Roadmap, Architecture & Design Strategy

> Spells as spectacle. Movement as resolution. **Insanely radical.**

---

## Vision

NeonQuest is a deep RPG layer on top of Armagetron Advanced light-cycle play, designed around three principles:

1. **Spells are the YouTube highlight.** 2000+ spells, 1000 levels, exponential power curves. The catalog is the marketing pitch.
2. **Movement is the unscaled constant.** Cycle physics — turn rate, wall length, base speed — are NOT scaled by level. When two L1000 gods exhaust their mana, the resolution is light-cycle skill.
3. **Mutual escalation produces mutual cancellation.** Every spell category has a counter category. A L500 fireball is countered by a L500 shield. The bigger the spell, the bigger the counter, the more spectacular the combat, and the more often it collapses into a Salman-Khan-fist-fight at full mana depletion.

What NeonQuest is **not**:
- "WoW inside Tron" — we don't grind for stat-checks.
- "Bare movement" — that's what every existing Armagetron server is. Other servers serve that game well.
- A gambling product — the marketplace is a separate workstream with its own compliance gates.

---

## Design philosophy

### Movement philosophy, not movement-first

Higher level absolutely dominates lower level. That's a feature, not a bug. A L1000 "god" buries a L100 mortal — they cast in 10 milliseconds, their spells cost a sixth of base mana, durations last 3× longer, and their mana pool is two orders of magnitude larger.

But at parity (two L1000s fighting), the design ensures:

- Both cast instantly → spells are simultaneous
- Both counter at category parity → escalation cancels
- Both burn mana at the same rate → resources tie
- Mana runs out → the cycle physics layer takes over → skill decides

The combat arc within a single round of two L1000 gods looks like a Bollywood climax: maximum spectacle, mutual erasure, then a fist fight on light cycles.

### Data-driven, not class-driven

All content (spells, statuses, items) is **declarative data**. No inheritance hierarchies, no class trees. Examples of why:

- 2000 spells × 15 lines/each is feasible. 2000 spells × 40 lines of class boilerplate is not.
- Path of Exile, Hearthstone, MTG, Slay the Spire — all data-driven. Inheritance trees ossify; composition stays mutable.
- A web admin to add spells without redeploying is realistic with JSON-shaped defs. Not realistic with `class Fireball extends ElementalSpell extends Spell`.

The codebase uses **composable effect factories** — each effect is a closure returning an `EffectFn`. Spells reference effects by composing them into ordered arrays. Statuses, items, and counters reuse the same primitives.

### Server-authoritative

Game state lives in Postgres (durable) + memory (runtime). The Armagetron client is untouched. All RPG mechanics are realized through native engine commands. We don't fight the engine — we conduct it.

### Stdout discipline

Stdout is reserved for Armagetron's console protocol. Logging goes to stderr exclusively. The CI lint enforces this. (See `STATUS.md` for the architectural details.)

---

## The scaling matrix

These formulas are the load-bearing math. Every spell, status, item, and balance decision references them.

```ts
// src/game/scaling — single source of truth
castTime(L)        = 5000 × e^(-0.00621·L)   // ms
interruptWindow(L) = 2000 × e^(-0.00510·L)   // ms
durationMult(L)    = (1 + L/100)^0.5         // multiplier on baseDuration
manaCostMult(L)    = 1 / (1 + L/200)         // multiplier on baseManaCost
manaMax(L)         = 1000 + L²               // absolute mana ceiling
xpForLevel(L)      = 4 × L²                  // XP threshold for level L
levelForXp(xp)     = floor(sqrt(xp / 4))     // inverse
```

### Reference values

| Metric | L1 | L100 | L500 | L1000 |
|---|---|---|---|---|
| Cast time (ms) | 4969 | 2685 | 224 | **10** |
| Interrupt window (ms) | 1990 | 1200 | 156 | 12 |
| Spell duration mult | 1.00× | 1.41× | 2.45× | 3.32× |
| Mana cost mult | 0.995× | 0.667× | 0.286× | 0.166× |
| Mana max | 1001 | 11K | 251K | **1M** |
| XP threshold | 4 | 40K | 1M | **4M** |

### Pacing target

L1000 in ~600 hours of active play. At ~110 XP/min average (active combat with kill + round + status streams), that's:
- 110 × 60 = 6600 XP/hour
- 4M XP / 6600 = 606 hours to L1000

This is tunable. We measure real player rates from `CombatLog` once content lands and adjust the `4 × L²` constant accordingly.

---

## Cast / counter pipeline

The single most important system. Two-phase cast with explicit interrupt windows:

```
Frame 0:  /spell invoked
          ├─ Status gates checked (silenced? confused? weakened?)
          ├─ Mana + cooldown validated (post-status multipliers)
          ├─ Cast window opens — castTime(level) ms
          │   ↳ Engine-side: caster's intent broadcast via CONSOLE_MESSAGE
          │     ("admin is casting Nuke...")
          │
Frame X:  Interrupt window closes after interruptWindow(level) ms
          ├─ Other players' counter-spells matched against the casting
          │   spell's category → cast may be cancelled, reflected, modified
          │
Frame Y:  Cast window closes
          ├─ Target re-resolved (confused status re-rolls here)
          ├─ Effects run in def order
          ├─ CombatLog row written with caster/target/result/latency
```

The cast window is a **deliberate dodge opportunity**. A L1 caster announces their intent for 5 seconds — plenty of time for opponents to dodge or counter. A L1000 caster's window is 10ms — effectively instant — but counters at the same level also resolve in 10ms.

### Counter-spell mechanics

A counter-spell def declares which categories it intercepts:

```ts
{
  id: "ward-of-still-air",
  category: "defense",
  manaCost: 40,
  cooldownSec: 3,
  targeting: "self",
  counters: {
    categories: ["attack-projectile", "attack-aoe"],
    window: { duration: 500 },   // ms after cast to be valid
    action: "negate",            // negate | reflect | absorb | weaken
  },
  effects: [applyStatus("warded", 2_000)],
}
```

Action types:
- `negate` — cast is cancelled, no effects fire
- `reflect` — effects redirected to original caster
- `absorb` — effects consumed by the counter's caster (e.g., heal from incoming damage)
- `weaken` — effects fire but at reduced intensity

---

## Spell categories (17, authoritative)

```
attack-projectile  attack-aoe       attack-targeted   attack-zone
debuff             control          mobility          defense
healing            buff             summon            counter
utility            terrain          meta              resurrection
phasing
```

At 2000 spells, that's ~115 per category — substantial design space without inflation. Categories are the unit of counter-spell targeting and balance review.

---

## Status system v2

Statuses are the *persistent state* that spells and items apply. They run on the unified tick loop, stack by default, and can gate other abilities.

### Status categories (5)

| Category | Semantics | Examples |
|---|---|---|
| `dot` | Drain rubber/mana per tick | poison, mana-burn, bleed, ignite, decay |
| `cc` | Hard control — blocks an ability | silenced, rooted, stunned, disarmed, sealed |
| `debuff` | Soft impairment | slowed, blinded, weakened, confused, exposed |
| `buff` | Self-improvement | overclock, regen, haste, warded, phased, swift, ironskin |
| `hex` | Special / one-shot trigger | doom, marked, cursed |

### StatusDef shape

```ts
interface StatusDef {
  id: StatusId;
  category: StatusCategory;
  name: string;
  defaultDurationMs: number;
  dispellable: boolean;                 // false for doom etc.
  stacking: "stack" | "refresh" | "ignore";   // default: "stack"
  gates?: {
    cantCast?: boolean;
    cantUseItems?: boolean;
    randomTargeting?: boolean;
    castTimeMult?: number;
    manaCostMult?: number;
  };
  onApply?: (player, ctx) => void;
  onTick?: (player, status) => void;
  onExpire?: (player) => void;
  tickEveryN?: number;
}
```

### Counter primitives (effects)

```ts
cleanse(category?)            // remove all dispellable (optionally of category)
dispel()                      // remove one random debuff
purify(category)              // remove all of a specific category
removeStatus(id)              // targeted (antidote → poison)
applyImmunity(category, ms)   // block new statuses of category
```

### `/status` command

Lists currently active statuses on the requesting player with remaining duration. Apply messages still appear inline (CONSOLE_MESSAGE) so the player sees real-time changes.

---

## Item system

Items are spells, structurally. Same `effects: EffectFn[]` list, same targeting, same primitives. The only differences:
- Items have *charges* (limited uses), not cooldowns.
- Items have *ownership* (transferable; tracked via provenance).
- Items have *rarity* and *quality* (affects effect intensity).

### Item kinds

```
consumable   — potions, scrolls (single-use)
wand         — multi-charge, focused effects
ring         — passive (applies a status while equipped)
weapon       — modifies basic attacks / unlocks signature spells
trinket      — meta-effects (cooldown reduction, mana regen boost)
```

### Provenance — baked in from day one

Every item carries a **cryptographic ownership chain**: signed transfer log on each ownership change. This makes future marketplace work (Phase 4+) safe from dupes and falsified ownership without retrofitting.

```prisma
model Item {
  id           String     @id @default(cuid())
  defId        String     // references ItemDef registry
  ownerAuth    String?    // null = on the floor / unclaimed
  charges      Int?       // null for non-charge items
  quality      Int        @default(1)  // 1-5 rarity
  createdAt    DateTime   @default(now())
  transfers    ItemTransfer[]
}

model ItemTransfer {
  id           BigInt     @id @default(autoincrement())
  itemId       String
  fromAuth     String?
  toAuth       String?
  reason       String     // "DROP", "PICKUP", "TRADE", "CRAFT", "DESTROY"
  at           DateTime   @default(now())
  signature    String     // HMAC of (itemId, fromAuth, toAuth, reason, at)
  item         Item       @relation(fields: [itemId], references: [id], onDelete: Cascade)

  @@index([itemId])
  @@index([fromAuth])
  @@index([toAuth])
}
```

The signature is server-side; the secret lives in env. Any leak invalidates the chain and we can re-sign.

---

## Position-based loot

Items drop based on **map position**, not on actions. This makes loot a movement-skill subgame: positioning into anchor zones during combat is a deliberate choice with risk.

### Mechanic

- Each map has *loot anchors* — fixed or rotating coordinates per round.
- Each anchor has a **tier** (common, uncommon, rare, legendary).
- On every `PLAYER_GRIDPOS` event, proximity-check active anchors.
- First player within `pickup_radius` (e.g., 8 units) consumes the anchor:
  - `quality = f(player.level, anchor.tier, random)`
  - Item materialized in player's inventory.
  - Anchor either disappears (single-pickup) or respawns after `respawn_ms`.

### Drop quality table (illustrative)

| Player level | Common anchor | Rare anchor | Legendary anchor |
|---|---|---|---|
| L1-L99 | Q1 potion | Q1 wand | Q2 ring |
| L100-L499 | Q2 potion | Q2 wand | Q3 ring |
| L500-L999 | Q3 potion | Q3 wand | Q4 ring |
| L1000+ | Q4 potion | Q4 wand | Q5 ring (named) |

Plus a random roll on every pickup so the system isn't deterministic.

---

## Marketplace (Phase 4+, separate workstream)

Real-money trading of items for credits. Sibling Node app reading the same Postgres. Treated as a **separate product** with its own compliance gates because:

| Concern | What it forces |
|---|---|
| Payments | Stripe/Razorpay integration; PCI scope; refunds; chargebacks |
| Legal | Real-money trading is gambling in some jurisdictions (EU loot-box rulings). Legal review *before* shipping. |
| Tax | Sellers earn → we report. Custodial obligations. |
| Anti-cheat | Item provenance (already built into the Item table). Duping = economy death within 24h. |
| Age | Real-money gaming + younger players = compliance issue. Age gates. |
| Custody | If users buy credits and we go down, that's money owed. Custodial fund or escrow. |

**Do not start marketplace work until the game is fun without it.** The Item table's provenance fields are pre-built so the marketplace adds on cleanly when its time comes.

---

## Roadmap (phased)

### Phase 0 — ✅ Done
Engine surface audit. `PLAYER_GRIDPOS` verified working. `PLAYER_AI_ENTERED` solves bot tracking. `ZONE_SPAWNED`/`DEATH_DEATHZONE` solve zone attribution. See `docs/engine-surface.md`.

### Phase 1 — ✅ Done (mostly)
Foundation infrastructure: unified tick loop, command queue (with priorities), component spell system, status engine v1 (3 statuses), rebalance unwind (level gates dropped, brown potion → overclock), CombatLog table + writes. 47 tests passing. **Parser fix for argument-bearing INVALID_COMMAND** verified.

### Phase 2 — Current
The pivot. Six checkpoints:

| CP | Goal |
|---|---|
| 2.1 | Roadmap + STATUS rewrite (this doc + STATUS.md) |
| 2.2 | Scaling infrastructure (`src/game/scaling/`, pure functions) |
| 2.3 | Cast/counter pipeline rewrite (two-phase machine with windows) |
| 2.4 | Status engine v2 (categories, gates, stacking, ~25 catalog, counter primitives, `/status` command) |
| 2.5 | Item system + provenance (Prisma `Item` + `ItemTransfer`, signed transfers) |
| 2.6 | Position-based loot (anchors + proximity drops) |

### Phase 3 — Content sprint
50 spells × 17 categories, 25 statuses × 5 categories, 30 items × 5 kinds. Stress-test the system. Iterate on balance via CombatLog telemetry.

### Phase 4 — Persistent / social systems
- Cycle-type roles (Scout/Sentinel/Striker/Tank as movement-only differentiation)
- Persistent guilds (replace in-memory parties)
- Leaderboard API + read-only web admin
- Authentication strategy decision (own authority vs. piggyback)

### Phase 5 — Competitive ecosystem
- Tournaments, seasonal resets
- Replay viewer (driven by `CombatLog` + position history)
- Balance dashboards
- Anti-cheat hardening

### Phase 6 — Marketplace (separate workstream)
Real-money trading. Compliance gates first. Item provenance already in place from Phase 2.5.

---

## Continuous concerns

- **Balance via telemetry.** Every cast writes `CombatLog`. Distributions are reviewed monthly. Spells dominating their category get nerfed; spells nobody picks get buffed.
- **Latency budget.** Cast-start → resolution timing measured per cast. Hard target: spell resolution within 1.5× of `castTime(L)`. Anything slower gets investigated.
- **Threat model per feature.** Every new system asks: How could this be abused for XP farming? For griefing? For multiboxing? For marketplace exploits?
- **Schema retention.** `CombatLog`, `XpLedger`, `ItemTransfer` get retention windows (e.g. 90 days hot, archive thereafter) once volume justifies.

---

## Long-term

NeonQuest becomes:

> **The first programmable combat sandbox on Tron physics with persistent character progression, a 2000+ spell catalog, item ownership chains, and a marketplace economy.**

Differentiated from every existing Armagetron server by depth (2000 spells, 1000 levels) and the mutual-cancellation combat philosophy that makes the climax of every god-tier fight a movement showdown. Differentiated from every existing RPG/MOBA by the fact that the combat layer rides on a real, physics-driven light-cycle engine that 25 years of players already know and love.
