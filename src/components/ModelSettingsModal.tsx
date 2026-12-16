import React, { useEffect, useState } from 'react';
import { ModelConfig, ProviderId, SubscriptionModelOption } from '../types';
import { PROVIDER_DEFAULTS } from '../lib/storage';
import { fetchSubscriptionStatus, testModelConnection } from '../lib/aiClient';

interface ModelSettingsModalProps {
  isOpen: boolean;
  config: ModelConfig;
  onSave: (nextConfig: ModelConfig) => void;
  onClear: () => void;
  onClose: () => void;
}

const PROVIDER_ORDER: ProviderId[] = ['agy', 'gemini', 'claude', 'openai'];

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
  const [subState, setSubState] = useState<{
    loading: boolean;
    available: boolean | null;
    models: SubscriptionModelOption[];
    message: string;
  }>({
    loading: false,
    available: null,
    models: [],
    message: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setDraft(config);
    setTestState({ status: 'idle', message: '' });
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, config, onClose]);

  useEffect(() => {
    if (!isOpen || draft.provider !== 'agy') return;
    let cancelled = false;
    setSubState((prev) => ({ ...prev, loading: true, message: '로컬 구독 브릿지 상태 확인 중...' }));
    fetchSubscriptionStatus(draft.baseUrl)
      .then((status) => {
        if (cancelled) return;
        setSubState({
          loading: false,
          available: status.available,
          models: status.models,
          message: status.available
            ? status.warning || `로컬 Antigravity 구독 브릿지 준비 완료 (${status.models.length}개 모델 사용 가능)`
            : status.error || '로컬 서버에서 Antigravity CLI를 찾지 못했습니다.',
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setSubState({
          loading: false,
          available: false,
          models: [],
          message: err instanceof Error ? err.message : '로컬 구독 브릿지에 연결할 수 없습니다.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, draft.provider, draft.baseUrl]);

  if (!isOpen) return null;

  const meta = PROVIDER_DEFAULTS[draft.provider];
  const isSubscription = draft.provider === 'agy';
  const agyModelOptions: SubscriptionModelOption[] =
    subState.models.length > 0
      ? subState.models
      : meta.suggestedModels.map((id) => ({ id, label: id }));

  const handleProviderChange = (provider: ProviderId) => {
    const nextMeta = PROVIDER_DEFAULTS[provider];
    setDraft((prev) => ({
      ...prev,
      provider,
      apiKey: provider === config.provider ? config.apiKey : '',
      model: provider === config.provider ? config.model : nextMeta.defaultModel,
      baseUrl: provider === config.provider ? config.baseUrl : nextMeta.defaultBaseUrl,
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
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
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
            <div className="radio-segment is-provider-grid" role="radiogroup" aria-label="AI 모델 공급자">
              {PROVIDER_ORDER.map((provider) => (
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

          {isSubscription ? (
            <>
              <div className="field-block">
                <span className="field-label">로컬 구독 브릿지 상태</span>
                <p
                  className={subState.available === false ? 'inline-error' : 'progress-note'}
                  role={subState.available === false ? 'alert' : 'status'}
                >
                  {subState.message || '로컬 서버에 로그인된 Antigravity 구독 세션을 사용합니다.'}
                </p>
              </div>

              <div className="field-block">
                <label htmlFor="agy-model-select" className="field-label">
                  구독 모델 선택
                </label>
                <select
                  id="agy-model-select"
                  className="text-input"
                  value={
                    agyModelOptions.some((opt) => opt.id === draft.model) ? draft.model : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) {
                      setDraft((prev) => ({ ...prev, model: e.target.value }));
                    }
                  }}
                >
                  {!agyModelOptions.some((opt) => opt.id === draft.model) && (
                    <option value="">직접 입력한 모델 사용</option>
                  )}
                  {agyModelOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label === opt.id ? opt.id : `${opt.label} (${opt.id})`}
                    </option>
                  ))}
                </select>
                <input
                  id="model-name-input"
                  type="text"
                  className="text-input"
                  aria-label="모델 슬러그 직접 입력"
                  value={draft.model}
                  onChange={(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
                  placeholder="gemini-4-neon-medium"
                />
                <p className="field-help">
                  API 키 없이 맥북에어(또는 로컬 서버)의 Antigravity 로그인 계정을 통해 호출합니다.
                </p>
              </div>
            </>
          ) : (
            <>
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
            </>
          )}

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
                disabled={
                  testState.status === 'testing' ||
                  (isSubscription && (subState.loading || subState.available === false))
                }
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
                {isSubscription ? '설정 초기화' : '저장된 키 삭제'}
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
