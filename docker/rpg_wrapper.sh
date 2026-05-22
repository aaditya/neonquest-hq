#!/bin/bash
# SPAWN_SCRIPT target. Armagetron pipes ladderlog into our stdin and treats
# every line we print on stdout as a console command. stderr is free for our
# own logs.
#
# Source runtime env (DATABASE_URL etc.) written by entrypoint.sh. The
# codefossa start.sh switches user to tronuser and strips the env, so we
# can't rely on inheritance from the compose-set env vars.
if [ -f /app/server/server/scripts/.nq_env ]; then
    . /app/server/server/scripts/.nq_env
fi
cd /app/nq
exec node dist/index.js
