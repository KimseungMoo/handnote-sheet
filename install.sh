#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="18765"
OPEN_BROWSER=1

PLIST_LABEL="local.handnote-sheet"
LAUNCH_AGENT="$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist"
APP_SUPPORT_DIR="$HOME/Library/Application Support/handnote-sheet"
SITE_DIR="${APP_SUPPORT_DIR}/site"
SERVER_SCRIPT_DEST="${APP_SUPPORT_DIR}/local_server.py"
LOG_DIR="${APP_SUPPORT_DIR}/logs"
APP_BUNDLE="$HOME/Applications/필기결.app"

print_usage() {
  cat << 'EOF'
사용법: bash install.sh [옵션]

옵션:
  --port <포트>   로컬 HTTP 서버 포트 지정 (1024~65535, 기본값: 18765)
  --no-open       설치 완료 후 브라우저 자동 열기 생략
  -h, --help      도움말 표시
EOF
}

xml_escape() {
  local value="$1"
  value="${value//&/&amp;}"
  value="${value//</&lt;}"
  value="${value//>/&gt;}"
  printf '%s' "$value"
}

get_existing_service_pid() {
  launchctl print "gui/$(id -u)/${PLIST_LABEL}" 2>/dev/null \
    | awk -F'= ' '/^[[:space:]]*pid = /{print $2; exit}' || true
}

ensure_target_port_available() {
  if ! command -v lsof >/dev/null 2>&1; then
    return 0
  fi

  local existing_pid
  existing_pid="$(get_existing_service_pid)"

  local pid
  while IFS= read -r pid; do
    [[ -z "$pid" ]] && continue
    if [[ -z "$existing_pid" || "$pid" != "$existing_pid" ]]; then
      echo "오류: 포트 ${PORT}이(가) 다른 프로세스(PID ${pid})에서 사용 중입니다. 기존 서비스는 유지되며, --port 옵션으로 다른 포트를 지정해 주세요." >&2
      exit 1
    fi
  done < <(lsof -nP -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)
}

detect_tailscale_bin() {
  if command -v tailscale >/dev/null 2>&1; then
    command -v tailscale
    return 0
  fi
  if [[ -x /Applications/Tailscale.app/Contents/MacOS/Tailscale ]]; then
    echo "/Applications/Tailscale.app/Contents/MacOS/Tailscale"
    return 0
  fi
  return 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --port)
      if [[ $# -lt 2 || -z "${2:-}" ]]; then
        echo "오류: --port 옵션에는 포트 번호가 필요합니다." >&2
        exit 1
      fi
      PORT="$2"
      shift 2
      ;;
    --no-open)
      OPEN_BROWSER=0
      shift
      ;;
    -h|--help)
      print_usage
      exit 0
      ;;
    *)
      echo "오류: 알 수 없는 옵션입니다: $1" >&2
      print_usage >&2
      exit 1
      ;;
  esac
done

if ! [[ "$PORT" =~ ^[0-9]+$ ]] || (( PORT < 1024 || PORT > 65535 )); then
  echo "오류: 포트는 1024 이상 65535 이하의 숫자여야 합니다: $PORT" >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "오류: npm을 찾을 수 없습니다. Node.js를 먼저 설치해 주세요." >&2
  exit 1
fi

if [[ ! -f "${SCRIPT_DIR}/scripts/local_server.py" ]]; then
  echo "오류: scripts/local_server.py 파일을 찾을 수 없습니다." >&2
  exit 1
fi

PYTHON_BIN="$(command -v python3 || true)"
if [[ -z "$PYTHON_BIN" && -x /usr/bin/python3 ]]; then
  PYTHON_BIN="/usr/bin/python3"
fi

if [[ -z "$PYTHON_BIN" ]] || ! "$PYTHON_BIN" -c "import http.server, ipaddress" >/dev/null 2>&1; then
  echo "오류: python3 및 표준 라이브러리(http.server, ipaddress)를 실행할 수 없습니다." >&2
  exit 1
fi

ensure_target_port_available

echo "1/4 정적 웹 앱 빌드 중..."
cd "$SCRIPT_DIR"
if [[ -f "package-lock.json" ]]; then
  npm ci
else
  npm install
fi
npm run build

if [[ ! -f "${SCRIPT_DIR}/dist/index.html" ]]; then
  echo "오류: 빌드 산출물(dist/index.html)이 생성되지 않았습니다." >&2
  exit 1
fi

echo "2/4 기존 서비스 중지 및 정적 파일 배포 중..."
launchctl bootout "gui/$(id -u)/${PLIST_LABEL}" 2>/dev/null || launchctl bootout "gui/$(id -u)" "$LAUNCH_AGENT" 2>/dev/null || true
sleep 0.2

mkdir -p "$APP_SUPPORT_DIR" "$LOG_DIR" "$HOME/Library/LaunchAgents" "$HOME/Applications"
chmod 700 "$APP_SUPPORT_DIR" "$LOG_DIR"

