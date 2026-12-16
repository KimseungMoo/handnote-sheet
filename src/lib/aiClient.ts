import {
  InputNoteItem,
  ModelConfig,
  SheetThemeId,
  SubscriptionCliId,
  SubscriptionProviderStatus,
  SubscriptionStatus,
  SummarySheetData,
} from '../types';
import { getSubscriptionCli, isSubscriptionProvider } from './storage';
import { buildThemeConceptSvg, hasDrawableSvgPrimitives, sanitizeSvgMarkup } from './svgSketch';
import { DEFAULT_SHEET_THEME } from './themes';

const SYSTEM_INSTRUCTION = `당신은 거친 손필기와 단편 메모를 한눈에 복습하기 좋은 시각 요약 시트로 정리하는 편집 디자이너입니다.
반드시 아래 규칙을 지켜 순수 JSON 객체 하나만 응답하세요.

규칙:
1. 주제가 따로 주어지지 않았으면 필기 속 키워드와 도해를 근거로 주제를 추론해 resolvedTopic에 적고 topicInferred를 true로 둡니다. 주제가 주어졌으면 그 주제를 우선 반영하고 topicInferred를 false로 둡니다.
2. 원문의 핵심만 빠뜨리지 말고, 급히 적느라 생략된 논리나 배경 맥락은 자연스러운 한국어로 알차게 보강합니다.
3. 문장에는 긴 대시 기호나 과장된 AI 상투어("혁신적", "원활한", "재정의")를 쓰지 않습니다.
4. 원본이 텍스트만 있거나 그림이 전혀 없는 글씨 필기여도, 핵심 구조·흐름·비교를 이해하기 쉽게 보여주는 벡터 SVG 도식을 diagram.svg에 반드시 생성합니다.
5. diagram.svg 규칙:
   - 반드시 viewBox="0 0 680 230"을 사용합니다.
   - rect, circle, ellipse, line, polygon, path, text만 사용하고 외부 이미지나 script, foreignObject는 금지합니다.
   - 동일한 사각형 박스 4개를 가로로 일렬 배치하는 단조로운 흐름도는 피하고, 주제 성격에 맞는 분기 수렴, 대조 분할, 좌표 배치, 순환 화살표 등 정보 구조가 드러나는 구도를 3~5개 핵심 요소 이내로 그립니다.
   - 선 색상은 #16263E 또는 #C83E2B(강조)을 쓰고, 모든 한글 라벨 text는 font-size="16" 이상으로 겹치지 않게 배치합니다.

응답 JSON 스키마:
{
  "title": "한눈에 들어오는 시트 제목 (24자 내외)",
  "resolvedTopic": "추론 또는 지정된 주제 (12자 내외)",
  "topicInferred": true,
  "takeaway": "이 필기 한 장의 핵심 결론 1~2문장",
  "diagram": {
    "title": "도식 소제목",
    "caption": "도식 한 줄 설명",
    "svg": "<svg viewBox=\\"0 0 680 230\\" xmlns=\\"http://www.w3.org/2000/svg\\">...</svg>"
  },
  "sections": [
    {
      "cue": "좌측 여백 핵심 키워드 (2~5단어)",
      "heading": "단락 소제목",
      "body": "필기 핵심과 보강된 설명을 자연스럽게 엮은 본문 2~3문장",
      "points": ["기억할 세부 포인트 1", "기억할 세부 포인트 2"],
      "isSupplement": false
    }
  ]
}`;

function buildUserPrompt(params: {
  item: InputNoteItem;
  userTopic: string;
  previousSheet?: SummarySheetData;
  revisionRequest?: string;
}): string {
  const { item, userTopic, previousSheet, revisionRequest } = params;
  const parts: string[] = [];

  if (userTopic.trim()) {
    parts.push(`사용자가 지정한 주제: ${userTopic.trim()}`);
  } else {
    parts.push('사용자가 주제를 비워 두었습니다. 필기 내용을 보고 주제를 직접 판단해 주세요.');
  }

  if (item.kind === 'text' && item.rawText) {
    parts.push(
      '아래는 그림 없이 텍스트로만 입력된 원본 메모입니다. 텍스트 요약뿐 아니라 핵심 구조를 설명하는 시각화 도식(diagram.svg)을 반드시 만들어 넣어 주세요.'
    );
    parts.push(`원본 텍스트 메모:\n${item.rawText}`);
  } else {
    parts.push(
      `첨부된 필기 이미지(${item.label})를 해독해 요약 시트를 만들어 주세요. 이미지 안에 글자만 있고 그림이 없더라도 핵심 개념 흐름을 시각화한 도식(diagram.svg)을 반드시 함께 생성해 주세요.`
    );
  }

  if (previousSheet) {
    parts.push(`기존에 생성된 시트 JSON:\n${JSON.stringify(previousSheet)}`);
    if (revisionRequest && revisionRequest.trim()) {
      parts.push(
        `사용자의 다시 생성 요청사항: ${revisionRequest.trim()}\n위 요청사항을 최우선으로 반영해 이 시트를 새로 작성하세요.`
      );
    } else {
      parts.push('사용자가 추가 요청 없이 다시 생성을 눌렀습니다. 더 명확한 구조와 새로운 도식 배치로 개선해 주세요.');
    }
  }

  return parts.join('\n\n');
}

