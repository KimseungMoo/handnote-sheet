import DOMPurify from 'dompurify';
import { SheetThemeId, SummarySheetData } from '../types';
import { DEFAULT_SHEET_THEME } from './themes';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PRIMITIVE_SELECTOR = 'path, rect, circle, ellipse, line, polyline, polygon, text';

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function jitter(seed: number, salt: number, amplitude = 1.4): number {
  const x = Math.sin(seed * 0.017 + salt * 13.37) * 10000;
  const frac = x - Math.floor(x);
  return Number(((frac * 2 - 1) * amplitude).toFixed(2));
}

function handSegmentPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  salt: number,
  amp = 1.3
): string {
  const mx = (x1 + x2) / 2 + jitter(seed, salt + 1, amp);
  const my = (y1 + y2) / 2 + jitter(seed, salt + 2, amp);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function handRectPaths(
  x: number,
  y: number,
  w: number,
  h: number,
  rx: number,
  seed: number
): { primary: string; secondary: string } {
  const r = Math.min(rx, w / 3, h / 3);
  const makeOutline = (amp: number, shift: number): string => {
    const j = (salt: number) => jitter(seed + shift, salt, amp);
    const x0 = x + j(1);
    const y0 = y + j(2);
    const x1 = x + w + j(3);
    const y1 = y + h + j(4);

    if (r > 1) {
      return [
        `M ${(x0 + r).toFixed(1)} ${y0.toFixed(1)}`,
        `Q ${((x0 + x1) / 2).toFixed(1)} ${(y0 + j(5)).toFixed(1)} ${(x1 - r).toFixed(1)} ${y0.toFixed(1)}`,
        `Q ${x1.toFixed(1)} ${y0.toFixed(1)} ${x1.toFixed(1)} ${(y0 + r).toFixed(1)}`,
        `Q ${(x1 + j(6)).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)} ${x1.toFixed(1)} ${(y1 - r).toFixed(1)}`,
        `Q ${x1.toFixed(1)} ${y1.toFixed(1)} ${(x1 - r).toFixed(1)} ${y1.toFixed(1)}`,
        `Q ${((x0 + x1) / 2).toFixed(1)} ${(y1 + j(7)).toFixed(1)} ${(x0 + r).toFixed(1)} ${y1.toFixed(1)}`,
        `Q ${x0.toFixed(1)} ${y1.toFixed(1)} ${x0.toFixed(1)} ${(y1 - r).toFixed(1)}`,
        `Q ${(x0 + j(8)).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)} ${x0.toFixed(1)} ${(y0 + r).toFixed(1)}`,
        `Q ${x0.toFixed(1)} ${y0.toFixed(1)} ${(x0 + r).toFixed(1)} ${y0.toFixed(1)}`,
        'Z',
      ].join(' ');
    }

    return [
      `M ${x0.toFixed(1)} ${y0.toFixed(1)}`,
      `Q ${((x0 + x1) / 2).toFixed(1)} ${(y0 + j(5)).toFixed(1)} ${x1.toFixed(1)} ${(y0 + j(6)).toFixed(1)}`,
      `Q ${(x1 + j(7)).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)} ${(x1 + j(8)).toFixed(1)} ${y1.toFixed(1)}`,
      `Q ${((x0 + x1) / 2).toFixed(1)} ${(y1 + j(9)).toFixed(1)} ${x0.toFixed(1)} ${(y1 + j(10)).toFixed(1)}`,
      `Q ${(x0 + j(11)).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)} ${x0.toFixed(1)} ${y0.toFixed(1)}`,
      'Z',
    ].join(' ');
  };

  return {
    primary: makeOutline(1.2, 0),
    secondary: makeOutline(1.9, 17),
  };
}

function handEllipsePaths(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number
): { primary: string; secondary: string } {
  const buildLoop = (amp: number, shift: number): string => {
    const pts: Array<[number, number]> = [];
    const steps = 8;
    for (let i = 0; i < steps; i += 1) {
      const angle = (Math.PI * 2 * i) / steps;
      const rxJ = rx + jitter(seed + shift, i * 2 + 1, amp);
      const ryJ = ry + jitter(seed + shift, i * 2 + 2, amp);
      pts.push([cx + Math.cos(angle) * rxJ, cy + Math.sin(angle) * ryJ]);
    }
    const commands: string[] = [];
    for (let i = 0; i < pts.length; i += 1) {
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      const midX = ((curr[0] + next[0]) / 2).toFixed(1);
      const midY = ((curr[1] + next[1]) / 2).toFixed(1);
      if (i === 0) {
        const last = pts[pts.length - 1];
        commands.push(`M ${((last[0] + curr[0]) / 2).toFixed(1)} ${((last[1] + curr[1]) / 2).toFixed(1)}`);
      }
      commands.push(`Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${midX} ${midY}`);
    }
    commands.push('Z');
    return commands.join(' ');
  };

  return {
    primary: buildLoop(1.4, 3),
    secondary: buildLoop(2.1, 29),
  };
}

function parsePoints(pointsAttr: string): Array<[number, number]> {
  const nums = pointsAttr
    .trim()
    .split(/[\s,]+/)
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v));
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pairs.push([nums[i], nums[i + 1]]);
  }
  return pairs;
}

