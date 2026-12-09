#!/usr/bin/env bash
# KTS Control Center — start backend (8799) + frontend (5173) with logs to file.
# Idempotent: skips a server if its port is already listening.
set -u
ROOT="/home/bradley-kars/GitHub/Kars-Tech-Control-Center"
BACKEND="$ROOT/.worktrees/full-pipeline/backend"
LOGS="$ROOT/logs"
mkdir -p "$LOGS"

port_up() { ss -tln 2>/dev/null | grep -q ":$1 "; }

if port_up 8799; then
  echo "backend already up on 8799 (pid $(cat "$LOGS/backend.pid" 2>/dev/null || echo '?'))"
else
  cd "$BACKEND"
  nohup .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8799 \
    > "$LOGS/backend.log" 2>&1 &
  echo $! > "$LOGS/backend.pid"
  echo "backend started pid $(cat "$LOGS/backend.pid") on 8799"
fi

if port_up 5173; then
  echo "frontend already up on 5173 (pid $(cat "$LOGS/frontend.pid" 2>/dev/null || echo '?'))"
else
  cd "$ROOT"
  nohup npx vite preview --host 127.0.0.1 --port 5173 --strictPort \
    > "$LOGS/frontend.log" 2>&1 &
  echo $! > "$LOGS/frontend.pid"
  echo "frontend started pid $(cat "$LOGS/frontend.pid") on 5173"
fi
