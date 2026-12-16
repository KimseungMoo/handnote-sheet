import React from 'react';
import { SummarySheetData } from '../types';

interface NoteSheetViewProps {
  sheet: SummarySheetData;
  includeDiagram: boolean;
  sheetNumber: number;
  totalSheets: number;
  sheetRef?: React.Ref<HTMLElement>;
}

export const NoteSheetView: React.FC<NoteSheetViewProps> = ({
  sheet,
  includeDiagram,
  sheetNumber,
  totalSheets,
  sheetRef,
}) => {
  return (
    <article
      ref={sheetRef}
      className="note-sheet-paper"
      data-sheet-title={sheet.title}
    >
      <div className="cornell-margin-line" aria-hidden="true" />

      <header className="sheet-header">
        <div className="sheet-meta-line">
          <span>
            {sheet.resolvedTopic}
            {sheet.topicInferred ? ' (내용 기반 자동 판단)' : ''}
          </span>
          <span className="sheet-page-counter">
            {sheetNumber} / {totalSheets}
          </span>
        </div>

        <h1 className="sheet-title">{sheet.title}</h1>

        <div className="sheet-takeaway-wrap">
          <svg
            className="highlighter-underline"
            viewBox="0 0 360 18"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M 4 11 Q 110 5, 220 10 T 356 8"
              stroke="#FEF08A"
              strokeWidth="12"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
          <p className="sheet-takeaway">{sheet.takeaway}</p>
        </div>
      </header>

      {includeDiagram && sheet.diagram?.svg && (
        <section className="sheet-diagram-zone" aria-label={sheet.diagram.title}>
          <div className="diagram-header-row">
            <h2 className="diagram-heading">{sheet.diagram.title}</h2>
            <p className="diagram-caption">{sheet.diagram.caption}</p>
          </div>
          <div
            className="diagram-canvas"
            dangerouslySetInnerHTML={{ __html: sheet.diagram.svg }}
          />
        </section>
      )}

      <div className="sheet-sections">
        {sheet.sections.map((section, idx) => (
          <section key={`${section.heading}-${idx}`} className="cornell-row">
            <div className="cornell-cue-col">
              <p className="cornell-cue-text">{section.cue}</p>
            </div>
            <div className="cornell-body-col">
              <h2 className="cornell-section-heading">{section.heading}</h2>
              {section.body && <p className="cornell-section-body">{section.body}</p>}
              {section.points.length > 0 && (
                <ul className="cornell-points-list">
                  {section.points.map((point, pIdx) => (
                    <li key={pIdx}>{point}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ))}
      </div>

      <footer className="sheet-footer-line">
        <span>필기결 정리 시트</span>
        <span>{includeDiagram ? '도식 포함' : '텍스트 중심'}</span>
      </footer>
    </article>
  );
};
