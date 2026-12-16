import { InputNoteItem } from '../types';

const MAX_LONG_EDGE = 1800;
const JPEG_QUALITY = 0.86;

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'));
    img.src = src;
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(blob);
  });
}

async function compressImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const scale = Math.min(1, MAX_LONG_EDGE / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return readBlobAsDataUrl(file);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function renderPdfToItems(file: File): Promise<InputNoteItem[]> {
  const pdfjsLib = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const items: InputNoteItem[] = [];

  for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
    const page = await pdf.getPage(pageNo);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2, MAX_LONG_EDGE / Math.max(baseViewport.width || 1, baseViewport.height || 1));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('PDF 페이지 캔버스를 생성하지 못했습니다.');
    }

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    items.push({
      id: makeId('pdf'),
      kind: 'pdf-page',
      label: pdf.numPages > 1 ? `${file.name} (${pageNo}/${pdf.numPages}쪽)` : file.name,
      imageDataUrl: dataUrl,
      sourceMeta: `PDF ${pageNo}/${pdf.numPages}페이지`,
    });
  }

  return items;
}

/**
 * 업로드한 이미지·PDF 파일 목록을 전처리된 다중 필기 입력 항목으로 변환합니다.
 */
export async function filesToInputItems(files: File[]): Promise<InputNoteItem[]> {
  const collected: InputNoteItem[] = [];

  for (const file of files) {
    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(lowerName);

    if (isPdf) {
      const pages = await renderPdfToItems(file);
      collected.push(...pages);
      continue;
    }

    if (isImage) {
      const dataUrl = await compressImageFile(file);
      collected.push({
        id: makeId('img'),
        kind: 'image',
        label: file.name || '붙여넣은 필기 이미지',
        imageDataUrl: dataUrl,
        sourceMeta: '이미지 필기',
      });
    }
  }

  return collected;
}

/**
 * 그림 없이 글자만 직접 입력한 텍스트 메모를 입력 항목으로 감쌉니다.
 */
export function createTextInputItem(text: string, index: number): InputNoteItem {
  const cleaned = text.trim();
  const firstLine = cleaned.split(/\r?\n/)[0]?.trim() || '';
  const shortLabel =
    firstLine.length > 26
      ? `${firstLine.slice(0, 25)}…`
      : firstLine || `텍스트 메모 ${index}`;

  return {
    id: makeId('txt'),
    kind: 'text',
    label: shortLabel,
    rawText: cleaned,
    sourceMeta: '텍스트 단독 입력',
  };
}