function stripEmDash(text: string): string {
  return text.replace(/\u2014/g, ', ').replace(/\s+\u2013\s+/g, ', ').trim();
}

function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('모델 응답에서 유효한 JSON 객체를 찾지 못했습니다.');
  }
  return candidate.slice(start, end + 1);
}

/**
 * 모델이 반환한 원시 JSON 텍스트를 검증·정규화하고 안전한 SVG 도식을 준비합니다.
 */
export function parseSheetJson(
  rawText: string,
  fallbackLabel = '요약 노트',
  userTopic = '',
  theme: SheetThemeId = DEFAULT_SHEET_THEME
): SummarySheetData {
  const jsonText = extractJsonString(rawText);
  const parsed = JSON.parse(jsonText) as Partial<SummarySheetData>;

  const title = stripEmDash(
    typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : fallbackLabel
  );
  const resolvedTopic = stripEmDash(
    typeof parsed.resolvedTopic === 'string' && parsed.resolvedTopic.trim()
      ? parsed.resolvedTopic
      : userTopic.trim() || '자동 정리 주제'
  );
  const topicInferred =
    typeof parsed.topicInferred === 'boolean' ? parsed.topicInferred : !userTopic.trim();
  const takeaway = stripEmDash(
    typeof parsed.takeaway === 'string' && parsed.takeaway.trim()
      ? parsed.takeaway
      : '필기의 핵심 흐름을 한눈에 볼 수 있게 정리했습니다.'
  );

  const rawSections = Array.isArray(parsed.sections) ? parsed.sections : [];
  const sections = rawSections
    .filter((sec) => sec && (sec.heading || sec.body || (Array.isArray(sec.points) && sec.points.length > 0)))
    .map((sec, idx) => ({
      cue: stripEmDash(
        typeof sec.cue === 'string' && sec.cue.trim() ? sec.cue : `핵심 ${idx + 1}`
      ),
      heading: stripEmDash(
        typeof sec.heading === 'string' && sec.heading.trim() ? sec.heading : `요약 단락 ${idx + 1}`
      ),
      body: stripEmDash(typeof sec.body === 'string' ? sec.body : ''),
      points: Array.isArray(sec.points)
        ? sec.points.map((p) => stripEmDash(String(p))).filter(Boolean)
        : [],
      isSupplement: Boolean(sec.isSupplement),
    }));

  if (sections.length === 0) {
    sections.push({
      cue: '핵심 내용',
      heading: title,
      body: takeaway,
      points: [],
      isSupplement: false,
    });
  }

  const rawDiagram = parsed.diagram ?? { title: '', caption: '', svg: '' };
  const rawSvgString = typeof rawDiagram.svg === 'string' ? rawDiagram.svg.trim() : '';
  const sanitizedRawSvg = rawSvgString.includes('<svg') ? sanitizeSvgMarkup(rawSvgString) : '';
  const safeSvg = hasDrawableSvgPrimitives(sanitizedRawSvg)
    ? sanitizedRawSvg
    : buildThemeConceptSvg(theme, { title, sections });

  return {
    title,
    resolvedTopic,
    topicInferred,
    takeaway,
    diagram: {
      title: stripEmDash(
        typeof rawDiagram.title === 'string' && rawDiagram.title.trim()
          ? rawDiagram.title
          : '핵심 구조 도식'
      ),
      caption: stripEmDash(
        typeof rawDiagram.caption === 'string' && rawDiagram.caption.trim()
          ? rawDiagram.caption
          : '필기 내용을 바탕으로 구성한 개념 연결 흐름입니다.'
      ),
      svg: safeSvg,
    },
    sections,
  };
}

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('이미지 데이터 URL 형식이 올바르지 않습니다.');
  }
  return { mimeType: match[1], base64: match[2] };
}

