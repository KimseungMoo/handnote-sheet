# 2026-12-16 맥북에어 로컬 배포 및 구독 AI 로컬 브릿지 연결

## 변경 요약
- **macOS Python 3.9 호환 수정**: `scripts/local_server.py`의 모듈 레벨 타입 유니온(`|`)을 `typing.Union`으로 변경해 macOS 기본 `/usr/bin/python3`(3.9.6)에서 LaunchAgent가 정상 기동되도록 수정했습니다.
- **Antigravity 구독 AI 로컬 브릿지 추가**: `scripts/local_server.py`에 `GET /api/subscription/status`, `POST /api/subscription/generate` 엔드포인트를 추가했습니다. 로컬 서버에 설치·로그인된 `agy` CLI를 `--disable-slash-commands --sandbox --print`로 비대화형 호출하며, 손필기 이미지는 임시 디렉토리에 저장 후 응답 즉시 삭제합니다.
- **프론트엔드 구독 AI 공급자 통합**: `src/types.ts`, `src/lib/storage.ts`, `src/lib/aiClient.ts`, `src/components/ModelSettingsModal.tsx`, `src/components/Masthead.tsx`, `src/App.tsx`에 `agy` 공급자와 `isModelConfigReady` 헬퍼를 추가해 API 키 없이도 모델 선택·연결 확인·시트 생성/재생성이 동작하도록 구성했습니다.
- **보안 및 안정성 보강(교차 리뷰 반영)**: `Host` 헤더 화이트리스트(루프백·Tailscale IP·`.ts.net`), `Origin` Same-Origin 검사, `Content-Type: application/json` 강제, 동시 요청 세마포어(최대 2, 초과 시 429), 프롬프트 길이 상한, 소켓 타임아웃(30초)을 추가했습니다.

## 핵심 판단 및 기각 대안
- **채택**: 기존 루프백+Tailscale 전용 로컬 서버(`scripts/local_server.py`)에 `agy` 구독 CLI 브릿지 API를 직접 통합해 아이패드·맥북 등 Tailscale 기기에서 별도 API 키나 외부 프록시 데몬 없이 즉시 사용할 수 있도록 했습니다.
- **기각**: 외부 OpenAI 호환 로컬 프록시 프리셋만 UI에 추가하는 방식은 별도 프록시 프로세스를 상시 관리해야 해 배포·유지 부담이 커 제외했습니다.

## 검증 근거
- `npm test` (Vitest 5건 통과), `npm run build` (`tsc --noEmit && vite build` 성공)
- `/usr/bin/python3 -m unittest discover -s scripts -p 'test_*.py' -v` (8건 통과)
- 맥북에어(`--environment macbook-air`) `install.sh --no-open` 배포 및 LaunchAgent(`RunAtLoad: true`, `KeepAlive: true`) 등록
- 원격 Tailscale 경유 `GET /api/subscription/status` 및 `POST /api/subscription/generate` 실응답 확인
