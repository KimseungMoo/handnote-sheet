import { InputNoteItem, ReviewSheetItem, SheetThemeId, SummarySheetData } from '../types';
import { DEFAULT_SHEET_THEME } from './themes';
import { Locale } from './i18n';

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const RAG_CONVERGE_DIAGRAM_SVG = `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="rag-ink-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#122033" />
    </marker>
    <marker id="rag-accent-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#1B4FD8" />
    </marker>
  </defs>
  <rect x="28" y="34" width="134" height="58" rx="4" fill="#FFFFFF" stroke="#122033" stroke-width="1.6" />
  <text x="95" y="59" text-anchor="middle" font-size="14" font-weight="700" fill="#122033">원본 문서 청킹</text>
  <text x="95" y="79" text-anchor="middle" font-size="12" fill="#4A5B70">문단 단위 분할·겹침</text>
  <line x1="164" y1="63" x2="196" y2="63" stroke="#122033" stroke-width="1.6" marker-end="url(#rag-ink-arrow)" />
  <ellipse cx="268" cy="63" rx="66" ry="30" fill="#EFF6FF" stroke="#1B4FD8" stroke-width="1.7" />
  <text x="268" y="60" text-anchor="middle" font-size="14" font-weight="700" fill="#1B4FD8">벡터 DB 색인</text>
  <text x="268" y="79" text-anchor="middle" font-size="11.5" fill="#4A5B70">의미 좌표 저장</text>

  <rect x="28" y="140" width="134" height="54" rx="4" fill="#FEF9C3" stroke="#122033" stroke-width="1.6" />
  <text x="95" y="164" text-anchor="middle" font-size="14" font-weight="700" fill="#122033">사용자 질문 입력</text>
  <text x="95" y="183" text-anchor="middle" font-size="12" fill="#4A5B70">유사 청크 Top-K 탐색</text>

  <path d="M 334 63 Q 354 63 358 96" fill="none" stroke="#1B4FD8" stroke-width="1.6" marker-end="url(#rag-accent-arrow)" />
  <path d="M 164 167 L 340 167 Q 356 167 358 134" fill="none" stroke="#122033" stroke-width="1.6" marker-end="url(#rag-ink-arrow)" />

  <rect x="364" y="78" width="140" height="72" rx="4" fill="#FFFFFF" stroke="#1B4FD8" stroke-width="1.8" />
  <text x="434" y="108" text-anchor="middle" font-size="14.5" font-weight="700" fill="#122033">프롬프트 결합</text>
  <text x="434" y="131" text-anchor="middle" font-size="12" fill="#1B4FD8">질문 + 검색 근거 고정</text>

  <line x1="506" y1="114" x2="534" y2="114" stroke="#1B4FD8" stroke-width="1.8" marker-end="url(#rag-accent-arrow)" />
  <path d="M 542 72 L 542 156" fill="none" stroke="#1B4FD8" stroke-width="2.4" />
  <text x="554" y="106" font-size="15" font-weight="700" fill="#122033">근거 응답</text>
  <text x="554" y="128" font-size="12" fill="#1B4FD8">환각 억제 · 최신 반영</text>
</svg>`;

