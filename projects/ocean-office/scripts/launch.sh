#!/bin/bash
# Ocean Company 켜기: 서버(지킴이 포함)가 꺼져 있으면 켜고, 브라우저로 열어요.
# 바탕화면의 'Ocean Company' 아이콘이 이 파일을 실행해요.
DIR="$(cd "$(dirname "$0")/.." && pwd)"
URL="http://127.0.0.1:8787"
STATE="$HOME/.ocean-company"

# 바탕화면 앱에서는 터미널 설정(PATH)을 못 읽어서, node·claude 위치를 직접 찾아요.
for d in /usr/local/bin /opt/homebrew/bin "$HOME"/.local/bin "$HOME"/.nvm/versions/node/*/bin; do
  if [ -x "$d/node" ] || [ -x "$d/claude" ] || [ -x "$d/codex" ]; then PATH="$d:$PATH"; fi
done
export PATH

cd "$DIR" || exit 1
mkdir -p data "$STATE"
echo "$DIR" > "$STATE/path"

# 지킴이가 이미 돌고 있는지
keeper_alive() { [ -f "$STATE/keeper.pid" ] && kill -0 "$(cat "$STATE/keeper.pid")" 2>/dev/null; }

if ! keeper_alive; then
  [ -f dist/index.html ] || npm run build >> data/launch.log 2>&1
  # 예전 방식으로 켜진 서버가 있으면 끄고 지킴이로 다시 켜요
  pkill -f "node server/server.mjs" 2>/dev/null
  sleep 0.5
  nohup "$DIR/scripts/keep-running.sh" >/dev/null 2>&1 &
fi
for _ in $(seq 1 40); do
  curl -fs -m 1 "$URL/api/ping" >/dev/null 2>&1 && break
  sleep 0.25
done

open "$URL"
