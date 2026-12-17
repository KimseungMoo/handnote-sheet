import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExportFormat, ReviewSheetItem, SheetThemeId } from '../types';
import { getLocalizedThemeMeta, getLocalizedThemes, Locale } from '../lib/i18n';
import {
  buildPdfOutputs,
  buildPngOutputs,
  canUseNativeFileShare,
  CapturedSheet,
  captureSheetDataUrl,
  deliverExportFiles,
  GeneratedExportFile,
  shareExportFiles,
} from '../lib/exporter';
import { NoteSheetView } from './NoteSheetView';

interface ReviewWorkspaceProps {
  locale: Locale;
  sheets: ReviewSheetItem[];
  activeSheetId: string;
  onSelectSheet: (id: string) => void;
  onToggleIncludeDiagram: (id: string, include: boolean) => void;
  onToggleExcludeSheet: (id: string, excluded: boolean) => void;
  onChangeSheetTheme: (id: string, theme: SheetThemeId) => void;
  onApplyThemeToAll: (theme: SheetThemeId) => void;
  onChangeRevisionPrompt: (id: string, prompt: string) => void;
  onRegenerateSheet: (id: string) => Promise<void>;
  onRestorePreviousSheet: (id: string) => void;
  onBackToInput: () => void;
}

export const ReviewWorkspace: React.FC<ReviewWorkspaceProps> = ({
  locale,
  sheets,
  activeSheetId,
  onSelectSheet,
  onToggleIncludeDiagram,
  onToggleExcludeSheet,
  onChangeSheetTheme,
  onApplyThemeToAll,
  onChangeRevisionPrompt,
  onRegenerateSheet,
  onRestorePreviousSheet,
  onBackToInput,
}) => {
  const [showOriginal, setShowOriginal] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('pdf');
  const [mergePdf, setMergePdf] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState('');
  const [preparedShareFiles, setPreparedShareFiles] = useState<GeneratedExportFile[]>([]);

  const exportNodeRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    setPreparedShareFiles([]);
    setExportNotice('');
  }, [sheets, exportFormat, mergePdf]);

  const isEn = locale === 'en';
  const themes = useMemo(() => getLocalizedThemes(locale), [locale]);
  const activeSheet = sheets.find((s) => s.id === activeSheetId) || sheets[0];
  const activeIndex = sheets.findIndex((s) => s.id === activeSheet?.id);
  const includedSheets = sheets.filter((s) => !s.excluded);
  const excludedCount = sheets.length - includedSheets.length;
  const activeIncludedIndex = includedSheets.findIndex((s) => s.id === activeSheet?.id);

  if (!activeSheet) {
    return null;
  }

  const getDownloadButtonLabel = (): string => {
    if (isExporting) return isEn ? 'Preparing files...' : '파일 준비 중...';
    if (includedSheets.length === 0) {
      return isEn ? 'Include at least 1 sheet to export' : '내보낼 시트를 1장 이상 포함하세요';
    }
    if (exportFormat === 'png') {
      return includedSheets.length > 1
        ? isEn
          ? `Save ${includedSheets.length} PNG Images`
          : `PNG 이미지 ${includedSheets.length}장 저장`
        : isEn
          ? 'Save PNG Image'
          : 'PNG 이미지 저장';
    }
    if (mergePdf) {
      return includedSheets.length > 1
        ? isEn
          ? `Save Merged PDF (${includedSheets.length} pages)`
          : `통합 PDF 1개로 저장 (${includedSheets.length}장)`
        : isEn
          ? 'Save PDF Document'
          : 'PDF 문서 저장';
    }
    return includedSheets.length > 1
      ? isEn
        ? `Save ${includedSheets.length} Separate PDFs`
        : `개별 PDF ${includedSheets.length}개로 저장`
      : isEn
        ? 'Save PDF Document'
        : 'PDF 문서 저장';
  };

  const handleExport = async () => {
    if (includedSheets.length === 0) return;
    setIsExporting(true);
    setExportNotice('');

    try {
      const captures: CapturedSheet[] = [];
      for (const item of includedSheets) {
        const el = exportNodeRefs.current[item.id];
        if (!el) {
          throw new Error('내보낼 시트 화면을 찾지 못했습니다.');
        }
        captures.push(await captureSheetDataUrl(el));
      }

      const files =
        exportFormat === 'pdf'
          ? buildPdfOutputs(captures, mergePdf)
          : buildPngOutputs(captures);

      if (canUseNativeFileShare(files)) {
        setPreparedShareFiles(files);
      }
      await deliverExportFiles(files);
      setExportNotice(
        canUseNativeFileShare(files)
          ? `${files.length}개 파일을 준비했습니다. 아래 공유 링크를 누르면 노트+ 등으로 바로 보낼 수 있습니다.`
          : `${files.length}개 파일 다운로드를 시작했습니다.`
      );
    } catch (err) {
      setExportNotice(
        err instanceof Error ? err.message : '문서 저장 중 오류가 발생했습니다.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <main className="workspace-page review-page">
      <div className="review-top-row">
        <div className="review-title-block">
          <h1 className="page-headline">
            {isEn
              ? 'Review each sheet and export your final document'
              : '시트별로 다듬고 최종 문서를 내려받으세요'}
          </h1>
          <p className="page-subcopy">
            {isEn
              ? 'Switch layouts, toggle diagrams, exclude unwanted pages, or regenerate individual sheets with custom notes.'
              : '각 시트마다 시각화 자료 포함 여부를 고르거나 수정 요청사항을 적어 해당 시트만 다시 생성할 수 있습니다.'}
          </p>
        </div>

        <button
          type="button"
          className="text-link-btn"
          onClick={onBackToInput}
        >
          {isEn ? 'Add more notes' : '원본 필기 더 넣기'}
        </button>
      </div>

      {sheets.length > 1 && (
        <div className="sheet-tabs-bar" role="tablist" aria-label={isEn ? 'Generated summary sheets' : '생성된 요약 시트 목록'}>
          {sheets.map((item, idx) => {
            const isSelected = item.id === activeSheet.id;
            const tabClass = [
              'sheet-tab',
              isSelected ? 'is-active' : '',
              item.excluded ? 'is-excluded' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div key={item.id} className="sheet-tab-group">
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={tabClass}
                  onClick={() => onSelectSheet(item.id)}
                >
                  <span className="sheet-tab-num">{idx + 1}.</span>
                  <span className="sheet-tab-name">{item.data.title}</span>
                  {item.excluded && (
                    <span className="sheet-tab-excluded-tag">{isEn ? 'Skipped' : '제외'}</span>
                  )}
                </button>
                <button
                  type="button"
                  className={item.excluded ? 'sheet-tab-toggle is-excluded' : 'sheet-tab-toggle'}
                  title={
                    item.excluded
                      ? isEn
                        ? 'Include this page again'
                        : '이 페이지 다시 포함'
                      : isEn
                        ? 'Exclude this page from export'
                        : '이 페이지 저장에서 제외'
                  }
                  aria-label={
                    item.excluded
                      ? isEn
                        ? `Include page ${idx + 1}`
                        : `${idx + 1}번 페이지 다시 포함`
                      : isEn
                        ? `Exclude page ${idx + 1}`
                        : `${idx + 1}번 페이지 저장에서 제외`
                  }
                  onClick={() => onToggleExcludeSheet(item.id, !item.excluded)}
                >
                  {item.excluded ? '+' : '×'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="review-workbench">
        <section className="review-stage">
          <div className="review-controls-bar">
            <div className="control-pair control-pair-theme">
              <div className="theme-control-header">
                <span className="control-label">
                  {isEn
                    ? `Sheet Layout (${getLocalizedThemeMeta(activeSheet.theme, locale).name})`
                    : `시트 양식 (${getLocalizedThemeMeta(activeSheet.theme, locale).name})`}
                </span>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => onApplyThemeToAll(activeSheet.theme)}
                >
                  {isEn
                    ? `Apply to all (${sheets.length})`
                    : `전체 시트(${sheets.length}장)에 이 양식 적용`}
                </button>
              </div>
              <div className="theme-switcher-row" role="radiogroup" aria-label={isEn ? 'Choose layout for this sheet' : '이 시트의 요약 양식 선택'}>
                {themes.map((themeMeta) => {
                  const isCurrent = activeSheet.theme === themeMeta.id;
                  return (
                    <button
                      key={themeMeta.id}
                      type="button"
                      role="radio"
                      aria-checked={isCurrent}
                      className={isCurrent ? 'theme-chip is-active' : 'theme-chip'}
                      onClick={() => onChangeSheetTheme(activeSheet.id, themeMeta.id)}
                    >
                      <span className="theme-chip-badge">{themeMeta.badge}</span>
                      <span className="theme-chip-name">{themeMeta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="control-pair">
              <span className="control-label">{isEn ? 'Visual Diagram' : '시각화 자료'}</span>
              <div className="radio-segment is-diagram-seg" role="radiogroup" aria-label={isEn ? 'Toggle visual diagram' : '이 시트의 시각화 자료 표시 여부'}>
                <label className={activeSheet.includeDiagram ? 'radio-seg-item is-checked' : 'radio-seg-item'}>
                  <input
                    type="radio"
                    name={`diagram-${activeSheet.id}`}
                    checked={activeSheet.includeDiagram}
                    onChange={() => onToggleIncludeDiagram(activeSheet.id, true)}
                  />
                  <span>{isEn ? 'Show' : '표시'}</span>
                </label>
                <label className={!activeSheet.includeDiagram ? 'radio-seg-item is-checked' : 'radio-seg-item'}>
                  <input
                    type="radio"
                    name={`diagram-${activeSheet.id}`}
                    checked={!activeSheet.includeDiagram}
                    onChange={() => onToggleIncludeDiagram(activeSheet.id, false)}
                  />
                  <span>{isEn ? 'Hide' : '숨김'}</span>
                </label>
              </div>
            </div>

            <div className="control-pair">
              <span className="control-label">{isEn ? 'Export Status' : '이 시트 저장'}</span>
              <button
                type="button"
                aria-pressed={!activeSheet.excluded}
                className={
                  activeSheet.excluded
                    ? 'sheet-save-pill is-excluded'
                    : 'sheet-save-pill is-included'
                }
                onClick={() => onToggleExcludeSheet(activeSheet.id, !activeSheet.excluded)}
              >
                <span className="sheet-save-pill-dot" aria-hidden="true" />
                <span>
                  {activeSheet.excluded
                    ? isEn
                      ? 'Excluded · Click to restore'
                      : '저장에서 제외됨 · 클릭해 복원'
                    : isEn
                      ? 'Included · Exclude page'
                      : '저장에 포함됨 · 제외하기'}
                </span>
              </button>
            </div>

            <div className="control-pair">
              <span className="control-label">{isEn ? 'Compare Original' : '원본 필기 나란히 보기'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={showOriginal}
                className={showOriginal ? 'switch-control is-on' : 'switch-control'}
                onClick={() => setShowOriginal((prev) => !prev)}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          </div>

          <div className={showOriginal ? 'sheet-compare-split' : 'sheet-single-wrap'}>
            {showOriginal && (
              <aside className="original-source-pane" aria-label="원본 필기 대조">
                <h2 className="source-pane-heading">원본: {activeSheet.inputLabel}</h2>
                {activeSheet.sourceItem.imageDataUrl ? (
                  <img
                    className="source-preview-img"
                    src={activeSheet.sourceItem.imageDataUrl}
                    alt={`${activeSheet.inputLabel} 원본`}
                  />
                ) : (
                  <pre className="source-raw-text">{activeSheet.sourceItem.rawText}</pre>
                )}
              </aside>
            )}

            <div className={activeSheet.excluded ? 'sheet-paper-frame is-excluded' : 'sheet-paper-frame'}>
              {activeSheet.excluded && (
                <div className="sheet-excluded-banner" role="status">
                  <span>
                    {isEn
                      ? 'This page is excluded from the final export (PDF/PNG).'
                      : '이 시트는 최종 저장(PDF·PNG)에서 제외되었습니다.'}
                  </span>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => onToggleExcludeSheet(activeSheet.id, false)}
                  >
                    {isEn ? 'Restore page' : '다시 포함하기'}
                  </button>
                </div>
              )}
              <NoteSheetView
                sheet={activeSheet.data}
                theme={activeSheet.theme}
                includeDiagram={activeSheet.includeDiagram}
                sheetNumber={activeIncludedIndex >= 0 ? activeIncludedIndex + 1 : activeIndex + 1}
                totalSheets={activeIncludedIndex >= 0 ? includedSheets.length : sheets.length}
              />
            </div>
          </div>
        </section>

        <aside className="review-sidebar" aria-label={isEn ? 'Regenerate and Export' : '시트 수정 및 저장 설정'}>
          <div className="sidebar-section">
            <h2 className="sidebar-heading">{isEn ? 'Regenerate This Sheet' : '이 시트 다시 생성'}</h2>
            <label htmlFor="revision-input" className="field-label">
              {isEn
                ? 'Revision notes (leave blank to refine layout)'
                : '요청사항 (비워 두면 더 나은 구성으로 재정리)'}
            </label>
            <textarea
              id="revision-input"
              className="text-area"
              rows={3}
              placeholder={
                isEn
                  ? 'e.g. Use a comparison diagram and add one concrete example'
                  : '예: 용어 비교 표 느낌의 도식으로 바꾸고 예시를 하나 더 넣어 줘'
              }
              value={activeSheet.revisionPrompt}
              onChange={(e) => onChangeRevisionPrompt(activeSheet.id, e.target.value)}
              disabled={activeSheet.status === 'regenerating'}
            />

            {activeSheet.errorMessage && (
              <p className="inline-error" role="alert">
                {activeSheet.errorMessage}
              </p>
            )}

            <div className="regen-actions">
              <button
                type="button"
                className="secondary-action-btn"
                disabled={activeSheet.status === 'regenerating'}
                onClick={() => void onRegenerateSheet(activeSheet.id)}
              >
                {activeSheet.status === 'regenerating'
                  ? isEn
                    ? 'Regenerating...'
                    : '시트 다시 쓰는 중...'
                  : isEn
                    ? 'Regenerate This Sheet'
                    : '이 시트만 다시 생성'}
              </button>

              {activeSheet.previousData && (
                <button
                  type="button"
                  className="text-link-btn"
                  disabled={activeSheet.status === 'regenerating'}
                  onClick={() => onRestorePreviousSheet(activeSheet.id)}
                >
                  {isEn ? 'Restore previous' : '이전 결과로 되돌리기'}
                </button>
              )}
            </div>
          </div>

          <div className="sidebar-divider" />

          <div className="sidebar-section">
            <h2 className="sidebar-heading">{isEn ? 'Export After Review' : '최종 리뷰 후 다운로드'}</h2>

            {sheets.length > 1 && (
              <div className="field-block">
                <div className="export-pages-header">
                  <span className="field-label">
                    {isEn
                      ? `Pages to Export (${includedSheets.length}/${sheets.length})`
                      : `저장할 페이지 (${includedSheets.length}/${sheets.length})`}
                  </span>
                  {excludedCount > 0 && (
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => {
                        sheets.forEach((s) => {
                          if (s.excluded) onToggleExcludeSheet(s.id, false);
                        });
                      }}
                    >
                      {isEn ? 'Include all' : '전체 포함'}
                    </button>
                  )}
                </div>
                <ul className="export-page-checklist" aria-label={isEn ? 'Select pages to export' : '저장할 페이지 선택'}>
                  {sheets.map((item, idx) => (
                    <li key={`chk-${item.id}`} className="export-page-check-item">
                      <label className={item.excluded ? 'export-page-check-label is-excluded' : 'export-page-check-label'}>
                        <input
                          type="checkbox"
                          checked={!item.excluded}
                          onChange={(e) => onToggleExcludeSheet(item.id, !e.target.checked)}
                        />
                        <span className="export-page-check-num">{idx + 1}.</span>
                        <span className="export-page-check-title">{item.data.title}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="field-block">
              <span className="field-label">{isEn ? 'Format' : '저장 형식'}</span>
              <div className="radio-segment is-full" role="radiogroup" aria-label={isEn ? 'Export format' : '다운로드 형식 선택'}>
                <label className={exportFormat === 'pdf' ? 'radio-seg-item is-checked' : 'radio-seg-item'}>
                  <input
                    type="radio"
                    name="export-format"
                    checked={exportFormat === 'pdf'}
                    onChange={() => setExportFormat('pdf')}
                  />
                  <span>{isEn ? 'PDF Document' : 'PDF 문서'}</span>
                </label>
                <label className={exportFormat === 'png' ? 'radio-seg-item is-checked' : 'radio-seg-item'}>
                  <input
                    type="radio"
                    name="export-format"
                    checked={exportFormat === 'png'}
                    onChange={() => setExportFormat('png')}
                  />
                  <span>{isEn ? 'PNG Image' : 'PNG 이미지'}</span>
                </label>
              </div>
            </div>

            {exportFormat === 'pdf' && (
              <div className="merge-option-row">
                <div className="merge-option-copy">
                  <span className="merge-option-title">
                    {isEn ? 'Merge into one PDF' : '하나의 PDF로 통합'}
                  </span>
                  <span className="merge-option-desc">
                    {includedSheets.length === 0
                      ? isEn
                        ? 'All pages are currently excluded.'
                        : '저장할 시트가 모두 제외되어 있습니다.'
                      : mergePdf
                        ? isEn
                          ? `Saves ${includedSheets.length} included page(s) into 1 PDF.${excludedCount > 0 ? ` (${excludedCount} excluded)` : ''}`
                          : `포함된 시트 ${includedSheets.length}장을 PDF 파일 1개로 묶어 저장합니다.${excludedCount > 0 ? ` (${excludedCount}장 제외됨)` : ''}`
                        : isEn
                          ? `Saves ${includedSheets.length} separate PDF files.${excludedCount > 0 ? ` (${excludedCount} excluded)` : ''}`
                          : `포함된 시트 ${includedSheets.length}장을 각각의 PDF 파일 ${includedSheets.length}개로 나눠 저장합니다.${excludedCount > 0 ? ` (${excludedCount}장 제외됨)` : ''}`}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="하나의 PDF로 통합"
                  aria-checked={mergePdf}
                  className={mergePdf ? 'switch-control is-on' : 'switch-control'}
                  onClick={() => setMergePdf((prev) => !prev)}
                >
                  <span className="switch-thumb" />
                </button>
              </div>
            )}

            {exportFormat === 'png' && (
              <p className="export-hint-text">
                {includedSheets.length === 0
                  ? '저장할 시트가 모두 제외되어 있습니다.'
                  : includedSheets.length > 1
                    ? `포함된 시트 ${includedSheets.length}장을 고해상도 PNG 파일로 각각 저장합니다.${excludedCount > 0 ? ` (${excludedCount}장 제외됨)` : ''}`
                    : `현재 포함된 시트 1장을 고해상도 PNG 이미지로 저장합니다.${excludedCount > 0 ? ` (${excludedCount}장 제외됨)` : ''}`}
              </p>
            )}

            {exportNotice && (
              <p className="progress-note" aria-live="polite">
                {exportNotice}
              </p>
            )}

            {preparedShareFiles.length > 0 && (
              <button
                type="button"
                className="secondary-action-btn"
                onClick={() => void shareExportFiles(preparedShareFiles)}
              >
                공유 시트 열기 ({preparedShareFiles.length}개 파일)
              </button>
            )}

            <button
              type="button"
              className="primary-cta"
              disabled={isExporting || includedSheets.length === 0}
              onClick={() => void handleExport()}
            >
              {getDownloadButtonLabel()}
            </button>
          </div>
        </aside>
      </div>

      {/* Offscreen fixed-width 794px capture stage so mobile/desktop exports always keep notebook proportions */}
      <div className="export-offscreen-stage" aria-hidden="true">
        {includedSheets.map((item, idx) => (
          <div key={`export-${item.id}`} className="export-offscreen-item">
            <NoteSheetView
              sheet={item.data}
              theme={item.theme}
              includeDiagram={item.includeDiagram}
              sheetNumber={idx + 1}
              totalSheets={includedSheets.length}
              sheetRef={(node) => {
                exportNodeRefs.current[item.id] = node;
              }}
            />
          </div>
        ))}
      </div>
    </main>
  );
};