const HTTP_CACHE_BRANCH_DIAGRAM_SVG = `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="http-ink-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#122033" />
    </marker>
    <marker id="http-accent-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#1B4FD8" />
    </marker>
  </defs>
  <rect x="24" y="60" width="164" height="106" rx="4" fill="#FFFFFF" stroke="#122033" stroke-width="1.6" />
  <text x="106" y="94" text-anchor="middle" font-size="15" font-weight="700" fill="#122033">브라우저 캐시</text>
  <text x="106" y="118" text-anchor="middle" font-size="12" fill="#4A5B70">max-age 만료 후</text>
  <text x="106" y="142" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1B4FD8">If-None-Match 전송</text>

  <line x1="190" y1="113" x2="278" y2="113" stroke="#1B4FD8" stroke-width="1.8" marker-end="url(#http-accent-arrow)" />
  <text x="234" y="100" text-anchor="middle" font-size="12" fill="#4A5B70">ETag 전달</text>

  <ellipse cx="356" cy="113" rx="68" ry="42" fill="#EFF6FF" stroke="#1B4FD8" stroke-width="1.7" />
  <text x="356" y="108" text-anchor="middle" font-size="15" font-weight="700" fill="#1B4FD8">원본 서버 대조</text>
  <text x="356" y="130" text-anchor="middle" font-size="12" fill="#4A5B70">현재 파일 지문 비교</text>

  <path d="M 424 96 Q 466 64 504 62" fill="none" stroke="#1B4FD8" stroke-width="1.8" marker-end="url(#http-accent-arrow)" />
  <text x="464" y="63" text-anchor="middle" font-size="12" font-weight="700" fill="#1B4FD8">일치</text>
  <rect x="512" y="34" width="144" height="64" rx="4" fill="#FEF9C3" stroke="#122033" stroke-width="1.6" />
  <text x="584" y="62" text-anchor="middle" font-size="15" font-weight="700" fill="#122033">304 본문 생략</text>
  <text x="584" y="83" text-anchor="middle" font-size="12" fill="#4A5B70">로컬 캐시 즉시 재사용</text>

  <path d="M 424 130 Q 466 162 504 164" fill="none" stroke="#122033" stroke-width="1.8" marker-end="url(#http-ink-arrow)" />
  <text x="464" y="176" text-anchor="middle" font-size="12" font-weight="700" fill="#122033">변경됨</text>
  <rect x="512" y="132" width="144" height="64" rx="4" fill="#FFFFFF" stroke="#122033" stroke-width="1.6" />
  <text x="584" y="160" text-anchor="middle" font-size="15" font-weight="700" fill="#122033">200 새 본문</text>
  <text x="584" y="181" text-anchor="middle" font-size="12" fill="#4A5B70">새 파일·ETag 발급</text>
</svg>`;

const RAW_HANDNOTE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 270">
  <rect width="420" height="270" fill="#FBF8F0" />
  <path d="M 22 44 C 70 26, 200 28, 222 44 C 232 58, 178 68, 92 66 C 34 65, 16 56, 22 44 Z" fill="none" stroke="#C83E2B" stroke-width="2" stroke-dasharray="5 3" />
  <text x="38" y="51" font-size="21" font-weight="700" fill="#16263E" font-family="Gaegu, cursive">RAG = 검색증강</text>
  <text x="255" y="42" font-size="15" fill="#5B6577" font-family="Gaegu, cursive">영상 12:40 필기</text>
  <path d="M 24 98 L 96 95 L 98 138 L 26 142 Z" fill="#F7EFE0" stroke="#16263E" stroke-width="2" />
  <text x="44" y="124" font-size="18" fill="#16263E" font-family="Gaegu, cursive">질문</text>
  <path d="M 102 117 Q 126 106 146 118" fill="none" stroke="#16263E" stroke-width="2.2" />
  <ellipse cx="195" cy="118" rx="44" ry="25" fill="#EEE9DC" stroke="#C83E2B" stroke-width="2" />
  <text x="166" y="124" font-size="18" fill="#C83E2B" font-family="Gaegu, cursive">벡터 DB</text>
  <path d="M 243 119 Q 270 128 292 115" fill="none" stroke="#16263E" stroke-width="2.2" />
  <path d="M 298 94 L 388 97 L 384 140 L 296 138 Z" fill="#FFFFFF" stroke="#16263E" stroke-width="2" />
  <text x="323" y="123" font-size="18" fill="#16263E" font-family="Gaegu, cursive">LLM</text>
  <path d="M 60 150 C 75 186, 305 188, 336 146" fill="none" stroke="#5B6577" stroke-width="1.8" stroke-dasharray="4 3" />
  <text x="142" y="190" font-size="16" fill="#C83E2B" font-family="Gaegu, cursive">프롬프트에 끼워넣기!</text>
  <text x="26" y="226" font-size="17" fill="#16263E" font-family="Gaegu, cursive">- 청킹 크기 중요 (문맥 끊기면 X)</text>
  <text x="26" y="248" font-size="17" fill="#16263E" font-family="Gaegu, cursive">- 임베딩 = 숫자 배열 변환 -> 환각 ↓↓</text>
