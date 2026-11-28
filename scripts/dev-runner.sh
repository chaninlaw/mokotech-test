#!/usr/bin/env bash
# Runs the backend and frontend dev servers together and merges their output
# into one terminal, each line prefixed with a coloured label.
#
#   scripts/dev-runner.sh [--with-db] [--skip-migrate]
#
#   --with-db        start the docker compose Postgres first (published on
#                    DEV_DB_PORT via scripts/dev-db.compose.yml) and wait
#                    until healthy
#   --skip-migrate   do not run `npm run migration:run` before starting
#
# Environment:
# Dev ports default to uncommon numbers so they rarely clash with other
# projects (5432/3000/5173 are taken by half the world):
#   DEV_DB_PORT    Postgres host port (default 55432)
#   PORT           API port (default 33000); the frontend proxy follows it
#   WEB_PORT       Vite port (default 35173, strict: fails instead of moving)
#   DATABASE_URL   default: the dev database on localhost:$DEV_DB_PORT
#   NO_COLOR       set to disable colours (also off when stdout is not a TTY,
#                  unless FORCE_COLOR is set)
#
# Ctrl-C stops everything. If either server exits, the other is stopped too.
# Written for bash 3.2 (macOS default), so no `wait -n` or associative arrays.

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

WITH_DB=0
MIGRATE=1
for arg in "$@"; do
  case "$arg" in
    --with-db) WITH_DB=1 ;;
    --skip-migrate) MIGRATE=0 ;;
    -h | --help)
      awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"
      exit 0
      ;;
    *)
      echo "unknown option: $arg (see --help)" >&2
      exit 2
      ;;
  esac
done

export DEV_DB_PORT="${DEV_DB_PORT:-55432}"
export PORT="${PORT:-33000}"
WEB_PORT="${WEB_PORT:-35173}"
export DATABASE_URL="${DATABASE_URL:-postgresql://appuser:devpassword@localhost:$DEV_DB_PORT/inspection}"

# ---------------------------------------------------------------- colours ---
if [[ -z "${NO_COLOR:-}" && (-t 1 || -n "${FORCE_COLOR:-}") ]]; then
  # Children only colour their own output when they think they are on a TTY.
  export FORCE_COLOR=1
  RESET=$'\033[0m' DIM=$'\033[2m' BOLD=$'\033[1m' RED=$'\033[31m'
  C_BACKEND=$'\033[35m'  # magenta
  C_FRONTEND=$'\033[36m' # cyan
  C_DB=$'\033[34m'       # blue
  C_RUNNER=$'\033[33m'   # yellow
else
  unset FORCE_COLOR
  export NO_COLOR=1
  RESET='' DIM='' BOLD='' RED='' C_BACKEND='' C_FRONTEND='' C_DB='' C_RUNNER=''
fi

LABEL_WIDTH=8

# Screen-clearing sequences (tsc --watch sends these on every rebuild); they
# would wipe the merged view, so prefix() strips them.
CLEAR_SCREEN=$'\033[2J' CLEAR_SCROLLBACK=$'\033[3J' CURSOR_HOME=$'\033[H' RESET_TERM=$'\033c'

# Prefixes every line of stdin with "HH:MM:SS label │ ".
# Lines that look like errors get a red bar so they stand out in the stream.
prefix() {
  local label="$1" color="$2" line bar
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line//"$CLEAR_SCREEN"/}"
    line="${line//"$CLEAR_SCROLLBACK"/}"
    line="${line//"$CURSOR_HOME"/}"
    line="${line//"$RESET_TERM"/}"
    [[ -z "${line//[[:space:]]/}" ]] && continue
    bar="│"
    if [[ "$line" =~ (ERROR|Error|error|ERR!|FAIL|failed|Exception) &&
      ! "$line" =~ (^|[^0-9])0\ errors ]]; then
      bar="${RED}${BOLD}┃${RESET}"
    fi
    printf '%s%s%s %s%-*s%s %s %s\n' \
      "$DIM" "$(date +%H:%M:%S)" "$RESET" \
      "$color$BOLD" "$LABEL_WIDTH" "$label" "$RESET" \
      "$bar" "$line"
  done
}

