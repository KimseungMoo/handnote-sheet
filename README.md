# 필기결

아이패드 노트 앱이나 종이 노트에서 급히 적은 손필기(이미지, PDF)와 텍스트 메모를 한 번에 입력해, 5가지 요약 시트 시안 중 원하는 양식으로 깔끔하게 정리해 주는 로컬 정적 웹 앱(PWA)입니다.

## 맥북에어 로컬 설치 및 실행

별도 서버나 로그인 없이 맥북에어 로컬에 설치해 로그인 시 자동 실행할 수 있습니다. 설치 시 정적 빌드 결과물을 `~/Library/Application Support/handnote-sheet/site`에 배포하므로 설치 후 다운로드한 임시 폴더를 지워도 동작합니다.

### 방법 1: Git 없이 바로 설치

```bash
curl -fL https://github.com/KimseungMoo/handnote-sheet/archive/refs/heads/main.tar.gz | tar -xz
cd handnote-sheet-main
bash install.sh
```

### 방법 2: Git 클론 후 설치 및 업데이트

```bash
git clone https://github.com/KimseungMoo/handnote-sheet.git
cd handnote-sheet
bash install.sh
```

업데이트할 때는 저장소 폴더에서 `git pull && bash install.sh`를 실행하면 됩니다.

### 설치 스크립트 동작 및 옵션

- 기본 실행(`bash install.sh`):
  - `npm ci`(또는 `npm install`) 및 `npm run build` 실행
  - `~/Library/LaunchAgents/local.handnote-sheet.plist` 등록 및 로컬 서버(`18765` 포트) 시작
  - Spotlight 및 `~/Applications/필기결.app` 런처 설치 후 브라우저에서 `http://127.0.0.1:18765/` 열기
- Tailscale 접속:
  - 설치된 서버는 루프백(`127.0.0.1`)과 Tailscale 인터페이스(`100.64.0.0/10`, `fd7a:115c:a1e0::/48`) 접속만 허용하고 일반 Wi-Fi/LAN 평문 접속은 차단합니다.
  - 맥북에어나 다른 Tailscale 기기에서 `http://<Tailscale-IP>:18765/` 또는 `http://<MagicDNS-도메인>:18765/`(포트 `:18765` 포함)로 바로 접속할 수 있습니다.
  - 아이패드 사파리 공유 시트 등 HTTPS 보안 컨텍스트가 필요하면 `tailscale serve --bg --https=8443 http://127.0.0.1:18765`를 함께 열어 `https://<MagicDNS-도메인>:8443/`로 접속하세요.
- 선택 옵션:
  - `--port <포트>`: 기본 포트 `18765` 대신 다른 포트 지정 (`1024~65535`)
  - `--no-open`: 설치 후 브라우저 자동 열기 생략

### 제거

```bash
bash uninstall.sh
```

`LaunchAgent`, `~/Library/Application Support/handnote-sheet`, `~/Applications/필기결.app`을 모두 정리합니다.

## 주요 기능

- **다중 입력 및 텍스트 단독 입력**: 여러 장의 이미지(`PNG`, `JPG`, `WEBP`), 다중 페이지 `PDF`(페이지별 자동 분리), 클립보드 붙여넣기, 직접 입력한 텍스트 메모를 한 번에 처리합니다.
- **주제 선택 입력**: 주제를 비워 두면 필기 내용과 도해 맥락을 읽어 주제를 스스로 판단하고, 주제를 입력하면 해당 주제를 기준으로 정리합니다.
- **5종 요약 시트 시안 선택 및 자동 시각화**: 기본값인 `v1` 만년필 연구 노트 외에도 `v2` 제도판 아키텍처 시트, `v3` 에디토리얼 북 스프레드, `v4` 형광펜 스터디 스케치노트, `v5` 아이패드 다크 슬레이트까지 5가지 시트 양식을 모두 옵션으로 제공합니다. 그림 없이 텍스트만 넣은 메모에도 선택한 시안 성격에 맞는 벡터 SVG 도식을 자동으로 생성해 넣습니다.
- **시트별 리뷰·양식 전환·재생성**: 생성된 시트를 하나씩 검토하면서 시트마다 양식(`v1`~`v5`)을 바꾸거나 `전체 시트에 적용`할 수 있고, `시각화 자료 포함 / 제외` 전환 및 수정 요청사항을 반영한 개별 재생성(이전 결과 되돌리기 포함)을 지원합니다.
- **PDF 통합·개별 저장 및 PNG 내보내기**: 최종 리뷰 후 `PDF 문서` 또는 `PNG 이미지`로 내려받습니다. `PDF 문서` 선택 시 **하나의 PDF로 통합** 옵션이 기본으로 켜져 있으며, 끄면 시트별 개별 PDF 파일로 각각 저장됩니다.
- **구독 AI 로컬 브릿지 및 API 키 직접 연결**: 로컬 서버(`scripts/local_server.py`)에 로그인된 Antigravity CLI(`agy`)를 브릿지로 연결해 API 키 없이 구독 AI 모델을 바로 호출할 수 있으며(루프백·Tailscale 신뢰 네트워크 전용, Same-Origin·Host 검증 적용), 기존처럼 브라우저(`localStorage` 또는 `sessionStorage`)에 API 키를 보관해 Google Gemini, Anthropic Claude, OpenAI 호환 API를 직접 호출하는 방식도 함께 지원합니다.

## 개발 모드 실행 및 테스트

```bash
npm install
npm run dev
```

단위 테스트 및 프로덕션 빌드 검증:

```bash
npm test
npm run build
```
