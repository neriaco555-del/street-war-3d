#!/usr/bin/env bash
# Street War launcher: serves the game locally and opens it in the default browser.
set -e
cd "$(dirname "$0")"
PORT="${PORT:-8080}"
URL="http://localhost:${PORT}/index.html"

# reuse the port if a server is already up, otherwise start one
if ! curl -s -o /dev/null "http://localhost:${PORT}/index.html"; then
  python3 -m http.server "$PORT" --bind 127.0.0.1 >/tmp/street-war-server.log 2>&1 &
  SERVER_PID=$!
  trap 'kill $SERVER_PID 2>/dev/null || true' EXIT
  sleep 0.7
fi

echo "Street War running at ${URL}"
command -v xdg-open >/dev/null && xdg-open "$URL" >/dev/null 2>&1 || echo "open ${URL} in your browser"

# keep the server alive until the user presses Ctrl+C
wait
