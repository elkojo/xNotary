#!/usr/bin/env bash
# Starts dist/worker.js in Cloudflare's own runtime and asks it one question. Tests in Node cannot
# show a Worker the runtime refuses to start.
set -euo pipefail
cd "$(dirname "$0")"
export WRANGLER_SEND_METRICS=false
log=$(mktemp)
# Its own process group: npx starts wrangler, which starts the runtime, and all of them must stop.
setsid npx --yes wrangler@4.177.0 dev --local --port 8799 --persist-to "$(mktemp -d)" >"$log" 2>&1 &
server=$!
trap 'kill -- -$server 2>/dev/null || true' EXIT
for _ in $(seq 90); do curl -sf -o /dev/null http://localhost:8799/ && break; sleep 1; done
answer=$(curl -sf http://localhost:8799/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_situations","arguments":{}}}') || { cat "$log"; echo 'the guide did not start'; exit 1; }
grep -q 'Do not put the document itself into a chat' <<<"$answer" || { echo "$answer"; echo 'the first answer lacks the warning'; exit 1; }
curl -sf http://localhost:8799/ | head -1
