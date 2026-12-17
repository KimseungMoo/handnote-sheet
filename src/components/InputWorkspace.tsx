import React, { useEffect, useMemo, useRef, useState } from 'react';
import { InputNoteItem, SheetThemeId } from '../types';
import { createSampleReviewDeck } from '../lib/sampleDeck';
import { getLocalizedThemeMeta, getLocalizedThemes, Locale } from '../lib/i18n';
import { NoteSheetView } from './NoteSheetView';

interface InputWorkspaceProps {
  locale: Locale;
  items: InputNoteItem[];
  topicInput: string;
  defaultTheme: SheetThemeId;
  isGenerating: boolean;
  progressText: string;
  errorMessage: string;
  hasApiKey: boolean;
  onTopicChange: (value: string) => void;
  onDefaultThemeChange: (theme: SheetThemeId) => void;
  onAddFiles: (files: File[], onProgress?: (message: string) => void) => Promise<void>;
  onAddTextNote: (text: string) => void;
  onRemoveItem: (id: string) => void;
  onMoveItem: (id: string, direction: -1 | 1) => void;
  onClearItems: () => void;
  onGenerateSheets: () => void;
  onLoadSampleDeck: () => void;
  onOpenSettings: () => void;
}

export const InputWorkspace: React.FC<InputWorkspaceProps> = ({
  locale,
  items,
  topicInput,
  defaultTheme,
  isGenerating,
  progressText,
  errorMessage,
  hasApiKey,
  onTopicChange,
  onDefaultThemeChange,
  onAddFiles,
  onAddTextNote,
  onRemoveItem,
  onMoveItem,
  onClearItems,
  onGenerateSheets,
  onLoadSampleDeck,
  onOpenSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [localError, setLocalError] = useState('');
  const isEn = locale === 'en';
  const themes = useMemo(() => getLocalizedThemes(locale), [locale]);
  const selectedThemeMeta = getLocalizedThemeMeta(defaultTheme, locale);
  const previewSampleData = useMemo(() => createSampleReviewDeck('v1', locale)[0].data, [locale]);

  useEffect(() => {
    if (!isPreviewModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPreviewModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreviewModalOpen]);

  const handleFiles = async (fileList: FileList | File[], inputEl?: HTMLInputElement | null) => {
    if (isGenerating || isImporting) return;
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setLocalError('');
    setIsImporting(true);
    setImportProgress('선택한 파일을 불러오는 중...');
    try {
      await onAddFiles(arr, (msg) => setImportProgress(msg));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '파일을 처리하지 못했습니다.');
    } finally {
      setIsImporting(false);
      setImportProgress('');
      if (inputEl) {
        inputEl.value = '';
      }
    }
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isGenerating) return;
    if (event.dataTransfer.files?.length) {
      await handleFiles(event.dataTransfer.files);
    }
  };

  const handlePaste = async (event: React.ClipboardEvent<HTMLDivElement>) => {
    if (isGenerating) return;
    const clipboardFiles = Array.from(event.clipboardData.files || []);
    if (clipboardFiles.length > 0) {
      event.preventDefault();
      await handleFiles(clipboardFiles);
    }
  };

  const handleAddText = () => {
    if (!textDraft.trim()) {
      setLocalError('추가할 텍스트 메모 내용을 입력해 주세요.');
      return;
    }
    setLocalError('');
    onAddTextNote(textDraft);
    setTextDraft('');
  };

  return (
    <main className="workspace-page" onPaste={handlePaste}>
      <section className="input-layout">
        <div className="input-lead-block">
          <h1 className="page-headline">
            {isEn
              ? 'Turn rough handwriting and notes into visual summary sheets'
              : '거친 손필기와 메모를 한 번에 정리합니다'}
          </h1>
          <p className="page-subcopy">
            {isEn
              ? 'Drop handwritten images, multi-page PDFs, or quick text memos to generate structured study sheets with auto-drawn diagrams.'
              : '노트 앱에서 내보낸 여러 장의 이미지나 다중 페이지 PDF, 텍스트 메모를 섞어 넣으면 각각 한 장의 시각 요약 노트로 엮어 냅니다.'}
          </p>
        </div>

        <div className="input-grid">
          <div className="input-column-primary">
            <div className="field-block">
              <div className="theme-field-header">
                <span className="field-label">
                  {isEn
                    ? 'Default Sheet Layout (switchable anytime in Review)'
                    : '기본 시트 양식 (리뷰 단계에서 언제든 5종 전환 가능)'}
                </span>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setIsPreviewModalOpen(true)}
                >
                  {isEn ? 'Expand preview' : '시안 크게 보기'}
                </button>
              </div>
              <div className="theme-strip" role="radiogroup" aria-label={isEn ? 'Default sheet layout' : '기본 시트 시안 선택'}>
                {themes.map((theme) => {
                  const isActive = defaultTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      disabled={isGenerating}
                      className={isActive ? 'theme-option is-active' : 'theme-option'}
                      onClick={() => onDefaultThemeChange(theme.id)}
                    >
                      <span className="theme-option-badge">{theme.badge}</span>
                      <span className="theme-option-name">{theme.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              <p className="field-help">{selectedThemeMeta.name} : {selectedThemeMeta.summary}</p>
              <button
                type="button"
                className="theme-live-preview"
                style={{ backgroundColor: selectedThemeMeta.exportBg }}
                onClick={() => setIsPreviewModalOpen(true)}
                aria-label={
                  isEn
                    ? `Open full preview for ${selectedThemeMeta.name}`
                    : `${selectedThemeMeta.name} 시안 미리보기 크게 열기`
                }
              >
                <div className="theme-live-preview-stage" aria-hidden="true">
                  <NoteSheetView
                    sheet={previewSampleData}
                    theme={defaultTheme}
                    includeDiagram={true}
                    sheetNumber={1}
                    totalSheets={1}
                  />
                </div>
                <span className="theme-live-preview-badge">
                  {isEn
                    ? `${selectedThemeMeta.badge} preview · Click to expand`
                    : `${selectedThemeMeta.badge} 미리보기 · 눌러서 크게 보기`}
                </span>
              </button>
            </div>

            <div className="field-block">
              <label htmlFor="topic-input" className="field-label">
                {isEn
                  ? 'Topic Hint (optional — leave blank to auto-detect)'
                  : '주제 힌트 (선택 사항, 비워 두면 AI가 내용으로 판단합니다)'}
              </label>
              <input
                id="topic-input"
                type="text"
                className="text-input"
                placeholder={
                  isEn
                    ? 'e.g. OS Process Scheduling, Distributed Caching...'
                    : '예: 운영체제 프로세스 스케줄링, 회계 원가 계산...'
                }
                value={topicInput}
                onChange={(e) => onTopicChange(e.target.value)}
                disabled={isGenerating}
              />
            </div>

            <div
              className={
                isGenerating
                  ? 'dropzone is-disabled'
                  : isDragging
                    ? 'dropzone is-dragging'
                    : 'dropzone'
              }
              onDragOver={(e) => {
                e.preventDefault();
                if (!isGenerating) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => {
                if (!isGenerating) fileInputRef.current?.click();
              }}
              onKeyDown={(e) => {
                if (!isGenerating && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={isGenerating ? -1 : 0}
              aria-disabled={isGenerating}
              aria-label="손필기 이미지 또는 PDF 파일 선택"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,application/pdf"
                multiple
                disabled={isGenerating || isImporting}
                className="sr-only-input"
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const inputEl = e.currentTarget;
                  if (inputEl.files && inputEl.files.length > 0) {
                    void handleFiles(inputEl.files, inputEl);
                  }
                }}
              />
              <svg className="dropzone-sketch" viewBox="0 0 88 58" width="88" height="58" aria-hidden="true">
                <path
                  d="M 12 13 Q 44 10 74 13 L 75 47 Q 44 50 12 48 Z"
                  fill="#FAF8F3"
                  stroke="#16263E"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M 22 24 L 54 24 M 22 34 L 46 34"
                  stroke="#5B6577"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <path
                  d="M 55 38 L 69 24 L 73 28 L 59 42 L 54 43 Z"
                  fill="#C83E2B"
                />
              </svg>
              <p className="dropzone-title">
                {isEn
                  ? 'Drop handwritten images or multi-page PDFs here, or tap to browse'
                  : '손필기 이미지나 PDF 여러 장을 끌어다 놓거나 눌러서 선택하세요'}
              </p>
              <p className="dropzone-hint">
                {isEn
                  ? 'Supports iPad Split View drag, Photos picker, and clipboard paste (⌘V)'
                  : '아이패드 노트+ Split View 드래그, 사진 앱 선택, 클립보드 붙여넣기(⌘V) 모두 지원'}
              </p>
            </div>

            {isImporting && (
              <p className="progress-note" role="status">
                {importProgress || (isEn ? 'Loading selected files...' : '선택한 파일을 불러와 정리하는 중...')}
              </p>
            )}
            {localError && (
              <p className="inline-error" role="alert">
                {localError}
              </p>
            )}

            <div className="text-note-composer">
              <div className="composer-header">
                <label htmlFor="text-note-draft" className="field-label">
                  {isEn
                    ? 'Add text-only memo (auto-generates a visual diagram too)'
                    : '텍스트만 따로 추가하기 (그림이 없어도 시각화 도식을 함께 만듭니다)'}
                </label>
              </div>
              <textarea
                id="text-note-draft"
                className="text-area"
                rows={4}
                placeholder={
                  isEn
                    ? 'Paste lecture transcripts, rough bullet points, or quick study memos.'
                    : '영상 자막 발췌, 급히 적은 줄글 메모, 키워드 목록 등을 붙여 넣으세요.'
                }
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                disabled={isGenerating}
              />
              <div className="composer-actions">
                <button
                  type="button"
                  className="inline-add-btn"
                  onClick={handleAddText}
                  disabled={isGenerating}
                >
                  {isEn ? 'Add Text Memo to Queue' : '목록에 텍스트 메모 추가'}
                </button>
              </div>
            </div>
          </div>

          <aside className="queue-panel" aria-label={isEn ? 'Queued notes' : '입력된 필기 목록'}>
            <div className="queue-header">
              <h2 className="queue-title">
                {isEn ? `Ready Notes (${items.length})` : `준비된 필기 (${items.length}건)`}
              </h2>
              {items.length > 0 && (
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={onClearItems}
                  disabled={isGenerating}
                >
                  {isEn ? 'Clear all' : '모두 비우기'}
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="queue-empty">
                <p className="queue-empty-copy">
                  {isEn
                    ? 'No notes queued yet. Add images, PDFs, or text memos on the left.'
                    : '아직 넣은 필기가 없습니다. 왼쪽에서 파일이나 텍스트 메모를 추가해 주세요.'}
                </p>
                <p className="queue-empty-sub">
                  {isEn
                    ? 'Each file or PDF page becomes its own summary sheet. You can switch between 5 layouts, exclude pages, and merge into one PDF in Review.'
                    : '여러 장을 넣으면 장마다 독립된 요약 시트를 만들고, 리뷰 단계에서 시안 5종 전환·개별 수정·PDF 통합을 고를 수 있습니다.'}
                </p>
              </div>
            ) : (
              <ul className="queue-list">
                {items.map((item, idx) => (
                  <li key={item.id} className="queue-row">
                    <div className="queue-thumb">
                      {item.imageDataUrl ? (
                        <img src={item.imageDataUrl} alt={item.label} />
                      ) : (
                        <span className="queue-text-icon">글</span>
                      )}
                    </div>
                    <div className="queue-meta">
                      <p className="queue-item-title">
                        {idx + 1}. {item.label}
                      </p>
                      <p className="queue-item-sub">
                        {item.kind === 'text'
                          ? '텍스트 단독 입력 (시각화 자동 생성)'
                          : item.sourceMeta || '손필기 이미지'}
                      </p>
                    </div>
                    <div className="queue-row-controls">
                      <button
                        type="button"
                        className="icon-text-btn"
                        aria-label="위로 이동"
                        disabled={idx === 0 || isGenerating}
                        onClick={() => onMoveItem(item.id, -1)}
                      >
                        위
                      </button>
                      <button
                        type="button"
                        className="icon-text-btn"
                        aria-label="아래로 이동"
                        disabled={idx === items.length - 1 || isGenerating}
                        onClick={() => onMoveItem(item.id, 1)}
                      >
                        아래
                      </button>
                      <button
                        type="button"
                        className="icon-text-btn is-danger"
                        aria-label={`${item.label} 삭제`}
                        disabled={isGenerating}
                        onClick={() => onRemoveItem(item.id)}
                      >
                        삭제
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {(localError || errorMessage) && (
              <p className="inline-error" role="alert">
                {localError || errorMessage}
              </p>
            )}

            {progressText && (
              <p className="progress-note" aria-live="polite">
                {progressText}
              </p>
            )}

            <div className="queue-footer">
                <button
                  type="button"
                  className="primary-cta"
                  disabled={items.length === 0 || isGenerating || isImporting}
                  onClick={onGenerateSheets}
                >
                  {isGenerating
                    ? isEn
                      ? 'Generating sheets...'
                      : '요약 시트 생성 중...'
                    : isImporting
                      ? isEn
                        ? 'Loading files...'
                        : '파일 불러오는 중...'
                      : items.length > 0
                        ? isEn
                          ? `Generate ${items.length} Summary Sheet${items.length > 1 ? 's' : ''}`
                          : `요약 시트 ${items.length}장 뽑기`
                        : isEn
                          ? 'Generate Summary Sheets'
                          : '요약 시트 뽑기'}
                </button>

              {!hasApiKey && (
                <p className="helper-note">
                  {isEn ? 'No AI model connected yet. ' : 'AI 모델이 아직 연결되지 않았습니다. '}
                  <button type="button" className="text-link-btn" onClick={onOpenSettings}>
                    {isEn ? 'Open Model Settings' : '모델 연결 설정 열기'}
                  </button>
                </p>
              )}

              <p className="helper-note">
                {isEn ? 'Want to explore first? ' : '키 연결 전에 화면부터 보고 싶다면 '}
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={onLoadSampleDeck}
                  disabled={isGenerating}
                >
                  {isEn ? 'Try 2 sample notes with all 5 layouts' : '샘플 필기 2장으로 5종 시안 체험하기'}
                </button>
              </p>
            </div>
          </aside>
        </div>
      </section>

      {isPreviewModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="theme-preview-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsPreviewModalOpen(false);
            }
          }}
        >
          <div className="modal-panel is-preview-modal">
            <div className="modal-header">
              <div>
                <h2 id="theme-preview-modal-title" className="modal-title">
                  {isEn ? `Layout Preview · ${selectedThemeMeta.name}` : `시안 미리보기 · ${selectedThemeMeta.name}`}
                </h2>
                <p className="field-help">{selectedThemeMeta.summary}</p>
              </div>
              <button
                type="button"
                className="text-link-btn"
                onClick={() => setIsPreviewModalOpen(false)}
              >
                {isEn ? 'Close' : '닫기'}
              </button>
            </div>

            <div className="theme-strip" role="radiogroup" aria-label={isEn ? 'Switch preview layout' : '미리보기 시안 전환'}>
              {themes.map((theme) => {
                const isActive = defaultTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={isActive ? 'theme-option is-active' : 'theme-option'}
                    onClick={() => onDefaultThemeChange(theme.id)}
                  >
                    <span className="theme-option-badge">{theme.badge}</span>
                    <span className="theme-option-name">{theme.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div
              className="theme-modal-canvas"
              style={{ backgroundColor: selectedThemeMeta.exportBg }}
            >
              <NoteSheetView
                sheet={previewSampleData}
                theme={defaultTheme}
                includeDiagram={true}
                sheetNumber={1}
                totalSheets={1}
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
