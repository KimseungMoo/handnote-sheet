import { ModelConfig, ProviderId } from '../types';

const STORAGE_KEY = 'handnote_sheet_model_config_v1';

export const PROVIDER_DEFAULTS: Record<
  ProviderId,
  {
    label: string;
    defaultModel: string;
    suggestedModels: string[];
    defaultBaseUrl: string;
    keyPlaceholder: string;
    note: string;
  }
> = {
  gemini: {
    label: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyPlaceholder: 'AIza...',
    note: '브라우저 CORS를 기본 지원하며 한국어 손필기 인식과 비용 균형이 좋습니다.',
  },
  claude: {
    label: 'Anthropic Claude',
    defaultModel: 'claude-sonnet-4-20250514',
    suggestedModels: ['claude-sonnet-4-20250514', 'claude-opus-4-20250514'],
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    keyPlaceholder: 'sk-ant-...',
    note: '브라우저 직접 호출 허용 헤더를 포함해 프록시 없이 연결하며 문장·도식 구성이 깔끔합니다.',
  },
  openai: {
    label: 'OpenAI 호환',
    defaultModel: 'gpt-4.1-mini',
    suggestedModels: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o'],
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-...',
    note: 'OpenRouter 등 호환 HTTPS 엔드포인트를 입력할 수 있습니다. HTTPS 페이지에서는 http:// 로컬 주소가 차단됩니다.',
  },
};

export function createDefaultModelConfig(provider: ProviderId = 'gemini'): ModelConfig {
  const meta = PROVIDER_DEFAULTS[provider];
  return {
    provider,
    apiKey: '',
    model: meta.defaultModel,
    baseUrl: meta.defaultBaseUrl,
    persistMode: 'local',
  };
}

function safeRead(storage: Storage | undefined): string | null {
  try {
    return storage ? storage.getItem(STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function safeWrite(storage: Storage | undefined, value: string): void {
  try {
    storage?.setItem(STORAGE_KEY, value);
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

function safeRemove(storage: Storage | undefined): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

/**
 * 저장된 모델 연결 설정을 세션 저장소 우선으로 불러옵니다.
 */
export function loadModelConfig(): ModelConfig {
  if (typeof window === 'undefined') {
    return createDefaultModelConfig('gemini');
  }

  const raw = safeRead(window.sessionStorage) ?? safeRead(window.localStorage);
  if (!raw) {
    return createDefaultModelConfig('gemini');
  }

  try {
    const parsed = JSON.parse(raw) as Partial<ModelConfig>;
    const provider: ProviderId =
      parsed.provider === 'claude' || parsed.provider === 'openai' || parsed.provider === 'gemini'
        ? parsed.provider
        : 'gemini';
    const fallback = createDefaultModelConfig(provider);
    return {
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : fallback.model,
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl.trim() : fallback.baseUrl,
      persistMode: parsed.persistMode === 'session' ? 'session' : 'local',
    };
  } catch {
    return createDefaultModelConfig('gemini');
  }
}

/**
 * 선택한 저장 범위(기기 로컬 또는 현재 세션)에만 API 키와 모델 설정을 기록합니다.
 */
export function saveModelConfig(config: ModelConfig): void {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(config);

  if (config.persistMode === 'session') {
    safeRemove(window.localStorage);
    safeWrite(window.sessionStorage, serialized);
  } else {
    safeRemove(window.sessionStorage);
    safeWrite(window.localStorage, serialized);
  }
}

/**
 * 브라우저에 저장된 모든 API 키와 모델 연결 설정을 즉시 지웁니다.
 */
export function clearModelConfig(): ModelConfig {
  if (typeof window !== 'undefined') {
    safeRemove(window.localStorage);
    safeRemove(window.sessionStorage);
  }
  return createDefaultModelConfig('gemini');
}
