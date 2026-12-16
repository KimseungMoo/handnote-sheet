import React, { useMemo } from 'react';
import { SheetThemeId, SummarySheetData } from '../types';
import { formatDiagramSvgForTheme } from '../lib/svgSketch';
import { DEFAULT_SHEET_THEME, getSheetThemeMeta } from '../lib/themes';

interface NoteSheetViewProps {
  sheet: SummarySheetData;
  theme?: SheetThemeId;
  includeDiagram: boolean;
  sheetNumber: number;
  totalSheets: number;
  sheetRef?: (node: HTMLElement | null) => void;
}

const V2_PIN_LABELS = ['[A]', '[B]', '[C]', '[D]', '[E]', '[F]'] as const;
const V4_MARK_CLASSES = ['v4-mark-lime', 'v4-mark-sky', 'v4-mark-coral'] as const;

export const NoteSheetView: React.FC<NoteSheetViewProps> = ({
  sheet,
  theme = DEFAULT_SHEET_THEME,
  includeDiagram,
  sheetNumber,
  totalSheets,
  sheetRef,
}) => {
  const themeMeta = getSheetThemeMeta(theme);

  const safeDiagramSvg = useMemo(() => {
    if (!includeDiagram) return '';
    return formatDiagramSvgForTheme(sheet.diagram.svg, theme, {
      title: sheet.title,
      sections: sheet.sections,
    });
  }, [includeDiagram, sheet.diagram.svg, sheet.sections, sheet.title, theme]);

  if (theme === 'v2') {
    const colClass = sheet.sections.length <= 2 ? 'v2-matrix is-cols-2' : 'v2-matrix';
    return (
      <article
        ref={sheetRef}
        className="sheet-v2-scope"
        data-sheet-title={sheet.title}
        data-sheet-theme="v2"
        data-export-bg="#F1F3F2"
        aria-label={`요약 노트 시트 (${themeMeta.name}): ${sheet.title}`}
      >
        <div className="v2-grid-frame">
          <header className="v2-title-block">
            <div className="v2-title-main">
              <h1>{sheet.title}</h1>
              <p>{sheet.takeaway}</p>
            </div>
            <div className="v2-spec-col">
              <div className="v2-spec-cell">
                <span className="v2-spec-key">TOPIC</span>
                <span className="v2-spec-val">{sheet.resolvedTopic}</span>
              </div>
              <div className="v2-spec-cell">
                <span className="v2-spec-key">INDEX</span>
                <span className="v2-spec-val">
                  {String(sheetNumber).padStart(2, '0')} / {String(totalSheets).padStart(2, '0')}
                </span>
              </div>
            </div>
          </header>

          {includeDiagram && (
            <section className="v2-diagram-panel">
              <div className="v2-diagram-head">
                <span>{sheet.diagram.title}</span>
                <span className="v2-mono">[A]→[B]→[C]</span>
              </div>
              <div
                className="diagram-svg-frame"
                dangerouslySetInnerHTML={{ __html: safeDiagramSvg }}
              />
              {sheet.diagram.caption && (
                <p className="v2-diagram-caption">{sheet.diagram.caption}</p>
              )}
            </section>
          )}

          <section className={colClass}>
            {sheet.sections.map((sec, idx) => (
              <div key={`${sec.cue}-${idx}`} className="v2-matrix-col">
                <h2 className="v2-col-head">
                  <span className="v2-pin">{V2_PIN_LABELS[idx % V2_PIN_LABELS.length]}</span>
                  <span>{sec.heading}</span>
                </h2>
                {sec.cue && <p className="v2-col-sub">{sec.cue}</p>}
                {sec.body && <p className="v2-col-body">{sec.body}</p>}
                {sec.points.length > 0 && (
                  <p className="v2-col-note">{sec.points.join(' · ')}</p>
                )}
              </div>
            ))}
          </section>
        </div>
      </article>
    );
  }

  if (theme === 'v3') {
    return (
      <article
        ref={sheetRef}
        className="sheet-v3-scope"
        data-sheet-title={sheet.title}
        data-sheet-theme="v3"
        data-export-bg={themeMeta.exportBg}
        aria-label={`요약 노트 시트 (${themeMeta.name}): ${sheet.title}`}
      >
        <div className="v3-spread">
          <div className="v3-left-col">
            <div className="v3-subject">
              {sheet.resolvedTopic}
              {sheet.topicInferred ? ' · AI 주제 추론' : ''}
            </div>
            <h1 className="v3-headline">{sheet.title}</h1>
            <blockquote className="v3-pullquote">{sheet.takeaway}</blockquote>
            <p className="v3-aside-note">
              시트 {sheetNumber} / {totalSheets} · 핵심 단서와 보완 맥락을 함께 정리한 에디토리얼 요약 판면
            </p>
          </div>

          <div className="v3-right-col">
            {includeDiagram && (
              <section className="v3-compare-box">
                <h2 className="v3-compare-title">{sheet.diagram.title}</h2>
                <div
                  className="diagram-svg-frame"
                  dangerouslySetInnerHTML={{ __html: safeDiagramSvg }}
                />
                {sheet.diagram.caption && (
                  <p className="v3-compare-caption">{sheet.diagram.caption}</p>
                )}
              </section>
            )}

            <section className="v3-glossary">
              {sheet.sections.map((sec, idx) => (
                <div key={`${sec.cue}-${idx}`} className="v3-gloss-row">
                  <div className="v3-term">{sec.cue || sec.heading}</div>
                  <div>
                    <h3 className="v3-def-head">{sec.heading}</h3>
                    {sec.body && <p className="v3-def">{sec.body}</p>}
                    {sec.points.length > 0 && (
                      <p className="v3-def-points">{sec.points.join(' · ')}</p>
                    )}
                  </div>
                </div>
              ))}
            </section>
          </div>
        </div>
      </article>
    );
  }

  if (theme === 'v4') {
    const colsClass = sheet.sections.length <= 2 ? 'v4-takeaways is-cols-2' : 'v4-takeaways';
    return (
      <article
        ref={sheetRef}
        className="sheet-v4-scope"
        data-sheet-title={sheet.title}
        data-sheet-theme="v4"
        data-export-bg={themeMeta.exportBg}
        aria-label={`요약 노트 시트 (${themeMeta.name}): ${sheet.title}`}
      >
        <header className="v4-top">
          <div className="v4-title-wrap">
            <h1>
              <span className="v4-highlight-word">{sheet.resolvedTopic}</span> {sheet.title}
            </h1>
            <p className="v4-lead">{sheet.takeaway}</p>
          </div>
          <div className="v4-hand-tag">핵심만 쏙 뽑아 정리 · {sheetNumber}/{totalSheets}</div>
        </header>

        {includeDiagram && (
          <section className="v4-visual-stage">
            <div
              className="diagram-svg-frame"
              dangerouslySetInnerHTML={{ __html: safeDiagramSvg }}
            />
            <p className="v4-diagram-caption">
              {sheet.diagram.title}
              {sheet.diagram.caption ? ` · ${sheet.diagram.caption}` : ''}
            </p>
          </section>
        )}

        <section className={colsClass}>
          {sheet.sections.map((sec, idx) => (
            <div key={`${sec.cue}-${idx}`} className="v4-point">
              <h2>
                <span className={V4_MARK_CLASSES[idx % V4_MARK_CLASSES.length]}>
                  {sec.cue || sec.heading}
                </span>
              </h2>
              <h3 className="v4-point-sub">{sec.heading}</h3>
              {sec.body && <p>{sec.body}</p>}
              {sec.points.length > 0 && (
                <p className="v4-sub-points">{sec.points.join(' · ')}</p>
              )}
            </div>
          ))}
        </section>
      </article>
    );
  }

  if (theme === 'v5') {
    return (
      <article
        ref={sheetRef}
        className="sheet-v5-scope"
        data-sheet-title={sheet.title}
        data-sheet-theme="v5"
        data-export-bg={themeMeta.exportBg}
        aria-label={`요약 노트 시트 (${themeMeta.name}): ${sheet.title}`}
      >
        <header className="v5-header">
          <h1>
            <span className="v5-gold-underline">{sheet.resolvedTopic}</span> {sheet.title}
          </h1>
          <span className="v5-chalk-sub">
            시트 {sheetNumber}/{totalSheets} · 다크 슬레이트
          </span>
        </header>

        <div className={includeDiagram ? 'v5-columns' : 'v5-columns is-text-only'}>
          {includeDiagram && (
            <section className="v5-diagram-pane">
              <div
                className="diagram-svg-frame"
                dangerouslySetInnerHTML={{ __html: safeDiagramSvg }}
              />
              <p className="v5-diagram-cap">
                {sheet.diagram.title}
                {sheet.diagram.caption ? ` · ${sheet.diagram.caption}` : ''}
              </p>
            </section>
          )}

          <section className="v5-notes-pane">
            {sheet.sections.map((sec, idx) => (
              <div key={`${sec.cue}-${idx}`} className="v5-note-item">
                <span className="v5-check" aria-hidden="true">✓</span>
                <div>
                  <h2 className="v5-note-title">
                    {sec.heading}
                    {sec.cue ? <span className="v5-cue-chip"> ({sec.cue})</span> : null}
                  </h2>
                  {sec.body && <p className="v5-note-body">{sec.body}</p>}
                  {sec.points.length > 0 && (
                    <p className="v5-note-points">{sec.points.join(' · ')}</p>
                  )}
                </div>
              </div>
            ))}

            <p className="v5-summary-strip">핵심 한 줄: {sheet.takeaway}</p>
          </section>
        </div>
      </article>
    );
  }

  // Default: v1 만년필 연구 노트
  return (
    <article
      ref={sheetRef}
      className="sheet-v1-scope"
      data-sheet-title={sheet.title}
      data-sheet-theme="v1"
      data-export-bg={themeMeta.exportBg}
      aria-label={`요약 노트 시트 (${themeMeta.name}): ${sheet.title}`}
    >
      <header className="v1-header">
        <div className="v1-meta-row">
          <span>
            {sheet.resolvedTopic}
            {sheet.topicInferred ? ' (AI 자동 분류)' : ''}
          </span>
          <span className="v1-margin-note">
            필기 시트 {sheetNumber} / {totalSheets}
          </span>
        </div>
        <h1 className="v1-title">{sheet.title}</h1>
        <p className="v1-lead">{sheet.takeaway}</p>
      </header>

      {includeDiagram && (
        <figure className="v1-diagram-wrap">
          <div
            className="diagram-svg-frame"
            dangerouslySetInnerHTML={{ __html: safeDiagramSvg }}
          />
          <figcaption className="v1-diagram-cap">
            <strong>{sheet.diagram.title}</strong>
            {sheet.diagram.caption ? ` · ${sheet.diagram.caption}` : ''}
          </figcaption>
        </figure>
      )}

      <section className="v1-entries">
        {sheet.sections.map((sec, idx) => (
          <div key={`${sec.cue}-${idx}`} className="v1-entry">
            <span className="v1-num">{idx + 1}.</span>
            <div>
              <h2 className="v1-entry-title">
                <span className="v1-underline-mark">{sec.heading}</span>
                {sec.cue ? <span className="v1-cue-tag">[{sec.cue}]</span> : null}
              </h2>
              {sec.body && <p className="v1-entry-body">{sec.body}</p>}
              {sec.points.length > 0 && (
                <p className="v1-subnote">메모: {sec.points.join(' · ')}</p>
              )}
              {sec.isSupplement && (
                <p className="v1-supp-note">* 원문에 생략된 맥락 보강</p>
              )}
            </div>
          </div>
        ))}
      </section>

      <footer className="v1-footer">
        <span>필기결 노트 시안 1</span>
        <span>만년필 연구 기록 양식</span>
      </footer>
    </article>
  );
};