</svg>`;

const RAG_CONVERGE_DIAGRAM_SVG_EN = `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="rag-en-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#122033" />
    </marker>
    <marker id="rag-en-acc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#1B4FD8" />
    </marker>
  </defs>
  <rect x="28" y="34" width="134" height="58" rx="4" fill="#FFFFFF" stroke="#122033" stroke-width="1.6" />
  <text x="95" y="59" text-anchor="middle" font-size="14" font-weight="700" fill="#122033">Doc Chunking</text>
  <text x="95" y="79" text-anchor="middle" font-size="12" fill="#4A5B70">Split with overlap</text>
  <line x1="164" y1="63" x2="196" y2="63" stroke="#122033" stroke-width="1.6" marker-end="url(#rag-en-ink)" />
  <ellipse cx="268" cy="63" rx="66" ry="30" fill="#EFF6FF" stroke="#1B4FD8" stroke-width="1.7" />
  <text x="268" y="60" text-anchor="middle" font-size="14" font-weight="700" fill="#1B4FD8">Vector Index</text>
  <text x="268" y="79" text-anchor="middle" font-size="11.5" fill="#4A5B70">Semantic vectors</text>

  <rect x="28" y="140" width="134" height="54" rx="4" fill="#FEF9C3" stroke="#122033" stroke-width="1.6" />
  <text x="95" y="164" text-anchor="middle" font-size="14" font-weight="700" fill="#122033">User Query</text>
  <text x="95" y="183" text-anchor="middle" font-size="12" fill="#4A5B70">Top-K nearest search</text>

  <path d="M 334 63 Q 354 63 358 96" fill="none" stroke="#1B4FD8" stroke-width="1.6" marker-end="url(#rag-en-acc)" />
  <path d="M 164 167 L 340 167 Q 356 167 358 134" fill="none" stroke="#122033" stroke-width="1.6" marker-end="url(#rag-en-ink)" />

  <rect x="364" y="78" width="140" height="72" rx="4" fill="#FFFFFF" stroke="#1B4FD8" stroke-width="1.8" />
  <text x="434" y="108" text-anchor="middle" font-size="14.5" font-weight="700" fill="#122033">Prompt Merge</text>
  <text x="434" y="131" text-anchor="middle" font-size="12" fill="#1B4FD8">Query + Grounded ctx</text>

  <line x1="506" y1="114" x2="534" y2="114" stroke="#1B4FD8" stroke-width="1.8" marker-end="url(#rag-en-acc)" />
  <path d="M 542 72 L 542 156" fill="none" stroke="#1B4FD8" stroke-width="2.4" />
  <text x="554" y="106" font-size="15" font-weight="700" fill="#122033">Answer</text>
  <text x="554" y="128" font-size="12" fill="#1B4FD8">Less hallucination</text>
