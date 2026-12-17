import React from 'react';
import { ModelConfig } from '../types';
import { isModelConfigReady, PROVIDER_DEFAULTS } from '../lib/storage';
import { Locale } from '../lib/i18n';

interface MastheadProps {
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  activeView: 'input' | 'review';
  reviewCount: number;
  modelConfig: ModelConfig;
  onSelectView: (view: 'input' | 'review') => void;
  onOpenSettings: () => void;
}

export const Masthead: React.FC<MastheadProps> = ({
  locale,
  onChangeLocale,
  activeView,
  reviewCount,
  modelConfig,
  onSelectView,
  onOpenSettings,
}) => {
  const isEn = locale === 'en';
  const isConnected = isModelConfigReady(modelConfig);
  const providerMeta = PROVIDER_DEFAULTS[modelConfig.provider];
  const compactProviderLabel: Record<ModelConfig['provider'], string> = {
    'sub-agy': 'Antigravity',
    'sub-claude': 'Claude',
    'sub-codex': 'Codex',
    gemini: 'Gemini',
    claude: 'Claude',
    openai: 'OpenAI',
  };
  const buttonLabel = isConnected
    ? `${isEn ? 'Connected' : '연결됨'} · ${compactProviderLabel[modelConfig.provider]}`
    : isEn
      ? 'Model Settings'
      : '모델 연결 설정';
  const buttonTitle = isConnected
    ? `${providerMeta.label} (${modelConfig.model})`
    : isEn
      ? 'AI Model Settings'
      : 'AI 모델 연결 설정';

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="masthead-brand-group">
          <button
            type="button"
            className="brand-wordmark"
            onClick={() => onSelectView('input')}
          >
            {isEn ? 'Handnote Sheet' : '필기결'}
          </button>
          <span className="brand-sub">
            {isEn ? 'Visual Summary Workbench' : '손필기 시각 요약 작업대'}
          </span>
        </div>

        <nav className="masthead-nav" aria-label={isEn ? 'Navigation' : '작업 단계 이동'}>
          <div className="seg-control" role="tablist" aria-label={isEn ? 'Workspace views' : '화면 전환'}>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'input'}
              className={activeView === 'input' ? 'seg-item is-active' : 'seg-item'}
              onClick={() => onSelectView('input')}
            >
              {isEn ? 'Input' : '원본 넣기'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'review'}
              disabled={reviewCount === 0}
              className={activeView === 'review' ? 'seg-item is-active' : 'seg-item'}
              onClick={() => onSelectView('review')}
            >
              {isEn ? 'Review' : '시트 리뷰'}
              {reviewCount > 0 ? ` (${reviewCount})` : ''}
            </button>
          </div>

          <button
            type="button"
            className="lang-toggle-btn"
            aria-label={isEn ? 'Switch to Korean' : '영어로 전환'}
            onClick={() => onChangeLocale(isEn ? 'ko' : 'en')}
          >
            {isEn ? 'KO' : 'EN'}
          </button>

          <button
            type="button"
            className={isConnected ? 'settings-trigger is-configured' : 'settings-trigger'}
            title={buttonTitle}
            onClick={onOpenSettings}
          >
            <span>{buttonLabel}</span>
          </button>
        </nav>
      </div>
    </header>
  );
};
