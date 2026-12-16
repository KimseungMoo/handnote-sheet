export type InputNoteKind = 'image' | 'pdf-page' | 'text';

export interface InputNoteItem {
  id: string;
  kind: InputNoteKind;
  label: string;
  imageDataUrl?: string;
  rawText?: string;
  sourceMeta?: string;
}

export interface SheetSection {
  cue: string;
  heading: string;
  body: string;
  points: string[];
  isSupplement?: boolean;
}

export interface SheetDiagram {
  title: string;
  caption: string;
  svg: string;
}

export interface SummarySheetData {
  title: string;
  resolvedTopic: string;
  topicInferred: boolean;
  takeaway: string;
  diagram: SheetDiagram;
  sections: SheetSection[];
}

export interface ReviewSheetItem {
  id: string;
  inputId: string;
  inputLabel: string;
  sourceItem: InputNoteItem;
  data: SummarySheetData;
  previousData?: SummarySheetData;
  includeDiagram: boolean;
  revisionPrompt: string;
  status: 'ready' | 'regenerating' | 'error';
  errorMessage?: string;
}

export type ProviderId = 'gemini' | 'claude' | 'openai';

export type PersistMode = 'local' | 'session';

export interface ModelConfig {
  provider: ProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
  persistMode: PersistMode;
}

export type ExportFormat = 'pdf' | 'png';
