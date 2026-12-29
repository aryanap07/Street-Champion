#!/usr/bin/env bash
# Single-machine load test: server and load generator on separate CPU sets.
# Usage: scripts/loadtest.sh [rooms] [seconds] [server CPUs] [generator CPUs]
# For the two-machine gate, see "Load test" in README.md.
set -euo pipefail
cd "$(dirname "$0")/.."
rooms=${1:-100} seconds=${2:-60} server_cpus=${3:-0,1} client_cpus=${4:-2,3}
out=$(mktemp -d)
go build -o bin/ ./cmd/...

DUEL_ADDR=127.0.0.1:18080 DUEL_ADMIN_ADDR=127.0.0.1:19090 DUEL_ALLOW_NO_ORIGIN=true DUEL_PPROF=true \
  DUEL_MAX_ROOMS=$((rooms * 5)) taskset -c "$server_cpus" ./bin/server >"$out/server.log" &
server=$!
trap 'kill -TERM $server 2>/dev/null || true; wait $server || true' EXIT
until curl -fsS -o /dev/null http://127.0.0.1:19090/healthz; do sleep 0.1; done

# Profile the middle of the measurement.
(sleep 12; curl -fsS -o "$out/cpu.pprof" "http://127.0.0.1:19090/debug/pprof/profile?seconds=30") &
status=0
taskset -c "$client_cpus" ./bin/testclient -mode load -rooms "$rooms" -duration "${seconds}s" \
  -url ws://127.0.0.1:18080/ws -metrics http://127.0.0.1:19090/metrics || status=$?
echo "server RSS: $(awk '/VmHWM/ {print $2, $3}' /proc/$server/status) peak; CPU time: $(ps -o time= -p $server)"
echo "top functions by own time:"
go tool pprof -top -nodecount=5 bin/server "$out/cpu.pprof" 2>/dev/null | tail -n +4
echo "logs and profile: $out"
exit $status
