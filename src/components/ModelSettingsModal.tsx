import React, { useState } from 'react';
import { ModelConfig, ProviderId } from '../types';
import { PROVIDER_DEFAULTS } from '../lib/storage';
import { testModelConnection } from '../lib/aiClient';

interface ModelSettingsModalProps {
  isOpen: boolean;
  config: ModelConfig;
  onSave: (nextConfig: ModelConfig) => void;
  onClear: () => void;
  onClose: () => void;
}

export const ModelSettingsModal: React.FC<ModelSettingsModalProps> = ({
  isOpen,
  config,
  onSave,
  onClear,
  onClose,
}) => {
  const [draft, setDraft] = useState<ModelConfig>(config);
  const [testState, setTestState] = useState<{ status: 'idle' | 'testing' | 'ok' | 'err'; message: string }>({
    status: 'idle',
    message: '',
  });

  if (!isOpen) return null;

  const meta = PROVIDER_DEFAULTS[draft.provider];

  const handleProviderChange = (provider: ProviderId) => {
    const nextMeta = PROVIDER_DEFAULTS[provider];
    setDraft((prev) => ({
      ...prev,
      provider,
      apiKey: provider === config.provider ? config.apiKey : '',
      model: nextMeta.defaultModel,
      baseUrl: nextMeta.defaultBaseUrl,
    }));
    setTestState({ status: 'idle', message: '' });
  };

  const handleRunTest = async () => {
    setTestState({ status: 'testing', message: '연결 확인 중...' });
    try {
      const msg = await testModelConnection(draft);
      setTestState({ status: 'ok', message: msg });
    } catch (err) {
      setTestState({
        status: 'err',
        message: err instanceof Error ? err.message : '연결 테스트에 실패했습니다.',
      });
    }
  };

  const handleSaveAndClose = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="model-modal-title">
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="model-modal-title" className="modal-title">
            AI 모델 연결 설정
          </h2>
          <button type="button" className="text-link-btn" onClick={onClose}>
            닫기
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSaveAndClose}>
          <div className="field-block">
            <span className="field-label">공급자 선택</span>
            <div className="radio-segment is-full" role="radiogroup" aria-label="AI 모델 공급자">
              {(['gemini', 'claude', 'openai'] as ProviderId[]).map((provider) => (
                <label
                  key={provider}
                  className={draft.provider === provider ? 'radio-seg-item is-checked' : 'radio-seg-item'}
                >
                  <input
                    type="radio"
                    name="provider"
                    checked={draft.provider === provider}
                    onChange={() => handleProviderChange(provider)}
                  />
                  <span>{PROVIDER_DEFAULTS[provider].label}</span>
                </label>
              ))}
            </div>
            <p className="field-help">{meta.note}</p>
          </div>

          <div className="field-block">
            <label htmlFor="api-key-input" className="field-label">
              API 키
            </label>
            <input
              id="api-key-input"
              type="password"
              className="text-input"
              placeholder={meta.keyPlaceholder}
              value={draft.apiKey}
              onChange={(e) => setDraft((prev) => ({ ...prev, apiKey: e.target.value }))}
              autoComplete="off"
            />
          </div>

          <div className="field-block">
            <label htmlFor="model-name-input" className="field-label">
              모델 이름
            </label>
            <input
              id="model-name-input"
              type="text"
              className="text-input"
              value={draft.model}
              onChange={(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
              list="suggested-models"
            />
            <datalist id="suggested-models">
              {meta.suggestedModels.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>

          <div className="field-block">
            <label htmlFor="base-url-input" className="field-label">
              엔드포인트 Base URL
            </label>
            <input
              id="base-url-input"
              type="url"
              className="text-input"
              value={draft.baseUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, baseUrl: e.target.value }))}
            />
          </div>

          <div className="merge-option-row">
            <div className="merge-option-copy">
              <span className="merge-option-title">현재 브라우저 탭 닫으면 키 지우기</span>
              <span className="merge-option-desc">
                {draft.persistMode === 'session'
                  ? '세션 저장소(sessionStorage)에만 임시 보관합니다.'
                  : '기기 로컬 저장소(localStorage)에 보관하며 외부 서버로 보내지 않습니다.'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="현재 브라우저 탭 닫으면 키 지우기"
              aria-checked={draft.persistMode === 'session'}
              className={draft.persistMode === 'session' ? 'switch-control is-on' : 'switch-control'}
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  persistMode: prev.persistMode === 'session' ? 'local' : 'session',
                }))
              }
            >
              <span className="switch-thumb" />
            </button>
          </div>

          {testState.message && (
            <p
              className={testState.status === 'err' ? 'inline-error' : 'progress-note'}
              role={testState.status === 'err' ? 'alert' : 'status'}
            >
              {testState.message}
            </p>
          )}

          <div className="modal-actions">
            <div className="modal-utility-links">
              <button
                type="button"
                className="secondary-action-btn"
                onClick={() => void handleRunTest()}
                disabled={testState.status === 'testing'}
              >
                연결 확인
              </button>
              <button
                type="button"
                className="text-link-btn is-danger"
                onClick={() => {
                  onClear();
                  onClose();
                }}
              >
                저장된 키 삭제
              </button>
            </div>

            <button type="submit" className="primary-cta modal-save-btn">
              설정 저장
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
