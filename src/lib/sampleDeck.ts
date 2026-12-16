import { InputNoteItem, ReviewSheetItem, SummarySheetData } from '../types';
import { sanitizeAndSketchifySvg } from './svgSketch';

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const RAW_HANDNOTE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 270">
  <rect width="420" height="270" fill="#FDFCF7" />
  <path d="M 22 44 C 70 26, 200 28, 222 44 C 232 58, 178 68, 92 66 C 34 65, 16 56, 22 44 Z" fill="none" stroke="#D24434" stroke-width="2" stroke-dasharray="5 3" />
  <text x="38" y="51" font-size="21" font-weight="700" fill="#122033" font-family="Nanum Pen Script, cursive">RAG ?? 검색증강</text>
  <text x="255" y="42" font-size="15" fill="#4A5B70" font-family="Nanum Pen Script, cursive">영상 12:40 필기</text>
  <path d="M 24 98 L 96 95 L 98 138 L 26 142 Z" fill="#FEF9C3" stroke="#122033" stroke-width="2" />
  <text x="44" y="124" font-size="18" fill="#122033" font-family="Nanum Pen Script, cursive">질문</text>
  <path d="M 102 117 Q 126 106 146 118" fill="none" stroke="#1B4FD8" stroke-width="2.2" />
  <ellipse cx="195" cy="118" rx="44" ry="25" fill="#EFF6FF" stroke="#1B4FD8" stroke-width="2" />
  <text x="166" y="124" font-size="18" fill="#1B4FD8" font-family="Nanum Pen Script, cursive">벡터 DB</text>
  <path d="M 243 119 Q 270 128 292 115" fill="none" stroke="#1B4FD8" stroke-width="2.2" />
  <path d="M 298 94 L 388 97 L 384 140 L 296 138 Z" fill="#FFFFFF" stroke="#122033" stroke-width="2" />
  <text x="323" y="123" font-size="18" fill="#122033" font-family="Nanum Pen Script, cursive">LLM</text>
  <path d="M 60 150 C 75 186, 305 188, 336 146" fill="none" stroke="#4A5B70" stroke-width="1.8" stroke-dasharray="4 3" />
  <text x="142" y="190" font-size="16" fill="#D24434" font-family="Nanum Pen Script, cursive">프롬프트에 끼워넣기!</text>
  <text x="26" y="226" font-size="17" fill="#122033" font-family="Nanum Pen Script, cursive">- 청킹 크기 중요 (문맥 끊기면 X)</text>
  <text x="26" y="248" font-size="17" fill="#122033" font-family="Nanum Pen Script, cursive">- 임베딩 = 숫자 배열 변환 -> 환각 ↓↓</text>
</svg>`;

const RAG_DIAGRAM_SVG = `<svg viewBox="0 0 680 220" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="rag-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#1B4FD8" />
    </marker>
  </defs>
  <rect x="20" y="54" width="136" height="96" rx="10" fill="#FEF9C3" stroke="#122033" stroke-width="1.8" />
  <text x="88" y="94" text-anchor="middle" font-size="20" font-weight="700" fill="#122033">1. 질문 입력</text>
  <text x="88" y="122" text-anchor="middle" font-size="16" fill="#4A5B70">질문을 벡터로 변환</text>
  <line x1="158" y1="102" x2="190" y2="102" stroke="#1B4FD8" stroke-width="2" marker-end="url(#rag-arrow)" />

  <rect x="194" y="54" width="144" height="96" rx="10" fill="#EFF6FF" stroke="#1B4FD8" stroke-width="1.8" />
  <text x="266" y="94" text-anchor="middle" font-size="20" font-weight="700" fill="#1B4FD8">2. 벡터 DB 검색</text>
  <text x="266" y="122" text-anchor="middle" font-size="16" fill="#4A5B70">유사 청크 상위 K개</text>
  <line x1="340" y1="102" x2="372" y2="102" stroke="#1B4FD8" stroke-width="2" marker-end="url(#rag-arrow)" />

  <rect x="376" y="54" width="142" height="96" rx="10" fill="#FFFFFF" stroke="#122033" stroke-width="1.8" />
  <text x="447" y="94" text-anchor="middle" font-size="20" font-weight="700" fill="#122033">3. 프롬프트 결합</text>
  <text x="447" y="122" text-anchor="middle" font-size="16" fill="#4A5B70">원본 질문 + 근거 문서</text>
  <line x1="520" y1="102" x2="552" y2="102" stroke="#1B4FD8" stroke-width="2" marker-end="url(#rag-arrow)" />

  <rect x="556" y="54" width="104" height="96" rx="10" fill="#FFFFFF" stroke="#122033" stroke-width="1.8" />
  <text x="608" y="94" text-anchor="middle" font-size="20" font-weight="700" fill="#122033">4. 근거 응답</text>
  <text x="608" y="122" text-anchor="middle" font-size="16" fill="#4A5B70">환각 감소</text>

  <line x1="88" y1="168" x2="447" y2="168" stroke="#4A5B70" stroke-width="1.5" stroke-dasharray="4 3" />
  <text x="268" y="192" text-anchor="middle" font-size="16" fill="#4A5B70">질문과 검색된 문맥을 함께 넣어 사실 근거를 고정</text>