function normalizeBaseUrl(baseUrl: string, fallback: string): string {
  const trimmed = (baseUrl || fallback).trim().replace(/\/+$/, '');
  return trimmed;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as { error?: string | { message?: string }; message?: string };
    const errorField = typeof parsed?.error === 'string' ? parsed.error : parsed?.error?.message;
    return errorField || parsed?.message || `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

async function callGemini(
  config: ModelConfig,
  userPrompt: string,
  imageDataUrl?: string,
  expectJson = true
): Promise<string> {
  const base = normalizeBaseUrl(
    config.baseUrl,
    'https://generativelanguage.googleapis.com/v1beta'
  );
  const endpoint = `${base}/models/${encodeURIComponent(config.model)}:generateContent`;

  const parts: Array<Record<string, unknown>> = [{ text: userPrompt }];
  if (imageDataUrl) {
    const { mimeType, base64 } = splitDataUrl(imageDataUrl);
    parts.push({ inlineData: { mimeType, data: base64 } });
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': config.apiKey.trim(),
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.4,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini 호출 실패: ${await readErrorMessage(res)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!text) {
    throw new Error('Gemini 응답이 비어 있습니다.');
  }
  return text;
}

async function callClaude(
  config: ModelConfig,
  userPrompt: string,
  imageDataUrl?: string
): Promise<string> {
  const base = normalizeBaseUrl(config.baseUrl, 'https://api.anthropic.com/v1');
  const endpoint = `${base}/messages`;

  const content: Array<Record<string, unknown>> = [];
  if (imageDataUrl) {
    const { mimeType, base64 } = splitDataUrl(imageDataUrl);
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: mimeType, data: base64 },
    });
  }
  content.push({ type: 'text', text: userPrompt });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey.trim(),
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 4096,
      system: SYSTEM_INSTRUCTION,
      messages: [{ role: 'user', content }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Claude 호출 실패: ${await readErrorMessage(res)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = data.content?.filter((c) => c.type === 'text').map((c) => c.text || '').join('') || '';
  if (!text) {
    throw new Error('Claude 응답이 비어 있습니다.');
  }
  return text;
}

async function callOpenAiCompatible(
  config: ModelConfig,
  userPrompt: string,
  imageDataUrl?: string,
  expectJson = true
): Promise<string> {
  const base = normalizeBaseUrl(config.baseUrl, 'https://api.openai.com/v1');
  const endpoint = `${base}/chat/completions`;

  const userContent: Array<Record<string, unknown>> = [{ type: 'text', text: userPrompt }];
  if (imageDataUrl) {
    userContent.push({
      type: 'image_url',
      image_url: { url: imageDataUrl },
    });
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.4,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        { role: 'user', content: userContent },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`API 호출 실패: ${await readErrorMessage(res)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || '';
  if (!text) {
    throw new Error('모델 응답이 비어 있습니다.');
  }
  return text;
}

function resolveSubscriptionEndpoint(baseUrl: string, path: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  return trimmed ? `${trimmed}${path}` : path;
}

function normalizeSubProviderStatus(
  raw: Partial<SubscriptionProviderStatus> | undefined,
  fallbackModel: string
): SubscriptionProviderStatus {
  return {
    available: Boolean(raw?.available),
    defaultModel: typeof raw?.defaultModel === 'string' && raw.defaultModel ? raw.defaultModel : fallbackModel,
    models: Array.isArray(raw?.models) ? raw.models : [],
    warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    error: typeof raw?.error === 'string' ? raw.error : undefined,
  };
}

/**
 * 로컬 서버의 구독 AI 브릿지(Antigravity, Claude, Codex) 가용 여부와 모델 목록을 조회합니다.
 */
export async function fetchSubscriptionStatus(baseUrl = ''): Promise<SubscriptionStatus> {
  const endpoint = resolveSubscriptionEndpoint(baseUrl, '/api/subscription/status');
  const res = await fetch(endpoint, { method: 'GET', cache: 'no-store' });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.toLowerCase().includes('application/json')) {
    throw new Error('로컬 서버 환경이 아니거나 구독 AI 브릿지를 사용할 수 없습니다.');
  }
  const parsed = (await res.json()) as {
    available?: boolean;
    providers?: Partial<Record<SubscriptionCliId, Partial<SubscriptionProviderStatus>>>;
  };
  const providers: Record<SubscriptionCliId, SubscriptionProviderStatus> = {
    agy: normalizeSubProviderStatus(parsed.providers?.agy, 'gemini-4-neon-medium'),
    claude: normalizeSubProviderStatus(parsed.providers?.claude, 'sonnet'),
    codex: normalizeSubProviderStatus(parsed.providers?.codex, 'gpt-5.4'),
  };
  return {
    available: Boolean(parsed.available),
    providers,
  };
}

