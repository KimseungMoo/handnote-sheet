import DOMPurify from 'dompurify';
import { SummarySheetData } from '../types';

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
  const stroke = source.getAttribute('stroke') || '#122033';
  if (stroke === 'none') {
    companion.setAttribute('stroke', 'none');
  } else {
    companion.setAttribute('stroke', stroke);
    companion.setAttribute('stroke-opacity', '0.28');
    companion.setAttribute('stroke-width', '1');
  }
  companion.setAttribute('stroke-linecap', 'round');
  companion.setAttribute('stroke-linejoin', 'round');
  const transform = source.getAttribute('transform');
  if (transform) companion.setAttribute('transform', transform);
  return companion;
}

function sketchifyElement(doc: Document, el: Element, index: number): void {
  if (isInsideDefs(el)) return;
  const tag = el.tagName.toLowerCase();
  const seed = hashSeed(`${tag}-${index}-${el.outerHTML.slice(0, 80)}`);

  if (tag === 'text' || tag === 'tspan') {
    if (tag === 'text') {
      el.setAttribute('font-family', "'Nanum Pen Script', 'Gowun Dodum', sans-serif");
      if (!el.getAttribute('fill')) {
        el.setAttribute('fill', '#122033');
      }
      const rawSize = Number(el.getAttribute('font-size'));
      if (!Number.isFinite(rawSize) || rawSize < 15) {
        el.setAttribute('font-size', '17');
      }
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
      fill: '#FFFFFF',
      stroke: '#122033',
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
      fill: '#FFFFFF',
      stroke: '#122033',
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
      stroke: '#1B4FD8',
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
      fill: close ? '#FFFFFF' : 'none',
      stroke: '#122033',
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

/**
 * 원본에 그림이 없거나 모델이 도식을 누락했을 때 시트 구조를 바탕으로 손그림풍 흐름도를 합성합니다.
 */
export function buildFallbackConceptSvg(
  sheet?: Pick<SummarySheetData, 'title' | 'sections'>
): string {
  const rawNodes =
    sheet?.sections && sheet.sections.length > 0
      ? sheet.sections.slice(0, 4).map((sec) => ({
          cue: shortenLabel(sec.cue || sec.heading, 11),
          sub: shortenLabel(sec.heading || sec.body, 15),
        }))
      : [
          { cue: '핵심 질문', sub: shortenLabel(sheet?.title || '주제 파악', 15) },
          { cue: '구조 정리', sub: '핵심 원리와 연결' },
          { cue: '실전 적용', sub: '요약 및 복습 포인트' },
        ];

  const count = rawNodes.length;
  const totalWidth = 680;
  const boxWidth = count >= 4 ? 136 : count === 3 ? 176 : 230;
  const gap = count >= 4 ? 26 : count === 3 ? 38 : 64;
  const startX = Math.max(18, Math.round((totalWidth - (boxWidth * count + gap * (count - 1))) / 2));

  const itemsSvg = rawNodes
    .map((node, idx) => {
      const x = startX + idx * (boxWidth + gap);
      const y = 62;
      const h = 104;
      const cx = x + boxWidth / 2;
      const fill = idx === 0 ? '#FEF9C3' : idx === count - 1 ? '#EFF6FF' : '#FFFFFF';
      const arrow =
        idx < count - 1
          ? `<line x1="${x + boxWidth + 3}" y1="${y + h / 2}" x2="${x + boxWidth + gap - 5}" y2="${y + h / 2}" stroke="#1B4FD8" stroke-width="2" marker-end="url(#sketch-arrow)" />`
          : '';
      return `
        <rect x="${x}" y="${y}" width="${boxWidth}" height="${h}" rx="10" fill="${fill}" stroke="#122033" stroke-width="1.8" />
        <text x="${cx}" y="${y + 42}" text-anchor="middle" font-size="20" font-weight="700" fill="#122033">${escapeXml(node.cue)}</text>
        <text x="${cx}" y="${y + 72}" text-anchor="middle" font-size="16" fill="#4A5B70">${escapeXml(node.sub)}</text>
        ${arrow}
      `;
    })
    .join('\n');

  const centerTitle = escapeXml(shortenLabel(sheet?.title || '핵심 개념 흐름', 26));

  return `<svg viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <marker id="sketch-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 1 1 L 9 5 L 1 9 z" fill="#1B4FD8" />
      </marker>
    </defs>
    <path d="M 185 33 Q 340 27 495 32" stroke="#FEF08A" stroke-width="14" stroke-linecap="round" fill="none" />
    <text x="340" y="37" text-anchor="middle" font-size="22" font-weight="700" fill="#122033">${centerTitle}</text>
    ${itemsSvg}
  </svg>`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSvgMarkup(markup: string): string {
  return DOMPurify.sanitize(markup, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'defs', 'marker'],
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'image', 'style'],
    FORBID_ATTR: ['onload', 'onclick', 'onerror', 'onmouseover', 'onfocus', 'href', 'xlink:href'],
  });
}

/**
 * 모델이 생성한 SVG를 XSS 방어 살균한 뒤 손그림풍 이중 펜선 벡터 도식으로 변환합니다.
 */
export function sanitizeAndSketchifySvg(
  rawSvg: string,
  fallbackSheet?: Pick<SummarySheetData, 'title' | 'sections'>
): string {
  const trimmed = (rawSvg || '').trim();
  const initialMarkup = trimmed.includes('<svg') ? trimmed : buildFallbackConceptSvg(fallbackSheet);

  let clean = sanitizeSvgMarkup(initialMarkup);
  const parser = new DOMParser();
  let doc = parser.parseFromString(clean, 'image/svg+xml');
  let svgEl = doc.querySelector('svg');
  const hasError = doc.querySelector('parsererror') !== null;
  const primitiveCount = svgEl ? svgEl.querySelectorAll(PRIMITIVE_SELECTOR).length : 0;

  if (!svgEl || hasError || primitiveCount === 0) {
    clean = sanitizeSvgMarkup(buildFallbackConceptSvg(fallbackSheet));
    doc = parser.parseFromString(clean, 'image/svg+xml');
    svgEl = doc.querySelector('svg');
  }

  if (!svgEl) {
    return '';
  }

  if (!svgEl.getAttribute('viewBox')) {
    const w = Number(svgEl.getAttribute('width')) || 680;
    const h = Number(svgEl.getAttribute('height')) || 240;
    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  svgEl.setAttribute('width', '100%');
  svgEl.removeAttribute('height');
  svgEl.setAttribute('class', 'sketch-diagram-svg');
  svgEl.setAttribute('role', 'img');

  const elements = Array.from(svgEl.querySelectorAll(PRIMITIVE_SELECTOR));
  elements.forEach((el, index) => {
    sketchifyElement(doc, el, index);
  });

  return new XMLSerializer().serializeToString(svgEl);
}
