import { beforeEach, describe, expect, it } from 'vitest';
import { parseSheetJson } from '../lib/aiClient';
import { buildPdfOutputs, CapturedSheet } from '../lib/exporter';
import { createTextInputItem } from '../lib/preprocess';
import { createSampleReviewDeck } from '../lib/sampleDeck';
import { clearModelConfig, createDefaultModelConfig, isModelConfigReady, loadModelConfig, saveModelConfig } from '../lib/storage';
import { buildThemeConceptSvg, formatDiagramSvgForTheme, sanitizeAndSketchifySvg } from '../lib/svgSketch';
import { DEFAULT_SHEET_THEME, SHEET_THEMES, getSheetThemeMeta } from '../lib/themes';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new TextDecoder('latin1').decode(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error || new Error('Blob read failed'));
    reader.readAsArrayBuffer(blob);
  });
}

describe('handnote-sheet core logic', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
    Object.defineProperty(window, 'sessionStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
  });

  it('guarantees a sketchified SVG diagram even when model omits svg on text-only notes', () => {
    const raw = JSON.stringify({
      title: '네트워크 3방향 핸드셰이크 \u2014 요약',
      resolvedTopic: '',
      takeaway: 'SYN과 ACK 교환으로 연결을 초기화합니다.',
      diagram: { title: '연결 흐름', caption: '요청 응답 단계', svg: '' },
      sections: [
        {
          cue: '1단계 SYN',
          heading: '연결 요청 시작',
          body: '클라이언트가 초기 시퀀스 번호를 담아 보냅니다.',
          points: ['포트 상태 확인'],
        },
        {
          cue: '2~3단계 ACK',
          heading: '응답 및 확정',
          body: '서버와 클라이언트가 상호 확인을 마칩니다.',
          points: ['양방향 채널 준비'],
        },
      ],
    });

    const sheet = parseSheetJson(raw, '텍스트 메모 1', '');
    expect(sheet.topicInferred).toBe(true);
    expect(sheet.resolvedTopic).toBe('자동 정리 주제');
    expect(sheet.title).not.toContain('\u2014');
    expect(sheet.diagram.svg).toContain('<svg');
    expect(sheet.diagram.svg).toContain('<path');
    expect(sheet.diagram.svg).toContain('1단계 SYN');
  });

  it('strips XSS payloads from SVG and converts primitives to hand-drawn paths while keeping text', () => {
    const unsafeSvg = `<svg viewBox="0 0 400 200" xmlns="http://www.w3.org/2000/svg">
      <script>alert("xss")</script>
      <foreignObject width="100" height="50"><body xmlns="http://www.w3.org/1999/xhtml">bad</body></foreignObject>
      <rect x="20" y="30" width="120" height="60" rx="8" fill="#FFFFFF" stroke="#122033" onclick="alert(1)" />
      <line x1="140" y1="60" x2="240" y2="60" stroke="#1B4FD8" />
      <text x="80" y="65" font-size="18">핵심 개념</text>
    </svg>`;

    const result = sanitizeAndSketchifySvg(unsafeSvg);
    expect(result).not.toContain('<script');
    expect(result).not.toContain('foreignObject');
    expect(result).not.toContain('onclick');
    expect(result).not.toContain('<rect');
    expect(result).not.toContain('<line');
    expect(result).toContain('<path');
    expect(result).toContain('핵심 개념');
  });

  it('builds a single merged PDF when mergePdf=true and separate PDFs when mergePdf=false', async () => {
    const captures: CapturedSheet[] = [
      { title: '첫 번째 시트', dataUrl: TINY_PNG_DATA_URL, width: 794, height: 1000 },
      { title: '두 번째 시트', dataUrl: TINY_PNG_DATA_URL, width: 794, height: 1120 },
    ];

    const mergedFiles = buildPdfOutputs(captures, true);
    expect(mergedFiles).toHaveLength(1);
    expect(mergedFiles[0].mimeType).toBe('application/pdf');
    expect(mergedFiles[0].filename).toContain('통합.pdf');
    const mergedText = await readBlobText(mergedFiles[0].blob);
    const mergedPageMatches = mergedText.match(/\/Type\s*\/Page\b(?!s)/g) || [];
    expect(mergedPageMatches).toHaveLength(2);

    const separateFiles = buildPdfOutputs(captures, false);
    expect(separateFiles).toHaveLength(2);
    expect(separateFiles[0].filename).toBe('01_첫_번째_시트.pdf');
    expect(separateFiles[1].filename).toBe('02_두_번째_시트.pdf');
    for (const file of separateFiles) {
      const text = await readBlobText(file.blob);
      const pageMatches = text.match(/\/Type\s*\/Page\b(?!s)/g) || [];
      expect(pageMatches).toHaveLength(1);
    }
  });

  it('wraps text-only memos cleanly and isolates storage between local and session', () => {
    const item = createTextInputItem('캐시 재검증 메모\nIf-None-Match 헤더 확인', 1);
    expect(item.kind).toBe('text');
    expect(item.label).toBe('캐시 재검증 메모');

    const cfg = createDefaultModelConfig('claude');
    cfg.apiKey = 'sk-ant-test-key';
    cfg.persistMode = 'session';
    saveModelConfig(cfg);

    expect(window.localStorage.length).toBe(0);
    expect(loadModelConfig().apiKey).toBe('sk-ant-test-key');

    const cleared = clearModelConfig();
    expect(cleared.apiKey).toBe('');
    expect(loadModelConfig().apiKey).toBe('');
    expect(isModelConfigReady(cleared)).toBe(false);

    const agyCfg = createDefaultModelConfig('sub-agy');
    expect(isModelConfigReady(agyCfg)).toBe(true);
    saveModelConfig(agyCfg);
    const loadedAgy = loadModelConfig();
    expect(loadedAgy.provider).toBe('sub-agy');
    expect(loadedAgy.model).toBe('gemini-4-neon-medium');
    expect(loadedAgy.apiKey).toBe('');

    const claudeSubCfg = createDefaultModelConfig('sub-claude');
    expect(isModelConfigReady(claudeSubCfg)).toBe(true);
    saveModelConfig(claudeSubCfg);
    expect(loadModelConfig().provider).toBe('sub-claude');

    const codexSubCfg = createDefaultModelConfig('sub-codex');
    expect(isModelConfigReady(codexSubCfg)).toBe(true);
    saveModelConfig(codexSubCfg);
    expect(loadModelConfig().provider).toBe('sub-codex');

    // Legacy provider id 'agy' migrates cleanly to 'sub-agy'
    window.localStorage.setItem(
      'handnote_sheet_model_config_v1',
      JSON.stringify({ provider: 'agy', apiKey: '', model: 'gemini-4-neon-medium', baseUrl: '', persistMode: 'local' })
    );
    expect(loadModelConfig().provider).toBe('sub-agy');
    clearModelConfig();
  });

  it('provides all 5 sheet themes with v1 as default and formats SVG per theme safely', () => {
    expect(DEFAULT_SHEET_THEME).toBe('v1');
    expect(SHEET_THEMES.map((t) => t.id)).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
    expect(getSheetThemeMeta('v5').exportBg).toBe('#141821');
    expect(getSheetThemeMeta(undefined).id).toBe('v1');

    const sampleDeck = createSampleReviewDeck();
    expect(sampleDeck).toHaveLength(2);
    expect(sampleDeck[0].theme).toBe('v1');
    expect(sampleDeck[0].data.sections).toHaveLength(3);
    expect(sampleDeck[0].data.diagram.svg).toContain('프롬프트 결합');
    expect(sampleDeck[1].data.diagram.svg).toContain('304 본문 생략');
    expect(sampleDeck[1].data.diagram.svg).toContain('200 새 본문');

    // Empty or sanitized-to-empty SVG must fall back to a concept diagram
    const emptyAfterStrip = formatDiagramSvgForTheme(
      '<svg viewBox="0 0 200 100"><script>alert(1)</script></svg>',
      'v2',
      sampleDeck[0].data
    );
    expect(emptyAfterStrip).toContain('data-auto-concept="true"');
    expect(emptyAfterStrip).toContain('<rect');

    const customSvg = `<svg viewBox="0 0 400 200" xmlns="http://www.w3.org/2000/svg">
      <rect x="20" y="30" width="120" height="60" fill="#FFFFFF" stroke="#122033" />
      <line x1="140" y1="60" x2="240" y2="60" stroke="#1B4FD8" />
      <text x="80" y="65" font-size="18" fill="#122033">구조 비교</text>
    </svg>`;

    // Precision blueprint v2 keeps geometric primitives and crisp tone
    const v2Svg = formatDiagramSvgForTheme(customSvg, 'v2');
    expect(v2Svg).toContain('<rect');
    expect(v2Svg).toContain('#1C252C');

    // Dark slate v5 remaps white/navy colors to chalk/slate tones
    const v5Svg = formatDiagramSvgForTheme(customSvg, 'v5');
    expect(v5Svg).not.toContain('fill="#FFFFFF"');
    expect(v5Svg).toContain('#1A202C');
    expect(v5Svg).toContain('#7CC4FA');

    // Auto-concept diagrams re-render uniquely for every theme
    for (const themeMeta of SHEET_THEMES) {
      const auto = buildThemeConceptSvg(themeMeta.id, sampleDeck[1].data);
      const formatted = formatDiagramSvgForTheme(auto, themeMeta.id, sampleDeck[1].data);
      expect(formatted).toContain('data-auto-concept="true"');
      expect(formatted).toContain('<svg');
    }
  });
});
