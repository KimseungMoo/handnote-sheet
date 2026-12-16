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

export type SheetThemeId = 'v1' | 'v2' | 'v3' | 'v4' | 'v5';

export interface SheetThemeMeta {
  id: SheetThemeId;
  badge: string;
  name: string;
  shortLabel: string;
  summary: string;
  exportBg: string;
}

export interface ReviewSheetItem {
  id: string;
  inputId: string;
  inputLabel: string;
  sourceItem: InputNoteItem;
  data: SummarySheetData;
  previousData?: SummarySheetData;
  theme: SheetThemeId;
  includeDiagram: boolean;
  revisionPrompt: string;
  status: 'ready' | 'regenerating' | 'error';
  errorMessage?: string;
}

export type ProviderId = 'agy' | 'gemini' | 'claude' | 'openai';

export type PersistMode = 'local' | 'session';

export interface SubscriptionModelOption {
  id: string;
  label: string;
}

export interface SubscriptionStatus {
  available: boolean;
  provider: 'agy';
  defaultModel: string;
  models: SubscriptionModelOption[];
  warning?: string;
  error?: string;
}

export interface ModelConfig {
  provider: ProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
  persistMode: PersistMode;
}

export type ExportFormat = 'pdf' | 'png';