function handPolyPath(points: Array<[number, number]>, close: boolean, seed: number, amp = 1.2): string {
  if (points.length < 2) return '';
  const segs: string[] = [`M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`];
  const limit = close ? points.length : points.length - 1;
  for (let i = 0; i < limit; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const mx = (a[0] + b[0]) / 2 + jitter(seed, i * 3 + 1, amp);
    const my = (a[1] + b[1]) / 2 + jitter(seed, i * 3 + 2, amp);
    segs.push(`Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
  }
  if (close) segs.push('Z');
  return segs.join(' ');
}

function copyPresentationAttrs(source: Element, target: Element, defaults: Record<string, string>): void {
  const attrs = [
    'fill',
    'fill-opacity',
    'stroke',
    'stroke-width',
    'stroke-dasharray',
    'stroke-opacity',
    'opacity',
    'marker-end',
    'marker-start',
    'transform',
  ];
  for (const name of attrs) {
    const val = source.getAttribute(name);
    if (val !== null) {
      target.setAttribute(name, val);
    }
  }
  for (const [key, fallback] of Object.entries(defaults)) {
    if (!target.hasAttribute(key)) {
      target.setAttribute(key, fallback);
    }
  }
  target.setAttribute('stroke-linecap', 'round');
  target.setAttribute('stroke-linejoin', 'round');
}

function isInsideDefs(el: Element): boolean {
  let cur: Element | null = el.parentElement;
  while (cur) {
    const tag = cur.tagName.toLowerCase();
    if (tag === 'defs' || tag === 'marker') return true;
    cur = cur.parentElement;
  }
  return false;
}

function createCompanionStroke(doc: Document, d: string, source: Element): Element {
  const companion = doc.createElementNS(SVG_NS, 'path');
  companion.setAttribute('d', d);
  companion.setAttribute('fill', 'none');
  const stroke = source.getAttribute('stroke') || '#16263E';
  if (stroke === 'none') {
    companion.setAttribute('stroke', 'none');
  } else {
    companion.setAttribute('stroke', stroke);
    companion.setAttribute('stroke-opacity', '0.26');
    companion.setAttribute('stroke-width', '1');
  }
  companion.setAttribute('stroke-linecap', 'round');
  companion.setAttribute('stroke-linejoin', 'round');
  const transform = source.getAttribute('transform');
  if (transform) companion.setAttribute('transform', transform);
  return companion;
}

interface ThemeSvgStyle {
  fontFamily: string;
  sketchPrimitives: boolean;
  inkDefault: string;
  accentDefault: string;
  fillDefault: string;
  colorMap: Record<string, string>;
}

const THEME_SVG_STYLES: Record<SheetThemeId, ThemeSvgStyle> = {
  v1: {
    fontFamily: "'Gaegu', 'Gowun Batang', serif",
    sketchPrimitives: true,
    inkDefault: '#16263E',
    accentDefault: '#C83E2B',
    fillDefault: '#F7F4EC',
    colorMap: {
      '#122033': '#16263E',
      '#1b4fd8': '#C83E2B',
      '#ffffff': '#F7F4EC',
      '#fbfbf9': '#F7F4EC',
      '#eff6ff': '#EEE9DC',
      '#fef9c3': '#F7EFE0',
    },
  },
  v2: {
    fontFamily: "'IBM Plex Mono', 'IBM Plex Sans KR', monospace",
    sketchPrimitives: false,
    inkDefault: '#1C252C',
    accentDefault: '#D9532F',
    fillDefault: '#FFFFFF',
    colorMap: {
      '#122033': '#1C252C',
      '#1b4fd8': '#D9532F',
      '#4a5b70': '#52606A',
      '#fbfbf9': '#F8FAF9',
      '#fef9c3': '#F3F6F4',
      '#eff6ff': '#EDF2EF',
    },
  },
  v3: {
    fontFamily: "'Pretendard', 'Noto Serif KR', sans-serif",
    sketchPrimitives: false,
    inkDefault: '#1E242B',
    accentDefault: '#9B2C2C',
    fillDefault: '#FAF8F5',
    colorMap: {
      '#122033': '#1E242B',
      '#1b4fd8': '#9B2C2C',
      '#4a5b70': '#5E6570',
      '#ffffff': '#FAF8F5',
      '#fbfbf9': '#FAF8F5',
      '#fef9c3': '#F3ECE4',
      '#eff6ff': '#EEF2F6',
    },
  },
  v4: {
    fontFamily: "'Gaegu', 'Pretendard', sans-serif",
    sketchPrimitives: true,
    inkDefault: '#1E293B',
    accentDefault: '#2563EB',
    fillDefault: '#FFFFFF',
    colorMap: {
      '#122033': '#1E293B',
      '#1b4fd8': '#2563EB',
      '#4a5b70': '#475569',
      '#fbfbf9': '#FFFFFF',
      '#fef9c3': '#FEF08A',
      '#eff6ff': '#E0F2FE',
    },
  },
  v5: {
    fontFamily: "'Gaegu', 'Gowun Dodum', sans-serif",
    sketchPrimitives: true,
    inkDefault: '#EEF2F6',
    accentDefault: '#F4CA64',
    fillDefault: '#1A202C',
    colorMap: {
      '#122033': '#EEF2F6',
      '#16263e': '#EEF2F6',
      '#1c252c': '#EEF2F6',
      '#1e242b': '#EEF2F6',
      '#1e293b': '#EEF2F6',
      '#000000': '#EEF2F6',
      '#4a5b70': '#A7B5C8',
      '#546070': '#A7B5C8',
      '#1b4fd8': '#7CC4FA',
      '#2563eb': '#7CC4FA',
      '#c83e2b': '#F4CA64',
      '#d9532f': '#F4CA64',
      '#9b2c2c': '#FB7185',
      '#ffffff': '#1A202C',
      '#fbfbf9': '#1A202C',
      '#f7f4ec': '#1A202C',
      '#f8faf9': '#1A202C',
      '#faf8f5': '#1A202C',
      '#fef9c3': '#292416',
      '#fef08a': '#F4CA64',
      '#eff6ff': '#172638',
      '#e0f2fe': '#172638',
      '#fff7ed': '#2A2218',
    },
  },
};

function remapColor(color: string | null, style: ThemeSvgStyle): string | null {
  if (!color) return null;
  const key = color.trim().toLowerCase();
  if (key === 'none' || key === 'transparent' || key === 'currentcolor') return color;
  return style.colorMap[key] ?? color;
}

function applyColorRemap(el: Element, style: ThemeSvgStyle): void {
  const fill = el.getAttribute('fill');
  if (fill) {
    const mapped = remapColor(fill, style);
    if (mapped) el.setAttribute('fill', mapped);
  }
  const stroke = el.getAttribute('stroke');
  if (stroke) {
    const mapped = remapColor(stroke, style);
    if (mapped) el.setAttribute('stroke', mapped);
  }
}

function sketchifyElement(doc: Document, el: Element, index: number, style: ThemeSvgStyle): void {
  if (isInsideDefs(el)) {
    applyColorRemap(el, style);
    return;
  }

  applyColorRemap(el, style);
  const tag = el.tagName.toLowerCase();
  const seed = hashSeed(`${tag}-${index}-${el.outerHTML.slice(0, 80)}`);

  if (tag === 'text' || tag === 'tspan') {
    if (tag === 'text') {
      el.setAttribute('font-family', style.fontFamily);
      if (!el.getAttribute('fill')) {
        el.setAttribute('fill', style.inkDefault);
      }
      const rawSize = Number(el.getAttribute('font-size'));
      if (!Number.isFinite(rawSize) || rawSize <= 0) {
        el.setAttribute('font-size', '15');
      } else if (rawSize < 11) {
        el.setAttribute('font-size', '11');
      }
    }
    return;
  }

  if (!style.sketchPrimitives) {
    if (tag === 'path' && !el.getAttribute('stroke')) {
      el.setAttribute('stroke', style.inkDefault);
    }
    return;
  }

  if (tag === 'rect') {
    const x = Number(el.getAttribute('x') ?? 0);
    const y = Number(el.getAttribute('y') ?? 0);
    const w = Number(el.getAttribute('width') ?? 0);
    const h = Number(el.getAttribute('height') ?? 0);
    const rx = Number(el.getAttribute('rx') ?? 0);
    if (w <= 0 || h <= 0) return;

    const { primary, secondary } = handRectPaths(x, y, w, h, rx, seed);
    const group = doc.createElementNS(SVG_NS, 'g');
    const mainPath = doc.createElementNS(SVG_NS, 'path');
    mainPath.setAttribute('d', primary);
    copyPresentationAttrs(el, mainPath, {
      fill: style.fillDefault,
      stroke: style.inkDefault,
      'stroke-width': '1.7',
    });
    group.appendChild(mainPath);
    if (mainPath.getAttribute('stroke') !== 'none') {
      group.appendChild(createCompanionStroke(doc, secondary, mainPath));
    }
    el.replaceWith(group);
    return;
  }

  if (tag === 'circle' || tag === 'ellipse') {
    const cx = Number(el.getAttribute('cx') ?? 0);
    const cy = Number(el.getAttribute('cy') ?? 0);
    const rx = tag === 'circle' ? Number(el.getAttribute('r') ?? 0) : Number(el.getAttribute('rx') ?? 0);
    const ry = tag === 'circle' ? rx : Number(el.getAttribute('ry') ?? 0);
    if (rx <= 0 || ry <= 0) return;

    const { primary, secondary } = handEllipsePaths(cx, cy, rx, ry, seed);
    const group = doc.createElementNS(SVG_NS, 'g');
    const mainPath = doc.createElementNS(SVG_NS, 'path');
    mainPath.setAttribute('d', primary);
    copyPresentationAttrs(el, mainPath, {
      fill: style.fillDefault,
      stroke: style.inkDefault,
      'stroke-width': '1.7',
    });
    group.appendChild(mainPath);
    if (mainPath.getAttribute('stroke') !== 'none') {
      group.appendChild(createCompanionStroke(doc, secondary, mainPath));
    }
    el.replaceWith(group);
    return;
  }

  if (tag === 'line') {
    const x1 = Number(el.getAttribute('x1') ?? 0);
    const y1 = Number(el.getAttribute('y1') ?? 0);
    const x2 = Number(el.getAttribute('x2') ?? 0);
    const y2 = Number(el.getAttribute('y2') ?? 0);
    const d = handSegmentPath(x1, y1, x2, y2, seed, 1, 1.4);
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    copyPresentationAttrs(el, path, {
      fill: 'none',
      stroke: style.accentDefault,
      'stroke-width': '1.8',
    });
    el.replaceWith(path);
    return;
  }

  if (tag === 'polygon' || tag === 'polyline') {
    const pts = parsePoints(el.getAttribute('points') ?? '');
    if (pts.length < 2) return;
    const close = tag === 'polygon';
    const d = handPolyPath(pts, close, seed, 1.2);
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    copyPresentationAttrs(el, path, {
      fill: close ? style.fillDefault : 'none',
      stroke: style.inkDefault,
      'stroke-width': '1.7',
    });
    el.replaceWith(path);
  }
}

function shortenLabel(text: string, maxLen = 14): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '핵심 개념';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface ConceptTriplet {
  a: { cue: string; sub: string };
  b: { cue: string; sub: string };
  core: { cue: string; sub: string };
  outcome: { cue: string; sub: string };
  title: string;
}

function extractConceptNodes(sheet?: Pick<SummarySheetData, 'title' | 'sections'>): ConceptTriplet {
  const secs = sheet?.sections ?? [];
  const nodeAt = (idx: number, fallbackCue: string, fallbackSub: string) => {
    const s = secs[idx];
    if (!s) return { cue: fallbackCue, sub: fallbackSub };
    return {
      cue: shortenLabel(s.cue || s.heading || fallbackCue, 12),
      sub: shortenLabel(s.heading || s.body || fallbackSub, 17),
    };
  };

  return {
    a: nodeAt(0, '출발 단서', '기초 조건과 입력 맥락'),
    b: nodeAt(1, '핵심 판단', '원리 대조와 분기 기준'),
    core: nodeAt(2, '통합 구조', '하나의 흐름으로 수렴'),
    outcome: nodeAt(3, '실전 결론', shortenLabel(sheet?.title || '최종 요약 정리', 17)),
    title: shortenLabel(sheet?.title || '핵심 구조 흐름', 22),
  };
}

/**
 * 5가지 시트 시안 각각의 필기 성격(오픈 브래킷, 2-트랙 제도선, 비대칭 대조, 좌표 스케치, 칠판 선화)에 맞춘 기본 개념 도식을 합성합니다.
 */
export function buildThemeConceptSvg(
  theme: SheetThemeId,
  sheet?: Pick<SummarySheetData, 'title' | 'sections'>
): string {
  const n = extractConceptNodes(sheet);

  if (theme === 'v2') {
    return `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg" data-auto-concept="true">
      <defs>
        <marker id="v2-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#1C252C" />
        </marker>
        <marker id="v2-arrow-accent" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#D9532F" />
        </marker>
      </defs>
      <path d="M 16 14 L 26 14 M 21 9 L 21 19 M 654 216 L 664 216 M 659 211 L 659 221" stroke="#9AA5AC" stroke-width="1" />
      <line x1="266" y1="18" x2="266" y2="212" stroke="#D5DDD9" stroke-width="1" stroke-dasharray="3 3" />
      <line x1="20" y1="115" x2="660" y2="115" stroke="#E4EAE7" stroke-width="1" />
      <rect x="24" y="28" width="198" height="68" fill="#FFFFFF" stroke="#1C252C" stroke-width="1.2" />
      <rect x="24" y="28" width="198" height="19" fill="#E6ECE9" stroke="#1C252C" stroke-width="1" />
      <text x="34" y="42" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" fill="#1C252C">[A] TRACK 01</text>
      <text x="34" y="66" font-family="'IBM Plex Sans KR', sans-serif" font-size="14" font-weight="700" fill="#1C252C">${escapeXml(n.a.cue)}</text>
      <text x="34" y="85" font-family="'IBM Plex Sans KR', sans-serif" font-size="11" fill="#52606A">${escapeXml(shortenLabel(n.a.sub, 14))}</text>
      <rect x="24" y="134" width="198" height="68" fill="#FFFFFF" stroke="#1C252C" stroke-width="1.2" />
      <rect x="24" y="134" width="198" height="19" fill="#E6ECE9" stroke="#1C252C" stroke-width="1" />
      <text x="34" y="148" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" fill="#1C252C">[B] TRACK 02</text>
      <text x="34" y="172" font-family="'IBM Plex Sans KR', sans-serif" font-size="14" font-weight="700" fill="#1C252C">${escapeXml(n.b.cue)}</text>
      <text x="34" y="191" font-family="'IBM Plex Sans KR', sans-serif" font-size="11" fill="#52606A">${escapeXml(shortenLabel(n.b.sub, 14))}</text>
      <path d="M 222 62 L 266 62 L 266 100 L 300 100" fill="none" stroke="#1C252C" stroke-width="1.3" marker-end="url(#v2-arrow)" />
      <path d="M 222 168 L 266 168 L 266 130 L 300 130" fill="none" stroke="#D9532F" stroke-width="1.3" stroke-dasharray="4 3" marker-end="url(#v2-arrow-accent)" />
      <rect x="306" y="72" width="154" height="86" fill="#141A1F" stroke="#141A1F" stroke-width="1.2" />
      <text x="318" y="95" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" fill="#D9532F">[C] CONVERGE</text>
      <text x="318" y="120" font-family="'IBM Plex Sans KR', sans-serif" font-size="15" font-weight="700" fill="#FFFFFF">${escapeXml(shortenLabel(n.core.cue, 11))}</text>
      <text x="318" y="142" font-family="'IBM Plex Sans KR', sans-serif" font-size="11" fill="#CBD5E1">${escapeXml(shortenLabel(n.core.sub, 12))}</text>
      <path d="M 460 115 L 498 115" fill="none" stroke="#1C252C" stroke-width="1.4" marker-end="url(#v2-arrow)" />
      <rect x="504" y="77" width="154" height="76" fill="#FFFFFF" stroke="#1C252C" stroke-width="1.2" />
      <rect x="504" y="77" width="4" height="76" fill="#D9532F" />
      <text x="518" y="100" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" fill="#D9532F">[D] RESULT</text>
      <text x="518" y="122" font-family="'IBM Plex Sans KR', sans-serif" font-size="13" font-weight="700" fill="#1C252C">${escapeXml(shortenLabel(n.outcome.cue, 10))}</text>
      <text x="518" y="141" font-family="'IBM Plex Sans KR', sans-serif" font-size="11" fill="#52606A">${escapeXml(shortenLabel(n.outcome.sub, 11))}</text>
    </svg>`;
  }

  if (theme === 'v3') {
    return `<svg viewBox="0 0 540 215" xmlns="http://www.w3.org/2000/svg" data-auto-concept="true">
      <defs>
        <marker id="v3-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 7 4 L 0 7 z" fill="#9B2C2C" />
        </marker>
      </defs>
      <line x1="16" y1="18" x2="524" y2="18" stroke="#E2DCD3" stroke-width="1" />
      <line x1="16" y1="198" x2="524" y2="198" stroke="#E2DCD3" stroke-width="1" />
      <text x="18" y="38" font-family="'Pretendard', sans-serif" font-size="11" font-weight="600" fill="#9B2C2C">PATH I / 첫째 관점</text>
      <text x="18" y="60" font-family="'Noto Serif KR', serif" font-size="15.5" font-weight="700" fill="#1E242B">${escapeXml(shortenLabel(n.a.cue, 12))}</text>
      <text x="18" y="80" font-family="'Pretendard', sans-serif" font-size="11.5" fill="#5E6570">${escapeXml(shortenLabel(n.a.sub, 14))}</text>
      <line x1="18" y1="102" x2="210" y2="102" stroke="#D9D1C5" stroke-width="1" stroke-dasharray="2 3" />
      <text x="18" y="126" font-family="'Pretendard', sans-serif" font-size="11" font-weight="600" fill="#5E6570">PATH II / 대비 맥락</text>
      <text x="18" y="148" font-family="'Noto Serif KR', serif" font-size="15.5" font-weight="700" fill="#1E242B">${escapeXml(shortenLabel(n.b.cue, 12))}</text>
      <text x="18" y="168" font-family="'Pretendard', sans-serif" font-size="11.5" fill="#5E6570">${escapeXml(shortenLabel(n.b.sub, 14))}</text>
      <path d="M 222 58 C 266 58, 266 98, 308 104" fill="none" stroke="#1E242B" stroke-width="1.4" marker-end="url(#v3-arrow)" />
      <path d="M 222 146 C 266 146, 266 112, 308 108" fill="none" stroke="#9B2C2C" stroke-width="1.4" marker-end="url(#v3-arrow)" />
      <line x1="322" y1="44" x2="322" y2="172" stroke="#9B2C2C" stroke-width="2" />
      <text x="336" y="64" font-family="'Pretendard', sans-serif" font-size="11" font-weight="600" fill="#9B2C2C">SYNTHESIS / 핵심 수렴</text>
      <text x="336" y="92" font-family="'Noto Serif KR', serif" font-size="16.5" font-weight="700" fill="#1E242B">${escapeXml(shortenLabel(n.core.cue, 12))}</text>
      <text x="336" y="114" font-family="'Pretendard', sans-serif" font-size="12" fill="#4B5563">${escapeXml(shortenLabel(n.core.sub, 15))}</text>
      <line x1="336" y1="136" x2="520" y2="136" stroke="#E2DCD3" stroke-width="1" />
      <text x="336" y="158" font-family="'Pretendard', sans-serif" font-size="13" font-weight="600" fill="#1E242B">${escapeXml(shortenLabel(n.outcome.cue, 12))}</text>
      <text x="336" y="177" font-family="'Pretendard', sans-serif" font-size="11.5" fill="#5E6570">${escapeXml(shortenLabel(n.outcome.sub, 15))}</text>
    </svg>`;
  }

  if (theme === 'v4') {
    return `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg" data-auto-concept="true">
      <defs>
        <marker id="v4-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 1 1 L 9 5 L 1 9 z" fill="#2563EB" />
        </marker>
      </defs>
      <path d="M 52 184 L 52 38 M 52 184 L 246 184" fill="none" stroke="#1E293B" stroke-width="2.2" stroke-linecap="round" />
      <path d="M 47 46 L 52 36 L 57 46 M 238 179 L 248 184 L 238 189" fill="none" stroke="#1E293B" stroke-width="2" stroke-linecap="round" />
      <circle cx="108" cy="134" r="18" fill="#FEF08A" fill-opacity="0.78" stroke="none" />
      <circle cx="108" cy="134" r="5" fill="#1E293B" />
      <text x="108" y="166" text-anchor="middle" font-family="'Gaegu', sans-serif" font-size="16" font-weight="700" fill="#1E293B">${escapeXml(n.a.cue)}</text>
      <text x="192" y="52" text-anchor="middle" font-family="'Gaegu', sans-serif" font-size="16" font-weight="700" fill="#1E293B">${escapeXml(n.b.cue)}</text>
      <circle cx="192" cy="82" r="18" fill="#BAE6FD" fill-opacity="0.82" stroke="none" />
      <circle cx="192" cy="82" r="5" fill="#2563EB" />
      <path d="M 122 130 Q 160 114 178 92" fill="none" stroke="#1E293B" stroke-width="1.6" stroke-dasharray="4 4" />
      <path d="M 278 24 L 278 206" fill="none" stroke="#E11D48" stroke-width="1.8" stroke-dasharray="6 5" />
      <path d="M 269 102 L 287 118 M 287 102 L 269 118" fill="none" stroke="#E11D48" stroke-width="2" stroke-linecap="round" />
      <path d="M 328 60 Q 416 54 508 61" fill="none" stroke="#FEF08A" stroke-width="18" stroke-linecap="round" />
      <text x="418" y="65" text-anchor="middle" font-family="'Gaegu', sans-serif" font-size="22" font-weight="700" fill="#1E293B">${escapeXml(n.core.cue)}</text>
      <text x="418" y="92" text-anchor="middle" font-family="'Pretendard', sans-serif" font-size="12" fill="#475569">${escapeXml(shortenLabel(n.core.sub, 16))}</text>
      <path d="M 418 102 Q 438 118 442 128" fill="none" stroke="#2563EB" stroke-width="2.2" marker-end="url(#v4-arrow)" />
      <path d="M 326 138 Q 486 132 642 138 Q 646 170 641 200 Q 484 205 326 198 Q 322 168 326 138 Z" fill="#FFF1F2" stroke="#1E293B" stroke-width="1.8" />
      <text x="484" y="164" text-anchor="middle" font-family="'Gaegu', sans-serif" font-size="19" font-weight="700" fill="#E11D48">${escapeXml(n.outcome.cue)}</text>
      <text x="484" y="186" text-anchor="middle" font-family="'Pretendard', sans-serif" font-size="12" fill="#334155">${escapeXml(shortenLabel(n.outcome.sub, 16))}</text>
    </svg>`;
  }

  if (theme === 'v5') {
    return `<svg viewBox="0 0 420 290" xmlns="http://www.w3.org/2000/svg" data-auto-concept="true">
      <defs>
        <marker id="v5-sky" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 1 2 L 8 5 L 1 8" fill="none" stroke="#7CC4FA" stroke-width="1.8" stroke-linecap="round" />
        </marker>
        <marker id="v5-gold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 1 2 L 8 5 L 1 8" fill="none" stroke="#F4CA64" stroke-width="1.8" stroke-linecap="round" />
        </marker>
      </defs>
      <path d="M 22 22 Q 103 17 184 22 Q 187 44 184 66 Q 103 70 22 66 Q 19 44 22 22 Z" fill="none" stroke="#EEF2F6" stroke-width="1.8" stroke-linecap="round" />
      <text x="103" y="49" text-anchor="middle" font-family="'Gowun Dodum', sans-serif" font-size="13.5" fill="#FFFFFF">1. ${escapeXml(shortenLabel(n.a.cue, 11))}</text>
      <line x1="103" y1="70" x2="103" y2="118" stroke="#7CC4FA" stroke-width="2" marker-end="url(#v5-sky)" />
      <text x="114" y="98" font-family="'Gaegu', cursive" font-size="14.5" fill="#7CC4FA">${escapeXml(shortenLabel(n.a.sub, 9))}</text>
      <ellipse cx="322" cy="106" rx="82" ry="34" fill="none" stroke="#7CC4FA" stroke-width="1.8" />
      <text x="322" y="102" text-anchor="middle" font-family="'Gowun Dodum', sans-serif" font-size="13.5" fill="#7CC4FA">${escapeXml(shortenLabel(n.b.cue, 10))}</text>
      <text x="322" y="122" text-anchor="middle" font-family="'Gaegu', cursive" font-size="14.5" fill="#DCE3EC">${escapeXml(shortenLabel(n.b.sub, 11))}</text>
      <path d="M 244 126 Q 218 148 196 154" fill="none" stroke="#F4CA64" stroke-width="2" stroke-dasharray="5 3" marker-end="url(#v5-gold)" />
      <path d="M 18 126 L 188 124 L 190 192 L 16 194 Z" fill="none" stroke="#F4CA64" stroke-width="2" stroke-linejoin="round" />
      <text x="103" y="153" text-anchor="middle" font-family="'Gowun Dodum', sans-serif" font-size="13.5" fill="#F4CA64">2. ${escapeXml(shortenLabel(n.core.cue, 11))}</text>
      <text x="103" y="176" text-anchor="middle" font-family="'Gaegu', cursive" font-size="14.5" fill="#EEF2F6">${escapeXml(shortenLabel(n.core.sub, 11))}</text>
      <line x1="103" y1="196" x2="103" y2="226" stroke="#7CC4FA" stroke-width="2" marker-end="url(#v5-sky)" />
      <path d="M 20 242 C 56 228, 170 230, 190 252 C 202 272, 154 286, 86 282 C 28 280, 10 260, 24 238" fill="none" stroke="#7CC4FA" stroke-width="2" stroke-linecap="round" />
      <text x="105" y="262" text-anchor="middle" font-family="'Gowun Dodum', sans-serif" font-size="13.5" fill="#FFFFFF">3. ${escapeXml(shortenLabel(n.outcome.cue, 11))}</text>
      <text x="316" y="252" text-anchor="middle" font-family="'Gaegu', cursive" font-size="17" fill="#F4CA64">핵심 결론</text>
      <text x="316" y="274" text-anchor="middle" font-family="'Gaegu', cursive" font-size="14.5" fill="#DCE3EC">${escapeXml(shortenLabel(n.outcome.sub, 12))}</text>
    </svg>`;
  }

  // Default: v1 만년필 연구 노트 (open brackets, ink arcs, oval vermilion callout)
  return `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg" data-auto-concept="true">
    <defs>
      <marker id="v1-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 1 1 L 9 5 L 1 9 z" fill="#16263E" />
      </marker>
      <marker id="v1-vermilion" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 1 1 L 9 5 L 1 9 z" fill="#C83E2B" />
      </marker>
    </defs>
    <path d="M 48 40 L 32 40 L 32 190 L 48 190" fill="none" stroke="#16263E" stroke-width="1.8" stroke-linecap="round" />
    <text x="50" y="64" font-family="'Gaegu', serif" font-size="19" font-weight="700" fill="#16263E">01. ${escapeXml(shortenLabel(n.a.cue, 11))}</text>
    <text x="50" y="86" font-family="'Gowun Batang', serif" font-size="12.5" fill="#4E5B6E">${escapeXml(shortenLabel(n.a.sub, 14))}</text>
    <path d="M 50 94 Q 128 97 206 93" fill="none" stroke="#D8D0C0" stroke-width="1.3" />
    <text x="50" y="148" font-family="'Gaegu', serif" font-size="19" font-weight="700" fill="#16263E">02. ${escapeXml(shortenLabel(n.b.cue, 11))}</text>
    <text x="50" y="170" font-family="'Gowun Batang', serif" font-size="12.5" fill="#4E5B6E">${escapeXml(shortenLabel(n.b.sub, 14))}</text>
    <path d="M 218 72 Q 248 76 270 98" fill="none" stroke="#16263E" stroke-width="1.8" stroke-linecap="round" marker-end="url(#v1-ink)" />
    <path d="M 218 156 Q 248 150 270 126" fill="none" stroke="#C83E2B" stroke-width="1.8" stroke-linecap="round" marker-end="url(#v1-vermilion)" />
    <path d="M 278 112 C 278 62, 462 60, 464 112 C 466 164, 278 162, 278 112 Z" fill="#FBF8F0" stroke="#C83E2B" stroke-width="2" stroke-linecap="round" />
    <path d="M 284 115 C 288 70, 456 69, 458 115" fill="none" stroke="#C83E2B" stroke-opacity="0.32" stroke-width="1.2" />
    <text x="371" y="106" text-anchor="middle" font-family="'Gaegu', serif" font-size="18.5" font-weight="700" fill="#C83E2B">${escapeXml(shortenLabel(n.core.cue, 11))}</text>
    <text x="371" y="129" text-anchor="middle" font-family="'Gowun Batang', serif" font-size="11.5" fill="#4E5B6E">${escapeXml(shortenLabel(n.core.sub, 13))}</text>
    <path d="M 470 112 Q 492 108 510 112" fill="none" stroke="#16263E" stroke-width="1.8" marker-end="url(#v1-ink)" />
    <path d="M 520 68 L 520 158" fill="none" stroke="#C83E2B" stroke-width="2.2" stroke-linecap="round" />
    <text x="532" y="102" font-family="'Gaegu', serif" font-size="19" font-weight="700" fill="#16263E">${escapeXml(shortenLabel(n.outcome.cue, 10))}</text>
    <path d="M 532 111 Q 596 115 656 110" fill="none" stroke="#C83E2B" stroke-width="1.6" />
    <text x="532" y="134" font-family="'Gowun Batang', serif" font-size="12" fill="#4E5B6E">${escapeXml(shortenLabel(n.outcome.sub, 12))}</text>
  </svg>`;
}

/**
 * 하위 호환성을 유지하는 기본(v1) 개념 도식 합성 함수입니다.
 */
export function buildFallbackConceptSvg(
  sheet?: Pick<SummarySheetData, 'title' | 'sections'>
): string {
  return buildThemeConceptSvg(DEFAULT_SHEET_THEME, sheet);
}

/**
 * 외부 또는 모델 SVG에서 XSS 위험 태그·속성을 제거한 깨끗한 SVG 문자열만 반환합니다.
 */
export function sanitizeSvgMarkup(markup: string): string {
  return DOMPurify.sanitize(markup, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'defs', 'marker'],
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'image', 'style'],
    FORBID_ATTR: ['onload', 'onclick', 'onerror', 'onmouseover', 'onfocus', 'href', 'xlink:href'],
  });
}

/**
 * 살균된 SVG 안에 실제 본문 도형이나 텍스트가 하나 이상 들어 있는지 확인합니다.
 */
export function hasDrawableSvgPrimitives(sanitizedSvg: string): boolean {
  const trimmed = (sanitizedSvg || '').trim();
  if (!trimmed.includes('<svg')) return false;
  if (typeof DOMParser === 'undefined') {
    return /<(path|rect|circle|ellipse|line|polyline|polygon|text)\b/i.test(trimmed);
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl || doc.querySelector('parsererror')) return false;
  return Array.from(svgEl.querySelectorAll(PRIMITIVE_SELECTOR)).some((el) => !isInsideDefs(el));
}

/**
 * 선택된 시트 시안(v1~v5)에 맞춰 SVG 도식을 살균하고 팔레트·선화 스타일을 변환합니다.
 */
export function formatDiagramSvgForTheme(
  rawSvg: string,
  theme: SheetThemeId = DEFAULT_SHEET_THEME,
  fallbackSheet?: Pick<SummarySheetData, 'title' | 'sections'>
): string {
  const trimmed = (rawSvg || '').trim();
  const isAutoConcept = trimmed.includes('data-auto-concept="true"');

  if (!trimmed.includes('<svg') || isAutoConcept) {
    return buildThemeConceptSvg(theme, fallbackSheet);
  }

  const sanitized = sanitizeSvgMarkup(trimmed);
  if (!sanitized.includes('<svg')) {
    return buildThemeConceptSvg(theme, fallbackSheet);
  }

  if (typeof DOMParser === 'undefined') {
    return hasDrawableSvgPrimitives(sanitized)
      ? sanitized
      : buildThemeConceptSvg(theme, fallbackSheet);
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitized, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl || doc.querySelector('parsererror')) {
    return buildThemeConceptSvg(theme, fallbackSheet);
  }

  const elements = Array.from(svgEl.querySelectorAll(PRIMITIVE_SELECTOR));
  const hasVisiblePrimitives = elements.some((el) => !isInsideDefs(el));
  if (!hasVisiblePrimitives) {
    return buildThemeConceptSvg(theme, fallbackSheet);
  }

  if (!svgEl.getAttribute('viewBox')) {
    svgEl.setAttribute('viewBox', '0 0 680 230');
  }
  svgEl.removeAttribute('width');
  svgEl.removeAttribute('height');
  svgEl.setAttribute('role', 'img');

  const style = THEME_SVG_STYLES[theme] ?? THEME_SVG_STYLES[DEFAULT_SHEET_THEME];
  elements.forEach((el, index) => {
    sketchifyElement(doc, el, index, style);
  });

  return new XMLSerializer().serializeToString(svgEl);
}

/**
 * 모델이 생성한 SVG를 XSS 방어 살균한 뒤 손그림풍 이중 펜선 벡터 도식으로 변환합니다.
 */
export function sanitizeAndSketchifySvg(
  rawSvg: string,
  fallbackSheet?: Pick<SummarySheetData, 'title' | 'sections'>
): string {
  const trimmed = (rawSvg || '').trim();
  if (!trimmed.includes('<svg')) {
    return formatDiagramSvgForTheme(buildThemeConceptSvg('v1', fallbackSheet), 'v1', fallbackSheet);
  }
  return formatDiagramSvgForTheme(trimmed, 'v1', fallbackSheet);
}
