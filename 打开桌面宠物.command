#!/bin/zsh
set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
ELECTRON_BIN="$APP_DIR/node_modules/.bin/electron"
LOG_FILE="/tmp/pet-buddy.log"

cd "$APP_DIR"

if [ ! -x "$ELECTRON_BIN" ]; then
  echo "正在安装依赖..."
  npm install
fi

nohup "$ELECTRON_BIN" "$APP_DIR" > "$LOG_FILE" 2>&1 &
disown
exit 0
