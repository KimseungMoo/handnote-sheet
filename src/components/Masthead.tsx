import React from 'react';
import { ModelConfig } from '../types';
import { PROVIDER_DEFAULTS } from '../lib/storage';

interface MastheadProps {
  activeView: 'input' | 'review';
  reviewCount: number;
  modelConfig: ModelConfig;
  onSelectView: (view: 'input' | 'review') => void;
  onOpenSettings: () => void;
}

export const Masthead: React.FC<MastheadProps> = ({
  activeView,
  reviewCount,
  modelConfig,
  onSelectView,
  onOpenSettings,
}) => {
  const hasKey = Boolean(modelConfig.apiKey.trim());
  const providerLabel = PROVIDER_DEFAULTS[modelConfig.provider].label;

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="masthead-brand-group">
          <button
            type="button"
            className="brand-wordmark"
            onClick={() => onSelectView('input')}
          >
            필기결
          </button>
          <span className="brand-sub">손필기 시각 요약 작업대</span>
        </div>

        <nav className="masthead-nav" aria-label="작업 단계 이동">
          <div className="seg-control" role="tablist" aria-label="화면 전환">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'input'}
              className={activeView === 'input' ? 'seg-item is-active' : 'seg-item'}
              onClick={() => onSelectView('input')}
            >
              원본 넣기
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'review'}
              disabled={reviewCount === 0}
              className={activeView === 'review' ? 'seg-item is-active' : 'seg-item'}
              onClick={() => onSelectView('review')}
            >
              시트 리뷰{reviewCount > 0 ? ` (${reviewCount})` : ''}
            </button>
          </div>

          <button
            type="button"
            className="settings-trigger"
            onClick={onOpenSettings}
          >
            <span className={hasKey ? 'status-dot is-connected' : 'status-dot'} aria-hidden="true" />
            <span>{hasKey ? `${providerLabel} · ${modelConfig.model}` : '모델 연결 설정'}</span>
          </button>
        </nav>
      </div>
    </header>
  );
};
