#!/bin/bash
# NeonQuest HQ entrypoint.
# 1) Wait for Postgres (compose healthcheck already gates us, but belt-and-braces)
# 2) Run Prisma migrate deploy
# 3) Exec into Armagetron's start.sh — the dedicated server then spawns our
#    Node script via SPAWN_SCRIPT (see arma-cfg/script.cfg).
set -e

echo "[nq] NeonQuest HQ booting" >&2

cd /app/nq

# Phase 0 probe: NQ_PROBE=1 toggles LADDERLOG_WRITE_ALL on so we see every
# event the engine emits, then captured by src/index.ts probe stream. The
# image always ships with WRITE_ALL 0; we flip it for this container only.
if [ "${NQ_PROBE:-0}" = "1" ]; then
    echo "[nq] NQ_PROBE=1 — enabling LADDERLOG_WRITE_ALL for this container" >&2
    sed -i 's/^LADDERLOG_WRITE_ALL 0$/LADDERLOG_WRITE_ALL 1/' \
        /app/server/server/settings/settings_custom.cfg
fi

# Migrate the DB schema. Idempotent; safe across restarts.
echo "[nq] Running prisma migrate deploy" >&2
npx prisma migrate deploy

mkdir -p /app/server/server/data

# Persist runtime env vars to a file the SPAWN_SCRIPT-launched wrapper can
# source. Necessary because codefossa's /start.sh switches user
# (root -> tronuser) and strips the environment before Armagetron forks our
# script. Without this, DATABASE_URL is unset inside our Node process.
ENV_FILE=/app/server/server/scripts/.nq_env
{
    echo "export DATABASE_URL=\"${DATABASE_URL}\""
    echo "export LOG_LEVEL=\"${LOG_LEVEL:-info}\""
    echo "export NQ_PROBE_COMMANDS=\"${NQ_PROBE_COMMANDS:-0}\""
} > "$ENV_FILE"
chmod 644 "$ENV_FILE"
echo "[nq] Wrote runtime env to $ENV_FILE" >&2

echo "[nq] Handing off to Armagetron dedicated server" >&2

exec /start.sh
