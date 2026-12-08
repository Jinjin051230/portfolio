#!/bin/bash
# Ocean Company 서버 지킴이: 서버가 어떤 이유로든 멈추면 2초 뒤 다시 켜요.
# (와이파이가 바뀌거나, 잠자기에서 깨어나거나, 예상 못 한 오류가 나도)
# 끄려면: touch "$HOME/.ocean-company/stop"  (또는 scripts/stop.sh)
DIR="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$HOME/.ocean-company"
mkdir -p "$STATE" "$DIR/data"
echo $$ > "$STATE/keeper.pid"
rm -f "$STATE/stop"
cd "$DIR" || exit 1
while true; do
  [ -f "$STATE/stop" ] && break
  node server/server.mjs >> data/server.log 2>&1
  code=$?
  [ -f "$STATE/stop" ] && break
  echo "↻ 서버가 멈췄어요 (코드 $code). 2초 뒤 다시 켜요 — $(date '+%F %T')" >> data/server.log
  sleep 2
done
rm -f "$STATE/keeper.pid"
