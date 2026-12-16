import { SheetThemeId, SheetThemeMeta } from '../types';

export const DEFAULT_SHEET_THEME: SheetThemeId = 'v1';

export const SHEET_THEMES: readonly SheetThemeMeta[] = [
  {
    id: 'v1',
    badge: '시안 1',
    name: '만년필 연구 노트',
    shortLabel: '만년필 노트',
    summary: '20px 모눈 종이 위에 잉크 펜선 도식과 주황 밑줄·여백 메모를 얹은 기본 양식',
    exportBg: '#F7F4EC',
  },
  {
    id: 'v2',
    badge: '시안 2',
    name: '제도판 아키텍처 시트',
    shortLabel: '제도판 설계',
    summary: '노출된 1px 헤어라인 프레임과 고정폭 인덱스로 구획한 엔지니어링 시트',
    exportBg: '#F8FAF9',
  },
  {
    id: 'v3',
    badge: '시안 3',
    name: '에디토리얼 북 스프레드',
    shortLabel: '북 스프레드',
    summary: '35:65 비대칭 단행본 판면과 인용 룰로 정돈한 출판형 요약 시트',
    exportBg: '#FAF8F5',
  },
  {
    id: 'v4',
    badge: '시안 4',
    name: '형광펜 스터디 스케치노트',
    shortLabel: '형광펜 스케치',
    summary: '라임·하늘·산호 마커와 손글씨 콜아웃으로 흐름을 짚어 주는 학습 시트',
    exportBg: '#FFFFFF',
  },
  {
    id: 'v5',
    badge: '시안 5',
    name: '아이패드 다크 슬레이트',
    shortLabel: '다크 슬레이트',
    summary: '무광 다크 도트 격자 위에 분필 톤 선화와 금빛 체크 포인트를 얹은 시트',
    exportBg: '#141821',
  },
] as const;

export function getSheetThemeMeta(themeId?: SheetThemeId): SheetThemeMeta {
  return SHEET_THEMES.find((item) => item.id === themeId) ?? SHEET_THEMES[0];
}
