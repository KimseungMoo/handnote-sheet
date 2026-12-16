#!/usr/bin/env bash
set -euo pipefail

PLIST_LABEL="local.handnote-sheet"
LAUNCH_AGENT="$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist"
APP_SUPPORT_DIR="$HOME/Library/Application Support/handnote-sheet"
APP_BUNDLE="$HOME/Applications/필기결.app"

launchctl bootout "gui/$(id -u)/${PLIST_LABEL}" 2>/dev/null || launchctl bootout "gui/$(id -u)" "$LAUNCH_AGENT" 2>/dev/null || true
rm -f "$LAUNCH_AGENT"
rm -rf "$APP_SUPPORT_DIR" "$APP_BUNDLE"

echo "필기결 로컬 서비스와 런처 앱을 제거했습니다."
echo "참고: 브라우저에 저장된 API 키를 지우려면 앱 내 '저장된 키 삭제'를 누르거나 브라우저 사이트 데이터를 삭제하세요."