</svg>`;

const HTTP_CACHE_BRANCH_DIAGRAM_SVG_EN = `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="http-en-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#122033" />
    </marker>
    <marker id="http-en-acc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#1B4FD8" />
    </marker>
  </defs>
  <rect x="24" y="60" width="164" height="106" rx="4" fill="#FFFFFF" stroke="#122033" stroke-width="1.6" />
  <text x="106" y="94" text-anchor="middle" font-size="15" font-weight="700" fill="#122033">Browser Cache</text>
  <text x="106" y="118" text-anchor="middle" font-size="12" fill="#4A5B70">After max-age expires</text>
  <text x="106" y="142" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1B4FD8">Send If-None-Match</text>

  <line x1="190" y1="113" x2="278" y2="113" stroke="#1B4FD8" stroke-width="1.8" marker-end="url(#http-en-acc)" />
  <text x="234" y="100" text-anchor="middle" font-size="12" fill="#4A5B70">ETag check</text>

  <ellipse cx="356" cy="113" rx="68" ry="42" fill="#EFF6FF" stroke="#1B4FD8" stroke-width="1.7" />
  <text x="356" y="108" text-anchor="middle" font-size="15" font-weight="700" fill="#1B4FD8">Origin Server</text>
  <text x="356" y="130" text-anchor="middle" font-size="12" fill="#4A5B70">Compare file hash</text>

  <path d="M 424 96 Q 466 64 504 62" fill="none" stroke="#1B4FD8" stroke-width="1.8" marker-end="url(#http-en-acc)" />
  <text x="464" y="63" text-anchor="middle" font-size="12" font-weight="700" fill="#1B4FD8">Match</text>
  <rect x="512" y="34" width="144" height="64" rx="4" fill="#FEF9C3" stroke="#122033" stroke-width="1.6" />
  <text x="584" y="62" text-anchor="middle" font-size="15" font-weight="700" fill="#122033">304 Not Modified</text>
  <text x="584" y="83" text-anchor="middle" font-size="12" fill="#4A5B70">Reuse cached body</text>

  <path d="M 424 130 Q 466 162 504 164" fill="none" stroke="#122033" stroke-width="1.8" marker-end="url(#http-en-ink)" />
  <text x="464" y="176" text-anchor="middle" font-size="12" font-weight="700" fill="#122033">Changed</text>
  <rect x="512" y="132" width="144" height="64" rx="4" fill="#FFFFFF" stroke="#122033" stroke-width="1.6" />
  <text x="584" y="160" text-anchor="middle" font-size="15" font-weight="700" fill="#122033">200 New Body</text>
  <text x="584" y="181" text-anchor="middle" font-size="12" fill="#4A5B70">Send fresh ETag</text>
