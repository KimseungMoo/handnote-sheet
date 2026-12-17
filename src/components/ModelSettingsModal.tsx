import React, { useEffect, useState } from 'react';
import {
  ConnectionMode,
  ModelConfig,
  ProviderId,
  SubscriptionModelOption,
  SubscriptionStatus,
} from '../types';
import {
  API_KEY_PROVIDERS,
  getSubscriptionCli,
  isSubscriptionProvider,
  PROVIDER_DEFAULTS,
  SUBSCRIPTION_PROVIDERS,
} from '../lib/storage';
import { fetchSubscriptionStatus, testModelConnection } from '../lib/aiClient';
import { EN_PROVIDER_NOTES, EN_PROVIDER_SHORT_LABELS, Locale } from '../lib/i18n';

interface ModelSettingsModalProps {
  locale: Locale;
  isOpen: boolean;
  config: ModelConfig;
  onSave: (nextConfig: ModelConfig) => void;
  onClear: () => void;
  onClose: () => void;
}

export const ModelSettingsModal: React.FC<ModelSettingsModalProps> = ({
  locale,
  isOpen,
  config,
  onSave,
  onClear,
  onClose,
}) => {
  const isEn = locale === 'en';
  const [draft, setDraft] = useState<ModelConfig>(config);
  const [testState, setTestState] = useState<{ status: 'idle' | 'testing' | 'ok' | 'err'; message: string }>({
    status: 'idle',
    message: '',
  });
  const [subFetch, setSubFetch] = useState<{
    loading: boolean;
    status: SubscriptionStatus | null;
    error: string;
  }>({
    loading: false,
    status: null,
    error: '',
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

  const connectionMode: ConnectionMode = isSubscriptionProvider(draft.provider)
    ? 'subscription'
    : 'api-key';

  useEffect(() => {
    if (!isOpen || connectionMode !== 'subscription') return;
    let cancelled = false;
    setSubFetch({ loading: true, status: null, error: '' });
    fetchSubscriptionStatus(draft.baseUrl)
      .then((status) => {
        if (cancelled) return;
        setSubFetch({ loading: false, status, error: '' });
      })
      .catch((err) => {
        if (cancelled) return;
        setSubFetch({
          loading: false,
          status: null,
          error: err instanceof Error ? err.message : '로컬 구독 브릿지에 연결할 수 없습니다.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, connectionMode, draft.baseUrl]);

  if (!isOpen) return null;

  const meta = PROVIDER_DEFAULTS[draft.provider];
  const isSubscription = connectionMode === 'subscription';
  const activeCli = getSubscriptionCli(draft.provider);
  const activeCliStatus =
    activeCli && subFetch.status ? subFetch.status.providers[activeCli] : null;
  const subModelOptions: SubscriptionModelOption[] =
    activeCliStatus && activeCliStatus.models.length > 0
      ? activeCliStatus.models
      : meta.suggestedModels.map((id) => ({ id, label: id }));

  const subStatusMessage = subFetch.loading
    ? isEn
      ? 'Checking local subscription bridge...'
      : '로컬 구독 브릿지 상태 확인 중...'
    : subFetch.error
      ? subFetch.error
      : activeCliStatus
        ? activeCliStatus.available
          ? activeCliStatus.warning ||
            (isEn
              ? `${EN_PROVIDER_SHORT_LABELS[draft.provider]} local CLI ready (${subModelOptions.length} models available)`
              : `${meta.shortLabel} 로컬 CLI 준비 완료 (${subModelOptions.length}개 모델 선택 가능)`)
          : activeCliStatus.error ||
            (isEn
              ? `${EN_PROVIDER_SHORT_LABELS[draft.provider]} CLI was not found on this local server.`
              : `로컬 서버에서 ${meta.shortLabel} CLI를 찾지 못했습니다.`)
        : isEn
          ? 'Uses the subscription AI CLI logged in on this local server.'
          : '로컬 서버에 로그인된 구독 AI 세션을 사용합니다.';

  const isActiveSubUnavailable =
    isSubscription && (Boolean(subFetch.error) || activeCliStatus?.available === false);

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

  const handleConnectionModeChange = (mode: ConnectionMode) => {
    if (mode === connectionMode) return;
    const defaultTarget: ProviderId = mode === 'subscription' ? 'sub-agy' : 'gemini';
    const target =
      (mode === 'subscription' && isSubscriptionProvider(config.provider)) ||
      (mode === 'api-key' && !isSubscriptionProvider(config.provider))
        ? config.provider
        : defaultTarget;
    handleProviderChange(target);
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

  const visibleProviders = isSubscription ? SUBSCRIPTION_PROVIDERS : API_KEY_PROVIDERS;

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
            {isEn ? 'AI Model Settings' : 'AI 모델 연결 설정'}
          </h2>
          <button type="button" className="text-link-btn" onClick={onClose}>
            {isEn ? 'Close' : '닫기'}
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSaveAndClose}>
          <div className="field-block">
            <span className="field-label">{isEn ? 'Connection Mode' : '연결 방식'}</span>
            <div className="radio-segment is-full" role="radiogroup" aria-label={isEn ? 'AI Connection Mode' : 'AI 연결 방식'}>
              <label
                className={isSubscription ? 'radio-seg-item is-checked' : 'radio-seg-item'}
              >
                <input
                  type="radio"
                  name="connection-mode"
                  checked={isSubscription}
                  onChange={() => handleConnectionModeChange('subscription')}
                />
                <span>{isEn ? 'Subscription AI (Local CLI)' : '구독 AI (로컬 CLI)'}</span>
              </label>
              <label
                className={!isSubscription ? 'radio-seg-item is-checked' : 'radio-seg-item'}
              >
                <input
                  type="radio"
                  name="connection-mode"
                  checked={!isSubscription}
                  onChange={() => handleConnectionModeChange('api-key')}
                />
                <span>{isEn ? 'Direct API Key' : 'API 키 직접 연결'}</span>
              </label>
            </div>
          </div>

          <div className="field-block">
            <span className="field-label">
              {isSubscription
                ? isEn
                  ? 'Subscription Provider'
                  : '구독 공급자 선택'
                : isEn
                  ? 'API Provider'
                  : 'API 공급자 선택'}
            </span>
            <div className="radio-segment is-full" role="radiogroup" aria-label={isEn ? 'AI Model Provider' : 'AI 모델 공급자'}>
              {visibleProviders.map((provider) => (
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
                  <span>{isEn ? EN_PROVIDER_SHORT_LABELS[provider] : PROVIDER_DEFAULTS[provider].shortLabel}</span>
                </label>
              ))}
            </div>
            <p className="field-help">{isEn ? EN_PROVIDER_NOTES[draft.provider] : meta.note}</p>
          </div>

          {isSubscription ? (
            <>
              <div className="field-block">
                <span className="field-label">{isEn ? 'Local Bridge Status' : '로컬 구독 브릿지 상태'}</span>
                <p
                  className={isActiveSubUnavailable ? 'inline-error' : 'progress-note'}
                  role={isActiveSubUnavailable ? 'alert' : 'status'}
                >
                  {subStatusMessage}
                </p>
              </div>

              <div className="field-block">
                <label htmlFor="sub-model-select" className="field-label">
                  {isEn ? 'Subscription Model' : '구독 모델 선택'}
                </label>
                <select
                  id="sub-model-select"
                  className="text-input"
                  value={
                    subModelOptions.some((opt) => opt.id === draft.model) ? draft.model : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) {
                      setDraft((prev) => ({ ...prev, model: e.target.value }));
                    }
                  }}
                >
                  {!subModelOptions.some((opt) => opt.id === draft.model) && (
                    <option value="">{isEn ? 'Use custom model slug' : '직접 입력한 모델 사용'}</option>
                  )}
                  {subModelOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label === opt.id ? opt.id : `${opt.label} (${opt.id})`}
                    </option>
                  ))}
                </select>
                <input
                  id="model-name-input"
                  type="text"
                  className="text-input"
                  aria-label={isEn ? 'Custom model slug' : '모델 슬러그 직접 입력'}
                  value={draft.model}
                  onChange={(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
                  placeholder={meta.defaultModel}
                />
                <p className="field-help">
                  {isEn
                    ? 'Calls your logged-in subscription CLI on the local server with no API key required.'
                    : 'API 키 없이 로컬 서버에 로그인된 구독 AI CLI 세션을 통해 호출합니다.'}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="field-block">
                <label htmlFor="api-key-input" className="field-label">
                  {isEn ? 'API Key' : 'API 키'}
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
                  {isEn ? 'Model Name' : '모델 이름'}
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
                  {isEn ? 'Endpoint Base URL' : '엔드포인트 Base URL'}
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
                  <span className="merge-option-title">
                    {isEn ? 'Clear key when closing this tab' : '현재 브라우저 탭 닫으면 키 지우기'}
                  </span>
                  <span className="merge-option-desc">
                    {draft.persistMode === 'session'
                      ? isEn
                        ? 'Stored temporarily in sessionStorage only.'
                        : '세션 저장소(sessionStorage)에만 임시 보관합니다.'
                      : isEn
                        ? 'Stored in localStorage on this device and never sent to any backend.'
                        : '기기 로컬 저장소(localStorage)에 보관하며 외부 서버로 보내지 않습니다.'}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label={isEn ? 'Clear key when closing this tab' : '현재 브라우저 탭 닫으면 키 지우기'}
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
                  (isSubscription && (subFetch.loading || isActiveSubUnavailable))
                }
              >
                {isEn ? 'Test Connection' : '연결 확인'}
              </button>
              <button
                type="button"
                className="text-link-btn is-danger"
                onClick={() => {
                  onClear();
                  onClose();
                }}
              >
                {isSubscription
                  ? isEn
                    ? 'Reset'
                    : '설정 초기화'
                  : isEn
                    ? 'Clear Saved Key'
                    : '저장된 키 삭제'}
              </button>
            </div>

            <button type="submit" className="primary-cta modal-save-btn">
              {isEn ? 'Save Settings' : '설정 저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
