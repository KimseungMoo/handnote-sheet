<div align="center">

# 필기결 (Handnote Sheet)

**거친 손필기와 단편 메모를 한눈에 복습하는 시각 요약 시트로 엮어 주는 로컬 웹 앱(PWA)**

[English](README.md) · **한국어**

[![macOS](https://img.shields.io/badge/macOS-Homebrew%20지원-16263E?style=flat-square)](https://github.com/KimseungMoo/homebrew-tap)
[![PWA](https://img.shields.io/badge/iPadOS-홈%20화면%20앱%20지원-C83E2B?style=flat-square)](#아이패드-홈-화면에-앱처럼-추가하기)
[![Local First](https://img.shields.io/badge/Network-Loopback%20%2B%20Tailscale%20전용-2E6B52?style=flat-square)](#보안-및-프라이버시)

<br />

![필기결 입력 작업대 및 5종 시안 미리보기](docs/images/01-input-workspace.png)

</div>

---

## 왜 필기결인가요?

아이패드 노트 앱이나 종이 노트에 급히 적은 필기는 다시 펼쳐 보기 어렵습니다. **필기결**은 여러 장의 손필기 이미지, 다중 페이지 PDF, 텍스트 메모를 한 번에 입력받아 핵심 구조와 도식이 정리된 요약 시트로 변환해 주는 **로컬 전용 정적 웹 앱**입니다.

- **계정 가입·클라우드 업로드 없음**: 내 Mac에서 로컬 서버로 바로 띄우고, 필요하면 Tailscale로 아이패드에서도 안전하게 접속합니다.
- **뽑기 전 5종 시안 실시간 미리보기**: 만년필 연구 노트, 제도판, 북 스프레드, 형광펜 스케치노트, 다크 슬레이트까지 5가지 양식을 미리 확인하고 고를 수 있습니다.
- **구독 AI와 API 키 모두 지원**: API 키 없이 내 Mac에 로그인된 구독 AI CLI(Antigravity, Claude, Codex)를 바로 연결하거나, 브라우저에서 직접 API 키(Gemini, Claude, OpenAI 호환)를 호출할 수 있습니다.
- **시트별 미세 조정·페이지 제외 및 내보내기**: 시트마다 양식 변경, 시각화 도식 포함/제외, 수정 요청사항 반영 재생성, 리뷰 탭·체크리스트에서 필요 없는 페이지 제외 후 **통합 PDF(기본) · 개별 PDF · PNG**로 저장합니다.

---

## 화면 미리보기

<table>
  <tr>
    <td width="50%">
      <strong>시트 리뷰 (v1 만년필 연구 노트)</strong><br />
      <sub>좌측 키워드 여백, 자동 생성 벡터 도식, 탭 원클릭 제외 및 페이지 체크리스트</sub>
      <br /><br />
      <img src="docs/images/03-review-v1.png" alt="시트 리뷰 v1 만년필 연구 노트" />
    </td>
    <td width="50%">
      <strong>시트 리뷰 (v5 아이패드 다크 슬레이트)</strong><br />
      <sub>야간 복습과 아이패드 화면에 맞춘 다크 톤 요약 시트 및 페이지 제외 상태</sub>
      <br /><br />
      <img src="docs/images/04-review-v5.png" alt="시트 리뷰 v5 다크 슬레이트" />
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <strong>구독 AI (로컬 CLI) · API 키 자유 선택</strong><br />
      <sub>연결 방식(구독 AI / API 키)과 공급자(Antigravity, Claude, Codex, Gemini, OpenAI 호환)를 원하는 대로 전환</sub>
      <br /><br />
      <img src="docs/images/02-model-settings.png" alt="AI 모델 연결 설정 화면" />
    </td>
  </tr>
</table>

### 5종 요약 시트 시안

| 코드 | 시안 이름 | 특징 |
| :---: | --- | --- |
| **v1** | 만년필 연구 노트 *(기본)* | 따뜻한 미색 종이 바탕, 좌측 키워드 여백, 차분한 연구 노트 구도 |
| **v2** | 제도판 아키텍처 시트 | 공학 도면 그리드와 번호 핀 기반의 구조 비교·설계 정리 |
| **v3** | 에디토리얼 북 스프레드 | 출판물 단 구성과 정돈된 타이포그래피 중심의 읽기형 시트 |
| **v4** | 형광펜 스터디 스케치노트 | 핵심 개념을 형광펜 하이라이트와 손그림 느낌 도식으로 강조 |
| **v5** | 아이패드 다크 슬레이트 | 눈부심을 줄인 어두운 슬레이트 배경과 고대비 포인트 |

---

## 가장 쉬운 설치 방법 (macOS)

### 방법 1: Homebrew로 30초 설치 *(추천)*

Node.js나 별도 빌드 도구 없이 바로 설치하고, 재부팅 후 로그인 시 자동 실행까지 한 번에 등록됩니다.

```bash
brew install KimseungMoo/tap/handnote-sheet
brew services start handnote-sheet
handnote-sheet open
```

- 기본 접속 주소: `http://127.0.0.1:18765/`
- 업데이트: `brew upgrade handnote-sheet && brew services restart handnote-sheet`
- 중지 및 제거:
  ```bash
  brew services stop handnote-sheet
  brew uninstall handnote-sheet
  ```

### 방법 2: 스크립트 한 줄 설치 *(Git 없이, Spotlight 런처 포함)*

Node.js가 설치된 macOS에서 소스 빌드로 설치하고 `~/Applications/필기결.app` Spotlight 런처까지 함께 만들려면 아래 명령을 실행하세요.

```bash
curl -fL https://github.com/KimseungMoo/handnote-sheet/archive/refs/heads/main.tar.gz | tar -xz \
  && cd handnote-sheet-main \
  && bash install.sh
```

- 설치 시 `~/Library/Application Support/handnote-sheet/site`에 배포되고 `LaunchAgent`가 등록되므로, 설치 후 내려받은 임시 폴더를 지워도 재부팅 시 자동 실행됩니다.
- 선택 옵션: `bash install.sh --port 19000` (포트 변경), `bash install.sh --no-open` (브라우저 자동 열기 생략)
- 제거: `bash uninstall.sh`

### 방법 3: Git 클론 후 설치 및 업데이트

```bash
git clone https://github.com/KimseungMoo/handnote-sheet.git
cd handnote-sheet
bash install.sh
```

업데이트할 때는 저장소 폴더에서 `git pull && bash install.sh`를 실행하면 됩니다.

---

## 아이패드 홈 화면에 앱처럼 추가하기

Mac에서 필기결을 실행해 두고 같은 [Tailscale](https://tailscale.com/) 계정에 연결된 아이패드로 접속하면, 주소창 없이 일반 아이패드 앱처럼 전체 화면으로 쓸 수 있습니다.

![아이패드 Safari 홈 화면 추가 3단계 가이드](docs/images/05-ipad-home-guide.svg)

1. **Tailscale 주소 확인**: Mac 터미널에서 `tailscale ip -4`로 IP(`100.x.x.x`)를 확인합니다. (MagicDNS를 쓰면 `http://<호스트명>.ts.net:18765/`도 가능합니다.)
2. **아이패드 Safari로 열기**: 주소창에 `http://<Mac의 Tailscale IP>:18765/`를 입력해 접속합니다.
3. **공유 버튼 누르기**: Safari 상단 우측의 **공유 아이콘**(네모에 위쪽 화살표)을 누릅니다.
4. **홈 화면에 추가**: 메뉴를 아래로 내려 **홈 화면에 추가**를 선택하고 이름을 `필기결`로 확인한 뒤 **추가**를 누릅니다.
5. **실행 및 Split View 활용**: 홈 화면의 **필기결** 아이콘을 눌러 열고, 굿노트·노트+ 등 필기 앱과 Split View로 나란히 둔 채 이미지나 PDF를 끌어다 놓아 바로 정리할 수 있습니다.

> [!TIP]
> 아이패드 Safari의 네이티브 공유 시트(PDF를 다른 앱으로 직접 보내기) 등 HTTPS 보안 컨텍스트가 필요하면 Mac에서 아래 명령을 함께 실행해 HTTPS 주소를 열어 두세요.
> ```bash
> tailscale serve --bg --https=8443 http://127.0.0.1:18765
> ```
> 이후 아이패드에서 `https://<MagicDNS-도메인>:8443/`로 접속해 홈 화면에 추가하면 됩니다.

---

## AI 모델 연결 안내

우측 상단 **모델 연결 설정**에서 두 가지 연결 방식을 자유롭게 전환할 수 있습니다.

### 1. 구독 AI (로컬 CLI 브릿지)

별도 API 키를 발급받지 않고, Mac에 설치·로그인되어 있는 구독 AI CLI를 로컬 서버가 직접 호출합니다.

| 공급자 | 로컬 CLI | 비고 |
| --- | :---: | --- |
| **Antigravity** | `agy` | 설치된 모델 목록 자동 감지 (Gemini · Claude 구독 풀) |
| **Claude** | `claude` | Claude Code 구독 CLI (`sonnet`, `opus`, `haiku`) |
| **Codex** | `codex` | ChatGPT 구독 CLI (`gpt-5.4`, `gpt-5.4-mini`, `o3`, 이미지 첨부 지원) |

### 2. API 키 직접 연결

로컬 브릿지 없이 브라우저에서 모델 API를 직접 호출합니다. API 키는 기기 브라우저(`localStorage` 또는 탭 종료 시 삭제되는 `sessionStorage`)에만 보관됩니다.

- **Google Gemini** (`gemini-2.5-flash`, `gemini-2.5-pro` 등)
- **Anthropic Claude** (`claude-sonnet-4-20250514`, `claude-opus-4-20250514` 등)
- **OpenAI 호환** (`gpt-4.1-mini`, `gpt-4.1`, `gpt-4o` 및 OpenRouter 등 호환 HTTPS 엔드포인트)

---

## 보안 및 프라이버시

- **신뢰 네트워크 전용 바인딩**: 로컬 서버(`scripts/local_server.py`)는 루프백(`127.0.0.1`, `::1`)과 검증된 Tailscale 인터페이스(`100.64.0.0/10`, `fd7a:115c:a1e0::/48`) 접속만 허용하며, 일반 Wi-Fi/LAN 평문 접속은 차단합니다.
- **CSRF · DNS Rebinding 방어**: 구독 브릿지 API(`/api/subscription/*`)는 허용된 `Host` 헤더, Same-Origin `Origin` 헤더, `application/json` Content-Type, 동시 실행 제한(최대 2건)을 검증합니다.
- **임시 파일 즉시 삭제**: 구독 AI 호출 시 손필기 이미지는 격리된 임시 폴더에 잠깐 저장된 뒤 응답 직후 즉시 삭제됩니다.

---

## 개발 모드 실행 및 테스트

```bash
npm install
npm run dev
```

단위 테스트 및 프로덕션 빌드 검증:

```bash
npm test
npm run build
python3 -m unittest discover -s scripts -p 'test_*.py' -v
```
