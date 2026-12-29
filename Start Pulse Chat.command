#!/bin/zsh
set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
export PORT="${PORT:-8890}"
URL="http://127.0.0.1:$PORT"

# If Pulse Chat is already running on this port, just open it
if /usr/bin/curl -sf "$URL/api/health" 2>/dev/null | grep -q '"engine"'; then
  open "$URL"
  exit 0
fi

# Prefer existing Python + openai if installed; otherwise use preinstalled Java 27
if command -v python3 >/dev/null 2>&1 && python3 -c "import openai" >/dev/null 2>&1; then
  echo "Starting Pulse AI with app.py on $URL..."
  (sleep 1 && open "$URL") &
  exec python3 "$APP_DIR/app.py"
elif [ -x "/Applications/oracleJdk-27.jdk/Contents/Home/bin/java" ]; then
  echo "Starting Pulse AI on $URL..."
  (sleep 1.2 && open "$URL") &
  exec /Applications/oracleJdk-27.jdk/Contents/Home/bin/java -Dpulse.basedir="$APP_DIR" "$APP_DIR/PulseServer.java"
else
  echo "Neither Python (with openai) nor Java was found."
  exit 1
fi
