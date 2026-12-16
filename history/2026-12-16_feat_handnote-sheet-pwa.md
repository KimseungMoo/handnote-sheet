# 2026-12-16 필기결(handnote-sheet) 손필기 시각 요약 웹앱 구현

## 변경 요약

- `~/Projects/handnote-sheet`에 Vite + React + TypeScript 기반 서버리스 PWA를 새로 구현했다.
- 다중 이미지, 다중 페이지 PDF(페이지별 분리 렌더링), 텍스트 단독 메모 입력 큐(`src/lib/preprocess.ts`, `src/components/InputWorkspace.tsx`)를 구현했다.
- 멀티모달 모델 응답 JSON을 정규화하고 손그림풍 이중 펜선 벡터 SVG로 후처리하는 파이프라인(`src/lib/aiClient.ts`, `src/lib/svgSketch.ts`)을 구현했다.
- 시트별 `시각화 자료 포함/제외` 전환, 요청사항 기반 개별 재생성 및 이전 상태 되돌리기, `PDF 문서`(통합 기본값 ON, 해제 시 개별 PDF) 및 `PNG 이미지` 내보내기(`src/components/ReviewWorkspace.tsx`, `src/lib/exporter.ts`)를 구현했다.
- 모델 연결 설정 모달(`src/components/ModelSettingsModal.tsx`, `src/lib/storage.ts`)에서 Gemini, Claude, OpenAI 호환 엔드포인트와 `localStorage`/`sessionStorage` 선택 저장을 제공한다.

## 핵심 설계 판단과 기각 대안

1. **구조화 JSON 스키마 + 고정 코넬 노트 조판 엔진 채택**
   - 기각 대안: 모델이 전체 HTML/CSS를 자유 생성하는 방식은 생성마다 여백과 인쇄 비율이 흔들리고 지연이 길어 제외했다.
   - 선택안: 모델에서 추론 주제, 핵심 요약, 코넬 여백 키워드, 본문 단락, 고정 `viewBox` SVG 도식만 JSON으로 받아 검증된 코넬 노트 템플릿에 조판하도록 분리했다. 덕분에 리뷰 단계의 시각화 제외 토글을 API 재호출 없이 즉시 반영한다.
2. **도형 프리미티브 이중 펜선 변환(`sanitizeAndSketchifySvg`)**
   - `DOMPurify` SVG 화이트리스트 살균으로 스크립트와 외부 요소 삽입을 차단한 뒤, 직선과 사각형·원형을 시드 기반 이중 베지어 곡선으로 변환하고 텍스트 요소만 손글씨 폰트(`Nanum Pen Script`)로 보존했다. 텍스트만 있는 입력이나 도식이 누락된 응답에는 섹션 흐름 기반 도식을 자동 합성한다.
3. **고정 794px 오프스크린 스테이지 기반 캡처 및 PDF 통합/분리**
   - 모바일(`390x844`) 화면에서 저장할 때도 노트북 2단 코넬 비율이 무너지지 않도록 `@media (max-width: 680px)` 반응형 축소 규칙을 화면용 `.sheet-paper-frame`으로 한정하고 `.export-offscreen-stage`의 794px 노드를 `modern-screenshot`으로 캡처한 뒤 `jsPDF`로 통합 또는 개별 PDF를 생성한다.

## 검증 근거

- **단위 테스트 (`npm test`)**: `src/__tests__/appLogic.test.ts` 4개 테스트 통과(텍스트 단독 입력 시 도식 생성 보장, SVG XSS 제거 및 펜선 변환, PDF 통합/개별 출력 페이지 수 검증, 텍스트 메모 래핑 및 저장소 분리).
- **타입체크 및 빌드 (`npm run build`)**: `tsc --noEmit && vite build` 오류 없이 통과.
- **브라우저 시각 검수 (`vite preview` + `chrome-devtools`)**: `1440x900` 데스크톱 입력·리뷰·시각화 제외·원본 나란히 보기·설정 모달 및 `390x844` 모바일 화면을 캡처해 가로 넘침(`scrollWidth === innerWidth`) 없음, 최소 폰트 크기 14px, 콘솔 에러·경고 0건을 확인했다.
- **교차 코드 리뷰 (`cross-review.sh`)**: 공급자 변경 시 API 키 초기화(P1), 배치 생성 실패 시 완료 시트 보존(P2), 생성 중 파일 추가 잠금(P2), iOS/iPadOS 공유 시트용 별도 사용자 제스처 버튼 분리(P2) 지적 4건을 모두 반영한 뒤 재테스트·재빌드를 완료했다.
- **맥북에어 로컬 배포 스크립트 추가 및 검증**: `~/Documents/GitHub/handnote-sheet`로 경로를 이전하고 `install.sh`(`127.0.0.1:18765` 루프백 전용 바인딩, 포트 점유 사전 검증으로 기존 서비스 보호, `LaunchAgent` 및 `~/Applications/필기결.app` 설치)와 `uninstall.sh`를 추가했다. 교차 코드 리뷰에서 지적된 평문 HTTP `--lan` 노출(P1)을 제거해 루프백 전용으로 고정하고, 새 포트 점유 시 기존 `LaunchAgent`가 중단되지 않도록 `bootout` 이전 포트 검증을 적용했다. `bash -n`, 설치 직후 HTTP 200 응답 및 매니페스트 응답 확인, 제거 후 포트 종료까지 실증했다.
- **Tailscale 인터페이스 접속 지원(`scripts/local_server.py`)**: `127.0.0.1` 단독 바인딩 때문에 Tailscale 주소 접속이 거부되는 문제를 해결하기 위해 `ThreadingHTTPServer` + `verify_request` 필터를 도입했다. 루프백(`127.0.0.0/8`, `::1`) 또는 실제 `tailscale ip` / `utun` 인터페이스에 바인딩된 Tailscale IP(`100.64.0.0/10`, `fd7a:115c:a1e0::/48`)와 Tailscale 피어 간 연결만 허용해 CGNAT Wi-Fi나 일반 LAN 평문 접속을 모두 차단하며, 부팅 순서와 무관하게 기동되도록 듀얼 스택(`::` / `0.0.0.0` 폴백) 리슨을 적용했다.