</svg>`;

const HTTP_CACHE_DIAGRAM_SVG = `<svg viewBox="0 0 680 220" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="http-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="#1B4FD8" />
    </marker>
  </defs>
  <rect x="26" y="48" width="160" height="114" rx="10" fill="#FFFFFF" stroke="#122033" stroke-width="1.8" />
  <text x="106" y="88" text-anchor="middle" font-size="20" font-weight="700" fill="#122033">브라우저 캐시</text>
  <text x="106" y="116" text-anchor="middle" font-size="16" fill="#4A5B70">저장된 ETag 보관</text>
  <text x="106" y="140" text-anchor="middle" font-size="16" fill="#1B4FD8">If-None-Match 전송</text>

  <line x1="192" y1="84" x2="294" y2="84" stroke="#1B4FD8" stroke-width="2" marker-end="url(#http-arrow)" />
  <text x="243" y="73" text-anchor="middle" font-size="15" fill="#122033">만료 후 재검증</text>

  <rect x="300" y="48" width="150" height="114" rx="10" fill="#EFF6FF" stroke="#1B4FD8" stroke-width="1.8" />
  <text x="375" y="88" text-anchor="middle" font-size="20" font-weight="700" fill="#1B4FD8">원본 서버 판별</text>
  <text x="375" y="118" text-anchor="middle" font-size="16" fill="#4A5B70">현재 지문과 비교</text>

  <line x1="454" y1="78" x2="508" y2="68" stroke="#1B4FD8" stroke-width="2" marker-end="url(#http-arrow)" />
  <line x1="454" y1="132" x2="508" y2="142" stroke="#122033" stroke-width="2" marker-end="url(#http-arrow)" />

  <rect x="514" y="34" width="142" height="58" rx="8" fill="#FEF9C3" stroke="#122033" stroke-width="1.8" />
  <text x="585" y="61" text-anchor="middle" font-size="18" font-weight="700" fill="#122033">304 본문 생략</text>
  <text x="585" y="81" text-anchor="middle" font-size="15" fill="#4A5B70">로컬 캐시 즉시 재사용</text>

  <rect x="514" y="114" width="142" height="58" rx="8" fill="#FFFFFF" stroke="#122033" stroke-width="1.8" />
  <text x="585" y="141" text-anchor="middle" font-size="18" font-weight="700" fill="#122033">200 새 본문</text>
  <text x="585" y="161" text-anchor="middle" font-size="15" fill="#4A5B70">변경된 파일만 수신</text>