TMP_SITE_DIR="$(mktemp -d "${APP_SUPPORT_DIR}/site.tmp.XXXXXX")"
cleanup_tmp() {
  if [[ -n "${TMP_SITE_DIR:-}" && -d "$TMP_SITE_DIR" ]]; then
    rm -rf "$TMP_SITE_DIR"
  fi
}
trap cleanup_tmp EXIT

cp -R "${SCRIPT_DIR}/dist/." "$TMP_SITE_DIR/"
chmod -R a+rX "$TMP_SITE_DIR"
rm -rf "$SITE_DIR"
mv "$TMP_SITE_DIR" "$SITE_DIR"
TMP_SITE_DIR=""

cp "${SCRIPT_DIR}/scripts/local_server.py" "$SERVER_SCRIPT_DEST"
chmod 700 "$SERVER_SCRIPT_DEST"

echo "3/4 LaunchAgent 등록 및 시작 중..."
ESC_PYTHON_BIN="$(xml_escape "$PYTHON_BIN")"
ESC_SERVER_SCRIPT="$(xml_escape "$SERVER_SCRIPT_DEST")"
ESC_PORT="$(xml_escape "$PORT")"
ESC_SITE_DIR="$(xml_escape "$SITE_DIR")"
ESC_STDOUT_LOG="$(xml_escape "${LOG_DIR}/server.log")"
ESC_STDERR_LOG="$(xml_escape "${LOG_DIR}/server-error.log")"

cat > "$LAUNCH_AGENT" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${PLIST_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${ESC_PYTHON_BIN}</string>
    <string>${ESC_SERVER_SCRIPT}</string>
    <string>--port</string>
    <string>${ESC_PORT}</string>
    <string>--directory</string>
    <string>${ESC_SITE_DIR}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${ESC_STDOUT_LOG}</string>
  <key>StandardErrorPath</key>
  <string>${ESC_STDERR_LOG}</string>
</dict>
</plist>
EOF

launchctl bootstrap "gui/$(id -u)" "$LAUNCH_AGENT"
launchctl kickstart -k "gui/$(id -u)/${PLIST_LABEL}" >/dev/null 2>&1 || true

HEALTH_OK=0
for _ in $(seq 1 25); do
  if curl -fsSI "http://127.0.0.1:${PORT}/" >/dev/null 2>&1; then
    HEALTH_OK=1
    break
  fi
  sleep 0.2
done

if [[ "$HEALTH_OK" -ne 1 ]]; then
  echo "오류: 로컬 서버가 포트 ${PORT}에서 응답하지 않습니다." >&2
  if [[ -f "${LOG_DIR}/server-error.log" ]]; then
    cat "${LOG_DIR}/server-error.log" >&2
  fi
  exit 1
fi

echo "4/4 Spotlight 런처(필기결.app) 설치 중..."
mkdir -p "${APP_BUNDLE}/Contents/MacOS"

cat > "${APP_BUNDLE}/Contents/Info.plist" << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>launch-handnote-sheet</string>
  <key>CFBundleIdentifier</key>
  <string>local.sunmoo.handnote-sheet</string>
  <key>CFBundleName</key>
  <string>필기결</string>
  <key>CFBundleDisplayName</key>
  <string>필기결</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>0.1.0</string>
  <key>LSUIElement</key>
  <true/>
</dict>
</plist>
EOF

cat > "${APP_BUNDLE}/Contents/MacOS/launch-handnote-sheet" << EOF
#!/usr/bin/env bash
exec open "http://127.0.0.1:${PORT}/"
EOF
chmod +x "${APP_BUNDLE}/Contents/MacOS/launch-handnote-sheet"
codesign --force --sign - "$APP_BUNDLE" >/dev/null 2>&1 || true

TS_IP=""
TS_DNS=""
if TS_BIN="$(detect_tailscale_bin)"; then
  TS_IP="$("$TS_BIN" ip -4 2>/dev/null | head -n 1 || true)"
  TS_DNS="$("$TS_BIN" status --json 2>/dev/null | "$PYTHON_BIN" -c "import json,sys; d=json.load(sys.stdin); print((d.get('Self') or {}).get('DNSName','').rstrip('.'))" 2>/dev/null || true)"
fi

echo ""
echo "설치가 완료되었습니다."
echo "- 로컬 접속 주소: http://127.0.0.1:${PORT}/"
if [[ -n "$TS_IP" ]]; then
  echo "- Tailscale IP 접속 주소: http://${TS_IP}:${PORT}/"
fi
if [[ -n "$TS_DNS" ]]; then
  echo "- Tailscale MagicDNS 접속 주소: http://${TS_DNS}:${PORT}/"
fi
echo "- 일반 Wi-Fi/LAN IP 접속은 차단되고 루프백 및 Tailscale 대역만 허용됩니다."
echo "- Spotlight 또는 ~/Applications/필기결.app 에서 바로 열 수 있습니다."

if [[ "$OPEN_BROWSER" -eq 1 ]]; then
  open "http://127.0.0.1:${PORT}/"
fi
