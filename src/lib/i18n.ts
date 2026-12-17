import { ProviderId, SheetThemeId, SheetThemeMeta } from '../types';
import { getSheetThemeMeta, SHEET_THEMES } from './themes';

export type Locale = 'ko' | 'en';

const LOCALE_STORAGE_KEY = 'handnote_sheet_locale_v1';

export function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'ko';
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('lang')?.toLowerCase();
    if (q === 'en' || q === 'ko') return q;
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'ko') return saved;
  } catch {
    // Ignore storage/URL errors
  }
  const navLang = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'ko';
  return navLang.startsWith('ko') ? 'ko' : 'en';
}

export function saveLocale(locale: Locale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors
  }
}

const EN_THEME_OVERRIDES: Record<
  SheetThemeId,
  Pick<SheetThemeMeta, 'badge' | 'name' | 'shortLabel' | 'summary'>
> = {
  v1: {
    badge: 'Layout 1',
    name: 'Fountain Pen Research Notes',
    shortLabel: 'Fountain Pen',
    summary: 'Warm paper stock, left cue margin, calm study-note layout.',
  },
  v2: {
    badge: 'Layout 2',
    name: 'Blueprint Architecture Sheet',
    shortLabel: 'Blueprint',
    summary: 'Drafting grid with numbered pins for structured comparisons.',
  },
  v3: {
    badge: 'Layout 3',
    name: 'Editorial Book Spread',
    shortLabel: 'Book Spread',
    summary: 'Magazine-style columns with crisp reading typography.',
  },
  v4: {
    badge: 'Layout 4',
    name: 'Highlighter Sketchnote',
    shortLabel: 'Sketchnote',
    summary: 'Highlighted key terms paired with hand-drawn diagram accents.',
  },
  v5: {
    badge: 'Layout 5',
    name: 'iPad Dark Slate',
    shortLabel: 'Dark Slate',
    summary: 'Low-glare dark slate surface tuned for evening review on iPad.',
  },
};

export function getLocalizedThemeMeta(theme: SheetThemeId | undefined, locale: Locale): SheetThemeMeta {
  const base = getSheetThemeMeta(theme);
  if (locale === 'ko') return base;
  return { ...base, ...EN_THEME_OVERRIDES[base.id] };
}

export function getLocalizedThemes(locale: Locale): SheetThemeMeta[] {
  return SHEET_THEMES.map((t) => getLocalizedThemeMeta(t.id, locale));
}

export const EN_PROVIDER_NOTES: Record<ProviderId, string> = {
  'sub-agy': 'Calls Gemini and Claude subscription models via the Antigravity CLI (agy) logged in on the local server.',
  'sub-claude': 'Calls Claude subscription models via the Claude Code CLI (claude) logged in on the local server.',
  'sub-codex': 'Calls ChatGPT subscription models (with native image input) via the Codex CLI (codex) on the local server.',
  gemini: 'Supports direct browser CORS with strong handwriting OCR and balanced cost.',
  claude: 'Direct browser access enabled without a proxy; produces clean prose and SVG layouts.',
  openai: 'Works with OpenAI or compatible HTTPS endpoints such as OpenRouter.',
};

export const EN_PROVIDER_SHORT_LABELS: Record<ProviderId, string> = {
  'sub-agy': 'Antigravity',
  'sub-claude': 'Claude',
  'sub-codex': 'Codex',
  gemini: 'Google Gemini',
  claude: 'Anthropic Claude',
  openai: 'OpenAI-Compatible',
};
