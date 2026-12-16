# 2026-12-16 요약 시트 5종 시안 옵션 탑재 및 작업대 디자인 개선

## 변경 요약

- 5가지 요약 시트 시안(`v1`~`v5`) 메타데이터(`src/lib/themes.ts`, `src/types.ts`)를 도입하고 **`v1` 만년필 연구 노트**를 기본값(`DEFAULT_SHEET_THEME = 'v1'`)으로 설정했다.
- `NoteSheetView` (`src/components/NoteSheetView.tsx`, `src/styles.css`)를 5종 시안 전용 렌더러로 재구성했다:
  - `v1` 만년필 연구 노트(기본값): 20px 모눈 종이, 주황 밑줄, 여백 보조 메모, 오픈 브래킷과 타원 강조 도식.
  - `v2` 제도판 아키텍처 시트: 노출된 1px 헤어라인 격자 프레임, `[A]`/`[B]`/`[C]` 인덱스 컬럼, 2트랙 수렴 도식.
  - `v3` 에디토리얼 북 스프레드: 35:65 비대칭 단행본 판면, 인용 룰, 경로 비교 도해.
  - `v4` 형광펜 스터디 스케치노트: 라임·하늘·산호 마커 강조와 좌표·분할 스케치 도식.
  - `v5` 아이패드 다크 슬레이트: `#141821` 무광 도트 배경, 분필 톤 다크 팔레트 자동 치환, 도식 제외 시 단독 전폭 레이아웃 전환.
- 앱 작업대(`Masthead`, `InputWorkspace`, `ReviewWorkspace`, `ModelSettingsModal`)에서 상태 점, 둥근 칩, 중첩 카드 등 불필요한 장식을 덜어내고 1px 헤어라인 기반 종이 작업대 톤으로 통일했다.
- `InputWorkspace` 상단에 기본 양식 선택기(`시안 1`~`시안 5`)를 두고, `ReviewWorkspace`에서도 시트별 전환 및 `전체 시트에 적용`을 제공한다.
- `svgSketch.ts`의 4칸 일렬 흐름도 폴백을 제거해 각 시안 고유의 비정형 SVG 도식(`buildThemeConceptSvg`, `data-auto-concept="true"`)을 합성하고, `formatDiagramSvgForTheme`로 테마 전환 시 선화·색상을 실시간 정규화·변환한다.
- `exporter.ts`의 `captureSheetDataUrl`이 고정 `#FBFBF9` 대신 시트 루트의 `data-export-bg` 또는 계산된 배경색을 읽어 `v5` 다크 슬레이트를 포함한 5종 시안 모두가 의도한 배경색으로 PNG/PDF 내보내기 되도록 수정했다.

## 핵심 설계 판단과 기각 대안

1. **원본 SVG 유지 후 렌더 시점 테마 포매팅 (`formatDiagramSvgForTheme`)**
   - 기각 대안: JSON 파싱 단계에서 즉시 손그림 이중 펜선(`<path>`)으로만 고정 변환하면 리뷰 화면에서 `v2`(제도판)나 `v5`(다크 슬레이트)로 시안을 바꿀 때 정밀 직선과 다크 팔레트 복원이 어렵다.
   - 선택안: `parseSheetJson` 단계에서는 `DOMPurify` XSS 살균만 적용하고, 도식 누락/자동 생성 도식에는 `data-auto-concept="true"` 표식을 남긴다. 렌더링 시 `NoteSheetView`가 선택된 `theme`에 맞춰 자동 도식을 시안별로 재생성하고, 사용자/AI 생성 도식은 `v1`/`v4` 이중 펜선, `v2`/`v3` 정밀 직선, `v5` 다크 분필 색상 치환을 적용한다.
2. **오프스크린 794px 내보내기 폭 보존을 위한 반응형 스코프 분리**
   - `@media (max-width: 680px)`의 1단 축소 규칙을 화면 표시 컨테이너 `.sheet-paper-frame` 내부로만 한정하여 모바일 환경에서 내보내기 할 때도 `.export-offscreen-stage`의 794px 다단 판면이 그대로 유지되도록 했다.

## 검증 근거

- **단위 테스트 (`npm test`)**: `src/__tests__/appLogic.test.ts` 5개 테스트 통과(`DEFAULT_SHEET_THEME === 'v1'`, 5종 테마 목록·배경색, XSS 제거, `v2` 정밀 도형 보존 및 `v5` 다크 색상 치환, 모든 시안 자동 개념 도식 변환, 통합/개별 PDF 생성).
- **타입체크 및 프로덕션 빌드 (`npm run build`)**: `tsc --noEmit && vite build` 통과.
- **로컬 서버 단위 테스트 (`python3 -B -m unittest scripts/test_local_server.py`)**: 4개 테스트 통과.
- **헤드리스 브라우저 검수 (`vite preview` + `chrome-devtools`)**: `1440x900` 데스크톱에서 입력 화면 및 `v1`~`v5` 시트 전체, `v5` 시각화 제외 상태, `390x844` 모바일 에뮬레이션(`scrollWidth === 390`, 가로 넘침 0px, 오프스크린 794px 유지, 콘솔 에러·경고 0건)을 실측 및 스크린샷 확인했다.
