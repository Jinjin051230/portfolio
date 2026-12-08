#!/bin/bash
# Ocean Company 서버 끄기 (지킴이까지)
STATE="$HOME/.ocean-company"
mkdir -p "$STATE"
touch "$STATE/stop"
[ -f "$STATE/keeper.pid" ] && kill "$(cat "$STATE/keeper.pid")" 2>/dev/null
pkill -f "node server/server.mjs" 2>/dev/null
echo "Ocean Company 서버를 껐어요."