</svg>`;

export function createSampleReviewDeck(): ReviewSheetItem[] {
  const input1: InputNoteItem = {
    id: 'sample-in-1',
    kind: 'image',
    label: '강의_손필기_01.png',
    imageDataUrl: svgToDataUrl(RAW_HANDNOTE_SVG),
    sourceMeta: '애플펜슬 손필기 샘플',
  };

  const sheet1Data: SummarySheetData = {
    title: '외부 지식을 결합해 정확도를 높이는 RAG 구조',
    resolvedTopic: '검색 증강 생성 (RAG)',
    topicInferred: true,
    takeaway:
      '모델이 학습 기억에만 기대지 않고, 질문과 연관된 문서를 벡터 검색으로 찾아 프롬프트에 함께 넘겨 환각을 줄입니다.',
    diagram: {
      title: '질문에서 근거 응답까지의 4단계 흐름',
      caption: '노트에 급히 적은 화살표 흐름을 검색과 결합 단계로 정돈했습니다.',
      svg: sanitizeAndSketchifySvg(RAG_DIAGRAM_SVG),
    },
    sections: [
      {
        cue: '청킹 전략',
        heading: '문맥이 끊기지 않는 단위로 문서 나누기',
        body: '검색 대상 문서가 지나치게 길면 핵심과 무관한 내용이 섞여 정확도가 떨어집니다. 반대로 너무 잘게 자르면 앞뒤 맥락이 사라지므로 문단 단위에 약간의 겹침을 두어 자르는 편이 안정적입니다.',
        points: [
          '검색 단위가 정확해야 LLM에게 전달되는 근거 품질이 올라감',
          '문단 경계와 중첩 구간을 유지하면 문맥 손실을 줄일 수 있음',
        ],
      },
      {
        cue: '임베딩과 환각 방지',
        heading: '숫자 벡터 유사도로 근거 문서 찾기',
        body: '텍스트를 고차원 숫자 배열로 바꾸면 단어가 정확히 일치하지 않아도 뜻이 비슷한 문장을 찾을 수 있습니다. 이렇게 건져 올린 문서를 프롬프트에 명시적으로 넣어 답변 범위를 제한하면 지어내는 현상이 크게 줄어듭니다.',
        points: [
          '키워드 일치가 아닌 의미 유사도 기반으로 관련 자료를 추출',
          '최신 자료를 재학습 없이 바로 반영할 수 있는 이유이기도 함',
        ],
        isSupplement: true,
      },
    ],
  };

  const input2: InputNoteItem = {
    id: 'sample-in-2',
    kind: 'text',
    label: '텍스트_메모_HTTP캐시.txt',
    rawText:
      'max-age 지나면 무조건 새로 받나?\nETag가 파일 지문 같은 거라는데 서버에 If-None-Match로 물어봐서 안 바뀌었으면 304 내려줌. 본문 안 받아서 빠름.',
    sourceMeta: '텍스트 단독 입력 샘플',
  };

  const sheet2Data: SummarySheetData = {
    title: 'HTTP 캐시 만료와 ETag 재검증 동작 원리',
    resolvedTopic: '웹 캐시 재검증',
    topicInferred: true,
    takeaway:
      '캐시 유효기간이 끝나도 곧바로 파일 전체를 다시 내려받지 않고, ETag 지문 비교로 바뀐 경우에만 본문을 새로 전송합니다.',
    diagram: {
      title: '재검증 요청과 304/200 분기 흐름',
      caption: '원본이 텍스트만 있던 메모여서 브라우저와 서버의 조건부 요청 흐름을 시각화했습니다.',
      svg: sanitizeAndSketchifySvg(HTTP_CACHE_DIAGRAM_SVG),
    },
    sections: [
      {
        cue: 'ETag 지문',
        heading: '파일 내용을 대표하는 고유 식별 값',
        body: '서버는 응답을 내려줄 때 파일 버전이나 해시에서 만든 ETag 값을 헤더에 붙입니다. 브라우저는 cache-control의 max-age 기간이 지난 뒤에도 이 ETag 값을 지우지 않고 다음 확인에 활용합니다.',
        points: [
          '유효기간 만료는 삭제가 아니라 서버에 확인이 필요한 상태를 뜻함',
          '파일이 조금이라도 수정되면 서버가 발급하는 ETag도 함께 바뀜',
        ],
      },
      {
        cue: '304 vs 200',
        heading: '조건부 요청으로 대역폭 아끼기',
        body: '브라우저가 If-None-Match 헤더에 기존 ETag를 담아 보내면 서버가 현재 파일 지문과 대조합니다. 값이 같으면 본문 없이 304 상태 코드만 회신해 로컬 캐시를 그대로 살려 쓰고, 달라졌을 때만 새 파일과 함께 200을 보냅니다.',
        points: [
          '304 응답은 헤더만 오가므로 대용량 JS나 이미지 로딩 지연을 크게 줄임',
          '재사용이 확정되면 새 max-age가 갱신되어 다음 기간 동안 서버 요청 생략',
        ],
        isSupplement: true,
      },
    ],
  };

  return [
    {
      id: 'sample-sheet-1',
      inputId: input1.id,
      inputLabel: input1.label,
      sourceItem: input1,
      data: sheet1Data,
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
      includeDiagram: true,
      revisionPrompt: '',
      status: 'ready',
    },
  ];
}