say() { printf '%s\n' "$*" | prefix runner "$C_RUNNER"; }
die() {
  say "${RED}$*${RESET}"
  exit 1
}

# ------------------------------------------------------------ preflight -----
for app in backend frontend; do
  [[ -d "$ROOT/$app/node_modules" ]] ||
    die "$app/node_modules is missing; run: (cd $app && npm ci)"
done

if ((WITH_DB)); then
  say "starting Postgres on localhost:$DEV_DB_PORT (docker compose)"
  # docker-compose.yml stays as the assignment ships it (5432); the override
  # only swaps the published port, and only when this script asks for it.
  (cd "$ROOT" && docker compose -f docker-compose.yml -f scripts/dev-db.compose.yml \
    up -d --wait db) 2>&1 | prefix db "$C_DB"
  [[ ${PIPESTATUS[0]} -eq 0 ]] || die "Postgres did not start"
fi

if ((MIGRATE)); then
  say "running migrations against ${DATABASE_URL%%\?*}"
  # The TypeORM CLI echoes every SQL statement; show only its summary lines,
  # or the whole log when it fails.
  if migrate_log="$(cd "$ROOT/backend" && NO_COLOR=1 FORCE_COLOR=0 npm run --silent migration:run 2>&1)"; then
    printf '%s\n' "$migrate_log" |
      grep -E 'migrations? (are|were|has been)|No migrations|executed successfully' |
      prefix db "$C_DB"
  else
    printf '%s\n' "$migrate_log" | prefix db "$C_DB"
    die "migrations failed (is Postgres up? try --with-db, or set DATABASE_URL)"
  fi
fi

# -------------------------------------------------------------- servers -----
# Job control puts each pipeline in its own process group, so cleanup can stop
# npm, nest/vite and their children in one signal, and Ctrl-C reaches only
# this script (which then shuts the groups down in order).
set -m

PIDS=()
NAMES=()

start() {
  local name="$1" color="$2" dir="$3"
  shift 3
  (cd "$ROOT/$dir" && exec "$@") 2>&1 | prefix "$name" "$color" &
  # $! is the last process of the pipeline, not necessarily the group leader.
  PIDS+=("$(ps -o pgid= -p "$!" | tr -d ' ')")
  NAMES+=("$name")
}

STOPPING=0
cleanup() {
  ((STOPPING)) && return
  STOPPING=1
  trap - INT TERM
  echo
  say "stopping ${NAMES[*]}"
  # bash reports each killed job ("Terminated: 15") on stderr; nothing else
  # writes there from here on, so silence it.
  set +m
  exec 2>/dev/null
  local pid
  for pid in "${PIDS[@]}"; do kill -TERM -- "-$pid" 2>/dev/null; done
  # Give servers a moment to close sockets, then force anything left.
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    local alive=0
    for pid in "${PIDS[@]}"; do kill -0 -- "-$pid" 2>/dev/null && alive=1; done
    ((alive)) || break
    sleep 0.5
  done
  for pid in "${PIDS[@]}"; do kill -KILL -- "-$pid" 2>/dev/null; done
  wait 2>/dev/null
  say "stopped"
}
trap 'cleanup; exit 130' INT TERM
trap cleanup EXIT

start backend "$C_BACKEND" backend npm run start:dev
start frontend "$C_FRONTEND" frontend env API_URL="http://localhost:$PORT" \
  npm run dev -- --port "$WEB_PORT" --strictPort

say "API  ${BOLD}http://localhost:$PORT${RESET}   web  ${BOLD}http://localhost:$WEB_PORT${RESET}   (Ctrl-C to stop)"

# bash 3.2 has no `wait -n`: poll until either server exits.
while :; do
  for i in "${!PIDS[@]}"; do
    if ! kill -0 -- "-${PIDS[$i]}" 2>/dev/null; then
      say "${RED}${NAMES[$i]} exited${RESET}; shutting down"
      exit 1
    fi
  done
  sleep 1
done
