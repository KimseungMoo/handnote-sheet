import { jsPDF } from 'jspdf';
import { domToPng } from 'modern-screenshot';

export interface CapturedSheet {
  title: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface GeneratedExportFile {
  filename: string;
  blob: Blob;
  mimeType: string;
}

export function sanitizeFilename(rawTitle: string, fallback = '요약노트'): string {
  const cleaned = rawTitle
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 48);
  return cleaned || fallback;
}

/**
 * 요약 시트 DOM 요소를 정식 노트 폭(794px) 기준으로 고해상도 PNG 데이터 URL로 캡처합니다.
 */
export async function captureSheetDataUrl(sheetElement: HTMLElement): Promise<CapturedSheet> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = sheetElement.offsetWidth || 794;
  const height = sheetElement.offsetHeight || 1120;
  const explicitBg = sheetElement.getAttribute('data-export-bg');
  const computedBg =
    typeof window !== 'undefined' ? window.getComputedStyle(sheetElement).backgroundColor : '';
  const backgroundColor =
    explicitBg ||
    (computedBg && computedBg !== 'rgba(0, 0, 0, 0)' && computedBg !== 'transparent'
      ? computedBg
      : '#F7F4EC');

  const dataUrl = await domToPng(sheetElement, {
    scale: 2,
    backgroundColor,
    width,
    height,
  });

  const title = sheetElement.getAttribute('data-sheet-title') || '요약노트';
  return {
    title,
    dataUrl,
    width,
    height,
  };
}

/**
 * 캡처된 시트들을 통합 여부(mergePdf)에 따라 1개의 다중 페이지 PDF 또는 시트별 개별 PDF로 생성합니다.
 */
export function buildPdfOutputs(
  captures: CapturedSheet[],
  mergePdf: boolean
): GeneratedExportFile[] {
  if (captures.length === 0) {
    return [];
  }

  const pageWidthMm = 210;

  const createDocForCapture = (capture: CapturedSheet): jsPDF => {
    const aspect = capture.height / Math.max(1, capture.width);
    const pageHeightMm = Math.max(120, Math.round(pageWidthMm * aspect * 10) / 10);
    const orientation = pageWidthMm > pageHeightMm ? 'landscape' : 'portrait';
    const doc = new jsPDF({
      orientation,
      unit: 'mm',
      format: [pageWidthMm, pageHeightMm],
      compress: true,
    });
    doc.addImage(capture.dataUrl, 'PNG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
    return doc;
  };

  if (mergePdf) {
    const first = captures[0];
    const mergedDoc = createDocForCapture(first);

    for (let i = 1; i < captures.length; i += 1) {
      const cap = captures[i];
      const aspect = cap.height / Math.max(1, cap.width);
      const pageHeightMm = Math.max(120, Math.round(pageWidthMm * aspect * 10) / 10);
      const orientation = pageWidthMm > pageHeightMm ? 'landscape' : 'portrait';
      mergedDoc.addPage([pageWidthMm, pageHeightMm], orientation);
      mergedDoc.addImage(cap.dataUrl, 'PNG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
    }

    const baseName =
      captures.length === 1
        ? `${sanitizeFilename(first.title)}.pdf`
        : `${sanitizeFilename(first.title)}_외_${captures.length - 1}건_통합.pdf`;

    return [
      {
        filename: baseName,
        blob: mergedDoc.output('blob'),
        mimeType: 'application/pdf',
      },
    ];
  }

  return captures.map((cap, index) => {
    const doc = createDocForCapture(cap);
    const prefix = captures.length > 1 ? `${String(index + 1).padStart(2, '0')}_` : '';
    return {
      filename: `${prefix}${sanitizeFilename(cap.title)}.pdf`,
      blob: doc.output('blob'),
      mimeType: 'application/pdf',
    };
  });
}

export function dataUrlToPngBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function buildPngOutputs(captures: CapturedSheet[]): GeneratedExportFile[] {
  return captures.map((cap, index) => {
    const prefix = captures.length > 1 ? `${String(index + 1).padStart(2, '0')}_` : '';
    return {
      filename: `${prefix}${sanitizeFilename(cap.title)}.png`,
      blob: dataUrlToPngBlob(cap.dataUrl),
      mimeType: 'image/png',
    };
  });
}

function downloadBlob(file: GeneratedExportFile): void {
  const url = URL.createObjectURL(file.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canUseNativeFileShare(files: GeneratedExportFile[]): boolean {
  if (files.length === 0 || typeof navigator === 'undefined') return false;
  const isTouchApple =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isTouchApple || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  const shareFiles = files.map((f) => new File([f.blob], f.filename, { type: f.mimeType }));
  return navigator.canShare({ files: shareFiles });
}

/**
 * 사용자의 새로운 탭/클릭 제스처 안에서 iOS/iPadOS 공유 시트를 즉시 호출합니다.
 */
export async function shareExportFiles(files: GeneratedExportFile[]): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canUseNativeFileShare(files)) {
    return 'unsupported';
  }
  const shareFiles = files.map((f) => new File([f.blob], f.filename, { type: f.mimeType }));
  try {
    await navigator.share({
      files: shareFiles,
      title: files.length === 1 ? files[0].filename : '필기결 요약 노트',
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

/**
 * 생성된 파일을 브라우저 다운로드로 저장합니다.
 */
export async function deliverExportFiles(files: GeneratedExportFile[]): Promise<'shared' | 'downloaded'> {
  if (files.length === 0) return 'downloaded';

  for (let i = 0; i < files.length; i += 1) {
    if (i > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, 180));
    }
    downloadBlob(files[i]);
  }
  return 'downloaded';
}
