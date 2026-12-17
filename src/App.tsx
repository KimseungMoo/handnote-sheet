import React, { useEffect, useState } from 'react';
import { InputNoteItem, ModelConfig, ReviewSheetItem, SheetThemeId } from './types';
import { DEFAULT_SHEET_THEME } from './lib/themes';
import { createTextInputItem, filesToInputItems } from './lib/preprocess';
import { generateSummarySheet } from './lib/aiClient';
import { createSampleReviewDeck } from './lib/sampleDeck';
import { clearModelConfig, isModelConfigReady, loadModelConfig, saveModelConfig } from './lib/storage';
import { detectInitialLocale, Locale, saveLocale } from './lib/i18n';
import { Masthead } from './components/Masthead';
import { InputWorkspace } from './components/InputWorkspace';
import { ReviewWorkspace } from './components/ReviewWorkspace';
import { ModelSettingsModal } from './components/ModelSettingsModal';

export const App: React.FC = () => {
  const [locale, setLocale] = useState<Locale>(() => detectInitialLocale());
  const [activeView, setActiveView] = useState<'input' | 'review'>('input');

  useEffect(() => {
    document.documentElement.lang = locale;
    saveLocale(locale);
  }, [locale]);
  const [modelConfig, setModelConfig] = useState<ModelConfig>(() => loadModelConfig());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [topicInput, setTopicInput] = useState('');
  const [inputItems, setInputItems] = useState<InputNoteItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [reviewSheets, setReviewSheets] = useState<ReviewSheetItem[]>([]);
  const [defaultTheme, setDefaultTheme] = useState<SheetThemeId>(DEFAULT_SHEET_THEME);
  const [lastGeneratedTopic, setLastGeneratedTopic] = useState('');
  const [activeSheetId, setActiveSheetId] = useState('');

  const handleSaveConfig = (next: ModelConfig) => {
    setModelConfig(next);
    saveModelConfig(next);
    setErrorMessage('');
  };

  const handleClearConfig = () => {
    const empty = clearModelConfig();
    setModelConfig(empty);
  };

  const handleAddFiles = async (files: File[], onProgress?: (message: string) => void) => {
    setErrorMessage('');
    let addedCount = 0;
    await filesToInputItems(files, {
      onProgress,
      onItemReady: (item) => {
        addedCount += 1;
        setInputItems((prev) => [...prev, item]);
      },
    });
    if (addedCount === 0) {
      throw new Error('지원되는 이미지 또는 PDF 파일을 찾지 못했습니다.');
    }
  };

  const handleAddTextNote = (text: string) => {
    setErrorMessage('');
    setInputItems((prev) => [...prev, createTextInputItem(text, prev.length + 1)]);
  };

  const handleRemoveItem = (id: string) => {
    setInputItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMoveItem = (id: string, direction: -1 | 1) => {
    setInputItems((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      const nextIdx = idx + direction;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleGenerateSheets = async () => {
    if (inputItems.length === 0) return;

    if (!isModelConfigReady(modelConfig)) {
      setErrorMessage('요약 시트를 생성하려면 먼저 모델 연결(구독 AI 또는 API 키)을 설정해 주세요.');
      setIsSettingsOpen(true);
      return;
    }

    setIsGenerating(true);
    setErrorMessage('');
    const normalizedTopic = topicInput.trim();
    const canReuseExisting = normalizedTopic === lastGeneratedTopic.trim();
    const existingByInputId = new Map(
      reviewSheets
        .filter((sheet) => sheet.status === 'ready')
        .map((sheet) => [sheet.inputId, sheet])
    );
    const created: ReviewSheetItem[] = [];

    try {
      for (let i = 0; i < inputItems.length; i += 1) {
        const item = inputItems[i];
        const reusable = canReuseExisting ? existingByInputId.get(item.id) : undefined;
        if (reusable) {
          created.push({ ...reusable, sourceItem: item, inputLabel: item.label });
          continue;
        }

        setProgressText(`${i + 1} / ${inputItems.length}번째 필기 정리 중: ${item.label}`);
        const data = await generateSummarySheet({
          item,
          userTopic: topicInput,
          config: modelConfig,
          theme: defaultTheme,
        });
        created.push({
          id: `sheet-${item.id}`,
          inputId: item.id,
          inputLabel: item.label,
          sourceItem: item,
          data,
          theme: defaultTheme,
          includeDiagram: true,
          revisionPrompt: '',
          status: 'ready',
        });
      }

      setReviewSheets(created);
      setLastGeneratedTopic(normalizedTopic);
      setActiveSheetId(created[0]?.id || '');
      setActiveView('review');
      setProgressText('');
    } catch (err) {
      if (created.length > 0) {
        setReviewSheets((prev) => {
          const mergedByInput = new Map(prev.map((s) => [s.inputId, s]));
          for (const sheet of created) {
            mergedByInput.set(sheet.inputId, sheet);
          }
          return Array.from(mergedByInput.values());
        });
        setLastGeneratedTopic(normalizedTopic);
      }
      const baseMsg =
        err instanceof Error ? err.message : '요약 시트 생성 중 오류가 발생했습니다.';
      const resumeHint =
        created.length > 0
          ? ` (완료된 ${created.length}장은 보관되었으니 다시 누르면 남은 항목만 이어서 생성합니다.)`
          : '';
      setErrorMessage(`${baseMsg}${resumeHint}`);
      setProgressText('');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadSampleDeck = () => {
    const samples = createSampleReviewDeck(defaultTheme, locale);
    setReviewSheets(samples);
    setActiveSheetId(samples[0]?.id || '');
    setErrorMessage('');
    setActiveView('review');
  };

  const handleChangeSheetTheme = (sheetId: string, theme: SheetThemeId) => {
    setReviewSheets((prev) =>
      prev.map((sheet) => (sheet.id === sheetId ? { ...sheet, theme } : sheet))
    );
  };

  const handleApplyThemeToAll = (theme: SheetThemeId) => {
    setDefaultTheme(theme);
    setReviewSheets((prev) => prev.map((sheet) => ({ ...sheet, theme })));
  };

  const handleToggleIncludeDiagram = (id: string, include: boolean) => {
    setReviewSheets((prev) =>
      prev.map((sheet) => (sheet.id === id ? { ...sheet, includeDiagram: include } : sheet))
    );
  };

  const handleToggleExcludeSheet = (id: string, excluded: boolean) => {
    setReviewSheets((prev) =>
      prev.map((sheet) => (sheet.id === id ? { ...sheet, excluded } : sheet))
    );
  };

  const handleChangeRevisionPrompt = (id: string, prompt: string) => {
    setReviewSheets((prev) =>
      prev.map((sheet) => (sheet.id === id ? { ...sheet, revisionPrompt: prompt } : sheet))
    );
  };

  const handleRegenerateSheet = async (id: string) => {
    const target = reviewSheets.find((s) => s.id === id);
    if (!target) return;

    if (!isModelConfigReady(modelConfig)) {
      setReviewSheets((prev) =>
        prev.map((sheet) =>
          sheet.id === id
            ? { ...sheet, errorMessage: '다시 생성하려면 모델 연결(구독 AI 또는 API 키)을 먼저 설정해 주세요.' }
            : sheet
        )
      );
      setIsSettingsOpen(true);
      return;
    }

    setReviewSheets((prev) =>
      prev.map((sheet) =>
        sheet.id === id ? { ...sheet, status: 'regenerating', errorMessage: undefined } : sheet
      )
    );

    try {
      const nextData = await generateSummarySheet({
        item: target.sourceItem,
        userTopic: topicInput,
        config: modelConfig,
        theme: target.theme,
        previousSheet: target.data,
        revisionRequest: target.revisionPrompt,
      });

      setReviewSheets((prev) =>
        prev.map((sheet) =>
          sheet.id === id
            ? {
                ...sheet,
                previousData: sheet.data,
                data: nextData,
                status: 'ready',
                errorMessage: undefined,
              }
            : sheet
        )
      );
    } catch (err) {
      setReviewSheets((prev) =>
        prev.map((sheet) =>
          sheet.id === id
            ? {
                ...sheet,
                status: 'error',
                errorMessage: err instanceof Error ? err.message : '다시 생성하지 못했습니다.',
              }
            : sheet
        )
      );
    }
  };

  const handleRestorePreviousSheet = (id: string) => {
    setReviewSheets((prev) =>
      prev.map((sheet) =>
        sheet.id === id && sheet.previousData
          ? {
              ...sheet,
              data: sheet.previousData,
              previousData: undefined,
              status: 'ready',
              errorMessage: undefined,
            }
          : sheet
      )
    );
  };

  return (
    <div className="app-shell">
      <Masthead
        locale={locale}
        onChangeLocale={setLocale}
        activeView={activeView}
        reviewCount={reviewSheets.length}
        modelConfig={modelConfig}
        onSelectView={setActiveView}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {activeView === 'input' ? (
        <InputWorkspace
          locale={locale}
          items={inputItems}
          topicInput={topicInput}
          defaultTheme={defaultTheme}
          isGenerating={isGenerating}
          progressText={progressText}
          errorMessage={errorMessage}
          hasApiKey={isModelConfigReady(modelConfig)}
          onTopicChange={setTopicInput}
          onDefaultThemeChange={setDefaultTheme}
          onAddFiles={handleAddFiles}
          onAddTextNote={handleAddTextNote}
          onRemoveItem={handleRemoveItem}
          onMoveItem={handleMoveItem}
          onClearItems={() => setInputItems([])}
          onGenerateSheets={() => void handleGenerateSheets()}
          onLoadSampleDeck={handleLoadSampleDeck}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
      ) : (
        <ReviewWorkspace
          locale={locale}
          sheets={reviewSheets}
          activeSheetId={activeSheetId}
          onSelectSheet={setActiveSheetId}
          onToggleIncludeDiagram={handleToggleIncludeDiagram}
          onToggleExcludeSheet={handleToggleExcludeSheet}
          onChangeSheetTheme={handleChangeSheetTheme}
          onApplyThemeToAll={handleApplyThemeToAll}
          onChangeRevisionPrompt={handleChangeRevisionPrompt}
          onRegenerateSheet={handleRegenerateSheet}
          onRestorePreviousSheet={handleRestorePreviousSheet}
          onBackToInput={() => setActiveView('input')}
        />
      )}

      {isSettingsOpen && (
        <ModelSettingsModal
          locale={locale}
          isOpen={isSettingsOpen}
          config={modelConfig}
          onSave={handleSaveConfig}
          onClear={handleClearConfig}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