</svg>`;

export function createSampleReviewDeck(
  defaultTheme: SheetThemeId = DEFAULT_SHEET_THEME,
  locale: Locale = 'ko'
): ReviewSheetItem[] {
  if (locale === 'en') {
    const enInput1: InputNoteItem = {
      id: 'sample-in-1',
      kind: 'image',
      label: 'lecture_handnote_01.png',
      imageDataUrl: svgToDataUrl(RAW_HANDNOTE_SVG),
      sourceMeta: 'Apple Pencil note sample',
    };
    const enInput2: InputNoteItem = {
      id: 'sample-in-2',
      kind: 'text',
      label: 'HTTP Cache & ETag Revalidation',
      rawText: 'Browser caches asset until max-age expires. Then sends If-None-Match with ETag. Origin returns 304 if unchanged or 200 with fresh payload.',
      sourceMeta: 'Text-only memo sample',
    };

    const enSheet1: SummarySheetData = {
      title: 'RAG Retrieval Pipeline & Hallucination Control',
      resolvedTopic: 'AI Systems',
      topicInferred: true,
      takeaway:
        'RAG grounds model answers in retrieved external chunks instead of relying solely on frozen training weights.',
      diagram: {
        title: 'Query & Vector Index Convergence Flow',
        caption: 'Shows how chunked documents and user queries merge into a grounded prompt.',
        svg: RAG_CONVERGE_DIAGRAM_SVG_EN,
      },
      sections: [
        {
          cue: 'Chunk Sizing',
          heading: 'Split documents without breaking context',
          body: 'Oversized chunks dilute relevance while tiny fragments drop causal links. Paragraph-level splits with slight overlap preserve both precision and context.',
          points: [
            'Right-sized chunks improve the evidence passed to the model',
            'Overlapping boundaries keep cross-sentence reasoning intact',
          ],
        },
        {
          cue: 'Vector Search',
          heading: 'Retrieve evidence by semantic similarity',
          body: 'Embedding text into high-dimensional coordinates lets the index surface relevant passages even when wording differs from the user query.',
          points: [
            'Fetches Top-K passages by meaning rather than exact keywords',
            'Projects the user query into the same embedding space',
          ],
        },
        {
          cue: 'Prompt Grounding',
          heading: 'Anchor generation to retrieved passages',
          body: 'Combining the question with retrieved chunks constrains the response to up-to-date facts and reduces unsupported guesses.',
          points: [
            'Updates knowledge by re-indexing documents without retraining',
            'Makes citations and source verification straightforward',
          ],
          isSupplement: true,
        },
      ],
    };

    const enSheet2: SummarySheetData = {
      title: 'HTTP Cache Revalidation & 304 Branching',
      resolvedTopic: 'Web Networking',
      topicInferred: true,
      takeaway:
        'Even after max-age expires, ETag checks let browsers skip re-downloading unchanged files via HTTP 304.',
      diagram: {
        title: 'Conditional Request 304 / 200 Decision Flow',
        caption: 'Auto-generated diagram from a text-only networking memo.',
        svg: HTTP_CACHE_BRANCH_DIAGRAM_SVG_EN,
      },
      sections: [
        {
          cue: 'ETag Header',
          heading: 'Validate cache freshness with a file fingerprint',
          body: 'Instead of refetching the full payload immediately, the browser sends the stored ETag in If-None-Match to ask whether anything changed.',
          points: [
            'Matches current origin hash -> 304 Not Modified (no body transfer)',
            'Hash changed -> 200 OK with updated file and new ETag',
          ],
        },
        {
          cue: 'Bandwidth Savings',
          heading: 'Keep stale assets fast without risking outdated content',
          body: 'Conditional revalidation balances freshness and latency, especially for large JS bundles and static documents.',
          points: [
            'Zero body transfer when assets are unchanged',
            'Pairs cleanly with Cache-Control max-age policies',
          ],
        },
      ],
    };

    return [
      {
        id: 'sample-sheet-1',
        inputId: enInput1.id,
        inputLabel: enInput1.label,
        sourceItem: enInput1,
        data: enSheet1,
        theme: defaultTheme,
        includeDiagram: true,
        revisionPrompt: '',
        status: 'ready',
      },
      {
        id: 'sample-sheet-2',
        inputId: enInput2.id,
        inputLabel: enInput2.label,
        sourceItem: enInput2,
        data: enSheet2,
        theme: defaultTheme,
        includeDiagram: true,
        revisionPrompt: '',
        status: 'ready',
      },
    ];
  }

  const input1: InputNoteItem = {
    id: 'sample-in-1',
    kind: 'image',
    label: '강의_손필기_01.png',
    imageDataUrl: svgToDataUrl(RAW_HANDNOTE_SVG),
    sourceMeta: '애플펜슬 손필기 샘플',
  };

  const sheet1Sections = [
    {
      cue: '청킹 밀도 설계',
      heading: '문맥이 끊기지 않는 단위로 문서 나누기',
      body: '검색 대상 문서가 지나치게 길면 핵심과 무관한 내용이 섞여 정확도가 떨어지고, 너무 잘게 자르면 앞뒤 인과관계가 날아갑니다. 문단 단위에 약간의 겹침을 두어 자르는 편이 안정적입니다.',
      points: [
        '검색 단위가 알맞아야 LLM에게 전달되는 근거 품질이 올라감',
        '문단 경계와 중첩 구간을 유지하면 문맥 손실을 줄일 수 있음',
      ],
    },
    {
      cue: '임베딩 좌표 탐색',
      heading: '숫자 벡터 유사도로 근거 문서 찾기',
      body: '텍스트를 고차원 숫자 배열로 바꾸어 두면 질문과 문서에 쓰인 단어가 달라도 의미가 비슷한 문장을 거리 계산으로 찾아냅니다.',
      points: [
        '단순 키워드 일치가 아닌 의미 유사도 기반으로 상위 K개 추출',
        '질문 역시 같은 좌표계로 변환해 가장 가까운 청크를 선택',
      ],
    },
    {
      cue: '프롬프트 근거 결합',
      heading: '근거 주입으로 환각 줄이고 최신성 확보하기',
      body: '찾아낸 문서 조각을 질문과 함께 프롬프트에 넣어 주면 모델이 불확실한 기억을 지어내지 않고 주어진 자료에 근거해 답합니다.',
      points: [
        '사내 문서나 최신 규정도 재학습 없이 곧바로 반영 가능',
        '답변의 출처 문서와 근거 구간을 역으로 추적할 수 있음',
      ],
      isSupplement: true,
    },
  ];

  const sheet1Data: SummarySheetData = {
    title: '외부 문서를 프롬프트에 붙여 환각을 억제하는 RAG 구조',
    resolvedTopic: '검색 증강 생성 (RAG)',
    topicInferred: true,
    takeaway:
      '모델이 사전 학습된 기억에만 기대어 답을 지어내지 않도록, 질문과 맞닿은 문서 조각을 벡터 검색으로 찾아 프롬프트에 결합합니다.',
    diagram: {
      title: '검색 증강(RAG) 색인·질의 수렴 도해',
      caption: '노트에 급히 적은 화살표 흐름을 근거 검색과 프롬프트 결합 구도로 정돈했습니다.',
      svg: RAG_CONVERGE_DIAGRAM_SVG,
    },
    sections: sheet1Sections,
  };

  const input2: InputNoteItem = {
    id: 'sample-in-2',
    kind: 'text',
    label: '텍스트_메모_HTTP캐시.txt',
    rawText:
      'max-age 지나면 무조건 새로 받나?\nETag가 파일 지문 같은 거라는데 서버에 If-None-Match로 물어봐서 안 바뀌었으면 304 내려줌. 본문 안 받아서 빠름.',
    sourceMeta: '텍스트 단독 입력 샘플',
  };

  const sheet2Sections = [
    {
      cue: '캐시 유효기간 만료',
      heading: 'max-age 종료는 삭제가 아니라 확인 시점',
      body: '브라우저는 cache-control의 max-age 기간이 끝나도 로컬에 받아 둔 파일을 곧장 폐기하지 않고, 함께 저장된 ETag 지문을 재검증 요청에 재사용합니다.',
      points: [
        '유효기간 내에는 서버 접속 없이 로컬 캐시에서 즉시 응답',
        '만료 이후에는 파일 변경 여부를 묻는 조건부 요청 단계로 이동',
      ],
    },
    {
      cue: 'ETag 지문 대조',
      heading: 'If-None-Match 헤더로 변경 여부 판별',
      body: '서버는 응답 시점의 파일 버전을 대표하는 해시 지문인 ETag를 발급하고, 브라우저는 다음 확인 때 이 값을 If-None-Match 헤더에 담아 보냅니다.',
      points: [
        '파일 내용이 1바이트라도 달라지면 서버가 새 ETag를 생성',
        '서버는 저장된 지문과 현재 지문 두 값만 빠르게 비교함',
      ],
    },
    {
      cue: '304 vs 200 분기',
      heading: '본문 전송 생략으로 로딩 지연 절감',
      body: '지문이 일치하면 본문 없이 304 상태 코드만 회신해 기존 캐시를 살려 쓰고, 바뀌었을 때만 새 파일과 함께 200 응답을 보냅니다.',
      points: [
        '304 응답은 헤더만 오가므로 대용량 JS나 이미지 대역폭 절약',
        '재사용이 확정되면 새 max-age가 갱신되어 다음 주기 요청 생략',
      ],
      isSupplement: true,
    },
  ];

  const sheet2Data: SummarySheetData = {
    title: 'HTTP 캐시 만료와 ETag 재검증 동작 원리',
    resolvedTopic: '웹 캐시 재검증',
    topicInferred: true,
    takeaway:
      '캐시 유효기간이 끝나도 곧바로 파일 전체를 다시 내려받지 않고, ETag 지문 비교로 바뀐 경우에만 본문을 새로 전송합니다.',
    diagram: {
      title: '재검증 요청과 304/200 분기 도해',
      caption: '원본이 텍스트만 있던 메모여서 브라우저와 서버의 조건부 요청 분기를 시각화했습니다.',
      svg: HTTP_CACHE_BRANCH_DIAGRAM_SVG,
    },
    sections: sheet2Sections,
  };

  return [
    {
      id: 'sample-sheet-1',
      inputId: input1.id,
      inputLabel: input1.label,
      sourceItem: input1,
      data: sheet1Data,
      theme: defaultTheme,
      includeDiagram: true,
      revisionPrompt: '',
      status: 'ready',
    },
    {
      id: 'sample-sheet-2',
      inputId: input2.id,
      inputLabel: input2.label,
      sourceItem: input2,
      data: sheet2Data,
      theme: defaultTheme,
      includeDiagram: true,
      revisionPrompt: '',
      status: 'ready',
    },
  ];
}
