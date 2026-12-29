#!/bin/zsh
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
export PORT="${PORT:-8890}"
URL="http://127.0.0.1:$PORT"
LOG_FILE="/tmp/pulse-chat.log"

# If Pulse Chat is already running on this port, just open the browser
if /usr/bin/curl -sf "$URL/api/health" 2>/dev/null | grep -q '"engine"'; then
  /usr/bin/open "$URL"
  exit 0
fi

# Prefer Python app.py when installed with openai; otherwise use preinstalled Java 27
if command -v python3 >/dev/null 2>&1 && python3 -c "import openai" >/dev/null 2>&1; then
  nohup python3 "$APP_DIR/app.py" >"$LOG_FILE" 2>&1 &
elif [ -x "/Applications/oracleJdk-27.jdk/Contents/Home/bin/java" ]; then
  nohup /Applications/oracleJdk-27.jdk/Contents/Home/bin/java -Dpulse.basedir="$APP_DIR" "$APP_DIR/PulseServer.java" >"$LOG_FILE" 2>&1 &
else
  /usr/bin/osascript -e 'display alert "Pulse Chat" message "Neither Python 3 (with openai) nor Java was found."'
  exit 1
fi

# Wait up to 8 seconds for server to come up
for _ in {1..16}; do
  if /usr/bin/curl -sf "$URL/api/health" 2>/dev/null | grep -q '"engine"'; then
    break
  fi
  sleep 0.5
done

/usr/bin/open "$URL"
