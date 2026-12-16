import { InputNoteItem } from '../types';

const MAX_LONG_EDGE = 1600;
const MAX_PDF_LONG_EDGE = 1280;
const JPEG_QUALITY = 0.82;

export interface PreprocessCallbacks {
  onProgress?: (message: string) => void;
  onItemReady?: (item: InputNoteItem) => void;
}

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

async function readBlobAsUint8Array(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    try {
      return new Uint8Array(await blob.arrayBuffer());
    } catch {
      // Fallback to FileReader for iPadOS/Safari transient File handle issues
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error('파일 바이너리를 읽지 못했습니다.'));
      }
    };
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.readAsArrayBuffer(blob);
  });
}

async function compressImageFile(file: File): Promise<string> {
  let img: HTMLImageElement | null = null;
  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
    img = await loadImageElement(objectUrl);
  } catch {
    const fallbackDataUrl = await readBlobAsDataUrl(file);
    try {
      img = await loadImageElement(fallbackDataUrl);
    } catch {
      if (fallbackDataUrl.startsWith('data:image/')) {
        return fallbackDataUrl;
      }
      throw new Error(`이미지를 불러오지 못했습니다: ${file.name}`);
    }
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }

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
  try {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function renderPdfBytesToItems(
  fileName: string,
  pdfBytes: Uint8Array,
  callbacks?: PreprocessCallbacks
): Promise<InputNoteItem[]> {
  callbacks?.onProgress?.(`PDF 엔진 불러오는 중: ${fileName}`);
  // iPadOS Safari 호환을 위해 legacy 빌드와 워커를 사용합니다.
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const workerModule = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes });
  const pdf = await loadingTask.promise;
  const items: InputNoteItem[] = [];

  try {
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
      callbacks?.onProgress?.(`PDF 변환 중 (${pageNo}/${pdf.numPages}쪽): ${fileName}`);
      const page = await pdf.getPage(pageNo);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(
        1.5,
        MAX_PDF_LONG_EDGE / Math.max(baseViewport.width || 1, baseViewport.height || 1)
      );
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        page.cleanup();
        throw new Error('PDF 페이지 캔버스를 생성하지 못했습니다.');
      }

      try {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
        const item: InputNoteItem = {
          id: makeId('pdf'),
          kind: 'pdf-page',
          label: pdf.numPages > 1 ? `${fileName} (${pageNo}/${pdf.numPages}쪽)` : fileName,
          imageDataUrl: dataUrl,
          sourceMeta: `PDF ${pageNo}/${pdf.numPages}페이지`,
        };
        items.push(item);
        callbacks?.onItemReady?.(item);
      } finally {
        page.cleanup();
        canvas.width = 0;
        canvas.height = 0;
      }
      // Yield a frame so iPadOS Safari keeps UI responsive and paints newly added items immediately
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    await pdf.destroy();
  }

  return items;
}

/**
 * 업로드한 이미지·PDF 파일 목록을 전처리된 다중 필기 입력 항목으로 변환합니다.
 */
export async function filesToInputItems(
  files: File[],
  callbacks?: PreprocessCallbacks
): Promise<InputNoteItem[]> {
  // iPadOS Safari에서 비동기 import 중 File 핸들이 무효화되지 않도록 PDF 바이트를 먼저 메모리에 확보합니다.
  const prepared: Array<
    | { kind: 'pdf'; name: string; bytes: Uint8Array }
    | { kind: 'image'; file: File }
  > = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const lowerName = (file.name || '').toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(lowerName);

    if (isPdf) {
      callbacks?.onProgress?.(`파일 읽는 중 (${i + 1}/${files.length}): ${file.name || 'PDF'}`);
      const bytes = await readBlobAsUint8Array(file);
      prepared.push({ kind: 'pdf', name: file.name || '필기.pdf', bytes });
    } else if (isImage) {
      prepared.push({ kind: 'image', file });
    }
  }

  const collected: InputNoteItem[] = [];
  for (let i = 0; i < prepared.length; i += 1) {
    const entry = prepared[i];
    if (entry.kind === 'pdf') {
      const pages = await renderPdfBytesToItems(entry.name, entry.bytes, callbacks);
      collected.push(...pages);
      continue;
    }

    callbacks?.onProgress?.(
      `이미지 최적화 중 (${i + 1}/${prepared.length}): ${entry.file.name || '이미지'}`
    );
    const dataUrl = await compressImageFile(entry.file);
    const item: InputNoteItem = {
      id: makeId('img'),
      kind: 'image',
      label: entry.file.name || '붙여넣은 필기 이미지',
      imageDataUrl: dataUrl,
      sourceMeta: '이미지 필기',
    };
    collected.push(item);
    callbacks?.onItemReady?.(item);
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