async function callSubscriptionCli(
  config: ModelConfig,
  userPrompt: string,
  imageDataUrl?: string,
  mode: 'generate' | 'test' = 'generate'
): Promise<string> {
  const cli = getSubscriptionCli(config.provider);
  if (!cli) {
    throw new Error('구독 AI 공급자 설정이 올바르지 않습니다.');
  }
  const endpoint = resolveSubscriptionEndpoint(config.baseUrl, '/api/subscription/generate');
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      cli,
      model: config.model.trim(),
      systemInstruction: mode === 'generate' ? SYSTEM_INSTRUCTION : '',
      userPrompt,
      imageDataUrl: imageDataUrl ?? null,
      mode,
    }),
  });

  if (!res.ok) {
    const detail = await readErrorMessage(res);
    throw new Error(`구독 AI 호출 실패: ${detail}`);
  }

  const data = (await res.json()) as { ok?: boolean; text?: string; error?: string };
  if (!data.ok || !data.text) {
    throw new Error(data.error || '구독 AI 응답이 비어 있습니다.');
  }
  return data.text;
}

async function dispatchModelCall(
  config: ModelConfig,
  userPrompt: string,
  imageDataUrl?: string,
  expectJson = true
): Promise<string> {
  if (!config.model.trim()) {
    throw new Error('사용할 모델 이름을 입력해 주세요.');
  }
  if (isSubscriptionProvider(config.provider)) {
    return callSubscriptionCli(config, userPrompt, imageDataUrl, 'generate');
  }
  if (!config.apiKey.trim()) {
    throw new Error('API 키가 비어 있습니다. 상단 "모델 연결"에서 키를 먼저 입력해 주세요.');
  }

  if (config.provider === 'gemini') {
    return callGemini(config, userPrompt, imageDataUrl, expectJson);
  }
  if (config.provider === 'claude') {
    return callClaude(config, userPrompt, imageDataUrl);
  }
  return callOpenAiCompatible(config, userPrompt, imageDataUrl, expectJson);
}

/**
 * 단일 손필기 이미지 또는 텍스트 메모를 요약 시트 JSON으로 생성(또는 요청사항 반영 재생성)합니다.
 */
export async function generateSummarySheet(params: {
  item: InputNoteItem;
  userTopic: string;
  config: ModelConfig;
  theme?: SheetThemeId;
  previousSheet?: SummarySheetData;
  revisionRequest?: string;
}): Promise<SummarySheetData> {
  const prompt = buildUserPrompt(params);
  const raw = await dispatchModelCall(params.config, prompt, params.item.imageDataUrl, true);
  return parseSheetJson(raw, params.item.label, params.userTopic, params.theme ?? DEFAULT_SHEET_THEME);
}

/**
 * 현재 설정된 공급자·모델·API 키(또는 로컬 구독 브릿지)가 정상 호출되는지 짧은 핑으로 확인합니다.
 */
export async function testModelConnection(config: ModelConfig): Promise<string> {
  if (!config.model.trim()) {
    throw new Error('사용할 모델 이름을 먼저 선택하거나 입력해 주세요.');
  }

  if (isSubscriptionProvider(config.provider)) {
    await callSubscriptionCli(
      config,
      '연결 확인입니다. "확인" 한 단어만 답하세요.',
      undefined,
      'test'
    );
    return `구독 AI (${config.model}) 연결 확인 완료`;
  }

  if (!config.apiKey.trim()) {
    throw new Error('연결 테스트를 하려면 API 키를 먼저 입력해 주세요.');
  }

  if (config.provider === 'gemini') {
    const base = normalizeBaseUrl(
      config.baseUrl,
      'https://generativelanguage.googleapis.com/v1beta'
    );
    const res = await fetch(`${base}/models/${encodeURIComponent(config.model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: '연결 확인입니다. "확인" 한 단어만 답하세요.' }] }],
        generationConfig: { maxOutputTokens: 16 },
      }),
    });
    if (!res.ok) throw new Error(await readErrorMessage(res));
    return `${config.model} 연결 확인 완료`;
  }

  if (config.provider === 'claude') {
    const base = normalizeBaseUrl(config.baseUrl, 'https://api.anthropic.com/v1');
    const res = await fetch(`${base}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 16,
        messages: [{ role: 'user', content: '연결 확인입니다. "확인" 한 단어만 답하세요.' }],
      }),
    });
    if (!res.ok) throw new Error(await readErrorMessage(res));
    return `${config.model} 연결 확인 완료`;
  }

  const base = normalizeBaseUrl(config.baseUrl, 'https://api.openai.com/v1');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 16,
      messages: [{ role: 'user', content: '연결 확인입니다. "확인" 한 단어만 답하세요.' }],
    }),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return `${config.model} 연결 확인 완료`;
}
