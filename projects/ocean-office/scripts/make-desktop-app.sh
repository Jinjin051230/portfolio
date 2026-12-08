#!/bin/bash
# 바탕화면에 'Ocean Company' 앱 아이콘을 만들어요. (다시 실행하면 새로 덮어써요)
set -e
DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP="$HOME/Desktop/Ocean Company.app"
TMP="$(mktemp -d)"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

# 아이콘 (art/app-icon.png → .icns)
ICONSET="$TMP/AppIcon.iconset"
mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s "$DIR/art/app-icon.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  d=$((s * 2))
  sips -z $d $d "$DIR/art/app-icon.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Ocean Company</string>
  <key>CFBundleDisplayName</key><string>Ocean Company</string>
  <key>CFBundleIdentifier</key><string>local.ocean-office</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
PLIST

cat > "$APP/Contents/MacOS/launch" <<'LAUNCH'
#!/bin/bash
# Ocean Company 폴더를 찾아 켜요. 폴더를 옮겨도 따라가요.
P="$(cat "$HOME/.ocean-company/path" 2>/dev/null)"
if [ ! -x "$P/scripts/launch.sh" ]; then
  # 적어 둔 곳에 없으면 이 맥에서 찾아봐요
  F="$(mdfind -name ocean-mcp.mjs 2>/dev/null | grep '/server/ocean-mcp.mjs$' | grep -v '/.Trash/' | head -1)"
  [ -n "$F" ] && P="$(cd "$(dirname "$F")/.." && pwd)"
fi
mkdir -p "$HOME/.ocean-company"
if [ -x "$P/scripts/launch.sh" ]; then
  # 바탕화면·문서·다운로드 폴더는 macOS 가 보호해서, 아이콘 앱이 못 열 수 있어요
  if ! cat "$P/package.json" >/dev/null 2>>"$HOME/.ocean-company/app.log"; then
    osascript -e "display dialog \"macOS 보호 때문에 Ocean Company 폴더($P)를 열 수 없어요.\n\n바탕화면·문서·다운로드 폴더는 아이콘 앱이 열지 못해요. 폴더를 홈 폴더(예: ~/ocean-office)로 옮긴 뒤, 그 폴더의 scripts/make-desktop-app.sh 를 한 번 실행해 주세요.\" buttons {\"확인\"} with title \"Ocean Company\""
    exit 1
  fi
  exec "$P/scripts/launch.sh" >>"$HOME/.ocean-company/app.log" 2>&1
fi
osascript -e 'display dialog "Ocean Company 폴더를 찾지 못했어요. 폴더를 옮기셨다면 그 폴더의 scripts/make-desktop-app.sh 를 한 번 실행해 주세요." buttons {"확인"} with title "Ocean Company"'
LAUNCH
chmod +x "$APP/Contents/MacOS/launch"

# Finder 가 새 아이콘을 바로 보이게
touch "$APP"
rm -rf "$TMP"
mkdir -p "$HOME/.ocean-company" && echo "$DIR" > "$HOME/.ocean-company/path"
echo "만들었어요: $APP"
