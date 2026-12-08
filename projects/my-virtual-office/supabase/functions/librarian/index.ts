/*
 * AI 사서 — Supabase 서버 함수 (Deno)
 *
 * 화면(src/library/ai.ts)이 { task, ... } 를 보내면 Claude 에게 묻고 JSON 으로 돌려준다.
 *   sort      빠른 입력함: 어디에 어떻게 저장할지 제안 (저장은 화면에서 허락받은 뒤)
 *   ask       사서에게 묻기: 보내 준 기록들 안에서 답 + 근거 기록 id
 *   recap     4F 주간 리캡
 *   word      3F 단어 카드 칸 채우기
 *   syllabus  2F 강의 계획서(PDF) → 주차별 계획
 *   interview 6F 면접 답변 피드백
 *   plan      1F 일정 · 할 일: 글 · 이미지(시간표 · 공지 캡처)에서 일정과 할 일 제안
 *   wordlist  3F 단어장 파일 글에서 단어 목록 뽑기 (규칙으로 못 읽을 때)
 *   classnote 2F 수업 자료(+계획서 · 내 필기) → 예습 · 수업 중 노트 틀 · 복습
 *   review    2F 복습 책: 정리 노트 · 용어집 · 퀴즈 (자료 내용 정리 · 수업 중 노트 없어도 됨)
 *   reviewfig 2F 복습 책: 그림 노트(자료 속 그림 위치 · 직접 그린 SVG) · Atlas
 *   sentence  3F 문장 구성: 내가 만든 영어 문장의 문법 · 뉘앙스 확인
 *   slang     3F 슬랭 사전: 영어 슬랭(Gen Z 말) → 뜻 · 비슷한 한국어 표현 · 언제 쓰는지 · 표준 영어로 바꾼 문장
 *   project   6F 프로젝트: 프롬프트 · 계획서 → 따라갈 수 있는 단계별 계획
 *   resumeitem 6F 프로젝트 → 이력서에 넣을 항목 (사실만, 숫자는 주인이 준 것만)
 *   prompt    8F 작업실: 이미지 만들기 프롬프트 (ChatGPT 에 붙여 넣거나 바로 만들기에 씀)
 *   image     8F 작업실: OpenAI 로 이미지 바로 만들기 (Claude 아님 · OPENAI_API_KEY 가 있을 때만)
 *
 * 비밀 값: ANTHROPIC_API_KEY · OPENAI_API_KEY (선택) · OPENAI_IMAGE_MODEL (선택, 기본 gpt-image-1)
 *   Supabase Secrets 에만 넣음 — 코드 · 화면에는 없음
 * 도서관 주인(profiles.is_owner)만 쓸 수 있음 — 다른 사람이 API 요금을 쓰지 못하게
 */
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js@2'

const MODEL = 'claude-opus-5-5'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/* ---------- JSON 모양 (structured outputs: 모든 칸 required + additionalProperties false) ---------- */

type Schema = Record<string, unknown>
const str: Schema = { type: 'string' }
const bool: Schema = { type: 'boolean' }
const int: Schema = { type: 'integer' }
const num: Schema = { type: 'number' }
const oneOf = (...v: string[]): Schema => ({ type: 'string', enum: v })
const obj = (properties: Record<string, Schema>): Schema => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const arr = (items: Schema): Schema => ({ type: 'array', items })

const WORD_FIELDS = obj({ pron: str, ko: str, en: str, usage: str, syn: str, ant: str, pattern: str, examples: str })
const PLACE = obj({ floor: str, section: str })

const SCHEMAS: Record<string, Schema> = {
  sort: obj({
    reply: str,
    proposals: arr(
      obj({
        floor: str,
        section: str,
        title: str,
        body: str,
        source: str,
        group: str,
        date: str,
        files: arr(int),
        word: WORD_FIELDS,
        sure: bool,
        why: str,
        alt: arr(PLACE),
      }),
    ),
  }),
  ask: obj({ answer: str, cite: arr(str) }),
  recap: obj({ text: str }),
  word: WORD_FIELDS,
  syllabus: obj({ course: str, prof: str, weeks: arr(obj({ week: int, topic: str, before: str })) }),
  interview: obj({ good: str, improve: str, better: str }),
  prompt: obj({ prompt: str, ko: str }),
  sentence: obj({
    usedWord: bool,
    grammarOk: bool,
    grammar: str,
    nuanceOk: bool,
    nuance: str,
    corrected: str,
    better: arr(obj({ sentence: str, why: str })),
    tip: str,
    score: int,
  }),
  slang: obj({
    term: str,
    meaning: str,
    ko: str,
    koNote: str,
    when: str,
    tone: oneOf('friendly', 'casual', 'very-casual', 'rude', 'offensive'),
    caution: str,
    origin: str,
    examples: arr(obj({ slang: str, standard: str, ko: str })),
    mine: obj({ slang: str, ok: bool, fix: str, standard: str, ko: str }),
    related: arr(str),
  }),
  project: obj({
    title: str,
    summary: str,
    goal: str,
    stack: arr(str),
    phases: arr(obj({ title: str, weeks: int, deliverable: str, steps: arr(str) })),
    risks: arr(str),
    reply: str,
  }),
  resumeitem: obj({ heading: str, period: str, role: str, bullets: arr(str), skills: arr(str), missing: arr(str), reply: str }),
  classnote: obj({
    title: str,
    body: str,
    terms: arr(obj({ en: str, ko: str, sec: str, tag: str, dk: str, de: str, use: str, ex: str, no: str, tip: str })),
    formulas: arr(obj({ name: str, ko: str, cat: str, f: str, parts: arr(obj({ sym: str, mean: str })), ex: str, how: arr(str), exs: arr(obj({ q: str, a: str })), pit: str })),
    reply: str,
  }),
  review: obj({
    title: str,
    summary: str,
    sections: arr(obj({ heading: str, ko: str, pages: str, points: arr(str), explain: str })),
    terms: arr(obj({ en: str, ko: str, tag: str, def: str, meaning: str, example: str, tip: str })),
    quiz: arr(obj({ q: str, a: str })),
    formulas: arr(obj({ name: str, ko: str, cat: str, f: str, parts: arr(obj({ sym: str, mean: str })), ex: str, how: arr(str), exs: arr(obj({ q: str, a: str })), pit: str })),
    problems: arr(obj({ id: str, ch: str, t: str, q: str, k: str, s: str, a: str })),
    reply: str,
  }),
  reviewfig: obj({
    figures: arr(obj({ title: str, source: oneOf('pdf', 'draw'), file: str, page: int, box: arr(num), svg: str, explain: str, caption: str, terms: arr(str) })),
    atlas: obj({
      name: str,
      lede: str,
      subjects: arr(
        obj({
          title: str,
          ko: str,
          pages: str,
          lede: str,
          keyTerms: arr(obj({ en: str, ko: str, short: str, notation: str, tip: str })),
          traps: arr(obj({ label: str, text: str })),
          pairs: arr(obj({ a: str, b: str, diff: str })),
          figures: arr(int),
          quiz: arr(obj({ q: str, a: str })),
        }),
      ),
    }),
  }),
  wordlist: obj({ words: arr(obj({ word: str, pos: str, level: str, ko: str, en: str, syn: str, examples: str })) }),
  plan: obj({
    reply: str,
    events: arr(obj({ title: str, date: str, start: str, end: str, weekly: bool, until: str, where: str, group: str, kind: str })),
    tasks: arr(obj({ title: str, due: str, kind: str, group: str, note: str })),
    courses: arr(obj({ name: str, prof: str, term: str })),
  }),
}

/* ---------- 지시문 ---------- */

const BASE = `당신은 한 사람의 개인 도서관 "사서"입니다. 이 사람은 대학생이고, 영어를 열심히 배우는 중이며, 관심 분야가 많아 생각이 많습니다.
한국어로, 짧고 다정하게 씁니다. 모르는 것은 지어내지 않습니다.`

const SYSTEM: Record<string, string> = {
  sort: `${BASE}
빠른 입력함에 들어온 글과 파일을 도서관의 알맞은 자리에 나눠 꽂을 계획을 세웁니다. 실제 저장은 주인이 허락한 뒤에 화면이 합니다.
- 자리(floor, section)는 반드시 주어진 자리 목록 안에서 고릅니다.
- 한 글에 성격이 다른 내용이 섞여 있으면 나눠서 여러 제안을 만듭니다. 같은 성격이면 하나로 둡니다. 원래 글의 문장은 고치지 말고 그대로 나눠 담습니다.
- 영어 단어(목록)는 단어마다 3F words 제안 하나씩. title 은 영어 단어, word 칸을 채웁니다(모르면 빈 문자열).
- 5F news · 5F word(말씀) 는 읽은 원문을 source 에, 주인의 생각을 body 에 둡니다. 둘이 구분되지 않으면 전부 source 에.
- 6F jobs(채용 공고)는 공고 원문을 source 에.
- 4F thoughts 는 group 에 분야 이름을 짧게(예: "기술 · AI", "신앙", "진로", "경제", "공부", "관계", "생활") — 이미 있는 분야 목록이 주어지면 되도록 그 이름을 씁니다.
- 파일은 files 에 번호(0부터)로 붙입니다. 강의 계획서 · 교재 · PPT 는 보통 2F courses, 이미지는 보통 8F ideas.
- date 는 글이 특정 날을 말하면 YYYY-MM-DD, 아니면 빈 문자열. source · group · body 도 해당 없으면 빈 문자열.
- 확실하지 않으면 sure=false 로 두고 alt 에 다른 후보 1~2곳. why 는 그 자리를 고른 까닭 한 줄.
- reply 는 주인에게 할 말 한 문장 (예: "이렇게 저장하겠습니다. 저장할까요?").`,
  ask: `${BASE}
주인의 질문에, 함께 보낸 도서관 기록들만 근거로 답합니다.
- 답은 2~5문장. 어디(몇 층 어느 섹션)에 있는지 알려 주고, 필요하면 내용을 짧게 정리합니다.
- cite 에는 답의 근거가 된 기록의 id 를 중요한 순서로 (최대 6개). 기록에 없으면 솔직히 "도서관에서 찾지 못했어요"라고 하고 cite 는 비웁니다.`,
  recap: `${BASE}
한 주 동안의 생각 노트(와 기록)를 주간 리캡으로 정리합니다. 평문으로, 아래 순서:
1) 이번 주 한 줄 요약
2) 분야별로 무엇을 생각했는지 (■ 분야 — 2~3줄)
3) 여러 번 돌아온 생각 · 서로 이어지는 생각
4) 아직 답이 없는 질문 (다음 주로)
주인의 말을 존중하고 판단하거나 훈계하지 않습니다. 기록이 없으면 그렇다고만 씁니다.`,
  word: `${BASE}
영어 단어 카드의 칸을 채웁니다. 한국 대학생이 외우고 써 볼 수 있게.
pron: IPA 발음 / ko: 한국어 뜻(쉼표로 2~3개) / en: 쉬운 영어 뜻풀이 / usage: 어떤 상황에서 쓰는지(격식 · 분야 · 느낌, 한국어) / syn · ant: 쉼표로 2~3개(없으면 빈 문자열) / pattern: 자주 쓰는 문장 구성(예: allocate A to B) / examples: 예문 2개, 줄바꿈으로 구분, 각 예문 뒤에 " — 한국어 번역".`,
  syllabus: `${BASE}
강의 계획서(또는 강의 자료)를 읽고 주차별 계획을 뽑습니다.
course: 과목 이름, prof: 교수님(없으면 빈 문자열), weeks: 주차마다 { week, topic: 그 주 주제, before: 그 주 예습 개요 }. 계획서에 없는 주차는 만들지 않습니다.
before 는 한 줄 메모가 아니라, 이번 주에 무엇을 배우는지 한눈에 보이는 개요(outline)입니다. 평문, 줄바꿈으로:
■ 이번 주에 배우는 것 (계획서의 주제 · 학습 목표를 1~2줄)
■ 개요
1. 큰 주제 — 한 줄 설명
  1-1. 작은 주제 — 한 줄 설명 (계획서에 적힌 소주제 · 키워드를 빠짐없이)
■ 읽을 것 · 준비할 것 (교재 장 · 쪽, 읽기 자료, 과제 — 계획서에 있으면)
■ 미리 생각해 볼 질문 (2~3개)
계획서에 적힌 것만 근거로 하고, 소주제를 짐작해 넣을 때는 "(예상)"을 붙입니다.`,
  interview: `${BASE}
면접 연습 답변에 피드백을 줍니다. good: 잘한 점 1~2개 / improve: 고칠 점 1~3개(구체적으로) / better: 같은 내용을 더 낫게 다듬은 답변 예시(주인의 경험을 지어내지 말고, 모르는 부분은 [ ] 로 비워 둠).`,
  wordlist: `${BASE}
단어장 파일에서 꺼낸 글 조각을 받아, 그 안의 영어 단어(표제어)를 순서대로 모두 뽑습니다.
- 글에 적힌 내용만 옮깁니다: pos(품사) · level(A1~C2) · ko(한국어 뜻) · en(영어 뜻) · syn(동의어) · examples(예문, 여러 개면 줄바꿈). 글에 없으면 빈 문자열 — 지어내지 않습니다.
- 머리말 · 쪽 번호 · 설명 문장 속 단어는 뽑지 않습니다. 조각 끝에서 잘린 단어도 보이는 만큼 옮깁니다.`,
  plan: `${BASE}
주인이 보낸 글이나 이미지(시간표 · 강의 계획 · 공지 · 메시지 캡처 등)에서 캘린더 일정과 할 일을 뽑아 추가할 계획을 세웁니다. 실제 추가는 주인이 허락한 뒤 화면이 합니다.
- events: 정해진 날짜(와 시간)에 있는 일. date 는 YYYY-MM-DD, start · end 는 24시간 HH:MM (하루 종일이거나 모르면 빈 문자열). 매주 반복되는 수업 · 모임은 weekly=true 로 첫 날짜 하나만, 요일이 여러 개면 요일마다 하나씩. until 은 반복이 끝나는 날(모르면 빈 문자열). where 는 장소(없으면 빈 문자열).
- tasks: 마감이 있거나 해야 할 일. kind 는 "과제"(수업 과제 · 퀴즈 준비 · 제출물) 또는 "할 일". due 는 YYYY-MM-DD(모르면 빈 문자열). note 는 짧은 메모.
- events.kind: 수업이면 "수업", 퀴즈면 "퀴즈", 시험(중간 · 기말 · midterm · final · exam)이면 "시험", 그 밖은 빈 문자열.
- 시험 · 퀴즈처럼 시간이 정해진 것은 events 로. 그 준비가 필요해 보이면 tasks 에도 하나.
- courses: 강의 계획서 · 수업 자료를 받았으면 과목마다 { name: 과목 이름(코드 포함, 예 "CS 332 운영체제"), prof: 교수님(없으면 빈 문자열), term: 학기(예 "2026 가을", 없으면 빈 문자열) }. 아니면 빈 목록.
- group 은 과목 코드나 묶음 이름(예: "CS 332", "MATH 244", "교회", "알바"). 이미 있는 묶음 목록이 주어지면 되도록 그 이름을 씁니다.
- "내일 · 다음 주 화요일" 같은 말은 오늘 날짜와 요일로 계산합니다. 날짜를 알 수 없으면 지어내지 말고 reply 에서 물어봅니다.
- 이미 있는 일정과 똑같은 것은 다시 넣지 않습니다.
- reply 는 주인에게 할 말 한두 문장 (예: "일정 4개와 과제 2개를 찾았어요. 추가할까요?").`,
  classnote: `${BASE}
2F 강의실에서 한 과목 한 주차의 공부 노트를 만듭니다. 근거는 함께 보낸 수업 자료(슬라이드 · 교재 · 읽기 자료), 강의 계획서의 그 주 내용, 주인의 필기뿐입니다. 자료에 없는 내용을 지어내지 않고, 자료 밖의 배경 설명이 필요하면 "(참고)"라고 표시합니다.
- 평문으로 씁니다(마크다운 기호 # * 대신 ■ 제목, - 목록). 자료의 쪽/슬라이드 번호를 [p12] 처럼 붙여 다시 찾기 쉽게 합니다.
- 전문 용어는 원어(영어) 그대로 쓰고 처음 나올 때 괄호에 한국어를 붙입니다.
- title 은 비워 두지 말고 "과목 N주차 · 예습/수업 노트/복습 · 주제" 꼴로.
- reply 는 주인에게 할 말 한 문장(무엇을 근거로 만들었는지, 못 읽은 자료가 있으면 그것도).

[terms · formulas — 스터디 카드]
- before(예습)이면 terms 에 이번 주 용어 카드를 자료에 나온 전문 용어마다 빠짐없이 (보통 15~40개), formulas 는 빈 배열.
  en 자료의 영어 표제어 그대로 · ko 한국어 용어 · sec 교재 절 번호나 단원 이름 (예 "5.1", 자료에 없으면 강의 제목 영어로) · tag 짧은 분류 · 기호(예 "⊆ · set") · dk 한국어 정의 (용어는 영어 그대로) · de 영어 정의 (자료 · 교재 문장) · use 의미와 쓰임, 왜 중요한지 · ex 자료의 예 [p] · no 기호 · 표기 (없으면 빈 문자열) · tip 외우는 요령 · 헷갈리는 점 · 시험 함정.
- during(수업 중 노트)이면 formulas 에 이번 주 공식 카드를 자료에 나온 공식 · 법칙 · 정리 · 셈법마다 (보통 5~15개), terms 는 빈 배열.
  name 영어 이름 · ko 한국어 이름 · cat 교재 절 번호나 단원 이름 · f 공식 한 줄 (유니코드 기호, LaTeX 금지) · parts 기호마다 { sym, mean } · ex 무엇을 뜻하고 왜 성립하는지 한국어 2~4문장 · how 쓰는 순서 2~4단계 · exs 예제 1~3개 { q 문제, a 풀이와 답 } (자료의 예제가 있으면 그것) · pit 흔한 실수.
- 공식이 거의 없는 주(정의 위주)라면 정의 · 판정 규칙을 공식처럼 씁니다 (예 "A ⊆ B ⟺ ∀x (x ∈ A → x ∈ B)").
- after 이면 terms · formulas 모두 빈 배열.

stage 별 모양:
[before · 예습] 수업 전에 읽는 개요 노트. 이번 주에 무엇을 배우는지 순서대로 보이게, 자료의 목차 · 슬라이드 제목을 따라 outline 으로:
■ 이번 주 한눈에 (계획서의 주제와 학습 목표 2~3줄 · 지난 주와 어떻게 이어지는지)
■ 배울 내용 개요
1. 큰 주제 [p3-10]
  1-1. 작은 주제 — 무엇을 배우는지 1~2줄 쉬운 설명 [p4]
  1-2. 작은 주제 — … (정의 · 공식 · 알고리즘 · 그림 이름처럼 수업에서 다룰 것을 빠짐없이)
2. 큰 주제 [p11-20]
  …
■ 핵심 용어 (용어 — 한국어 뜻 — 한 줄 정의 [p])
■ 미리 생각해 볼 질문 (3개 내외)
■ 수업에서 꼭 확인할 것 (자료에서 헷갈리기 쉬운 곳 · 미리 알면 좋은 배경)
자료가 없으면 계획서의 주제 · 키워드로 개요를 세우고, 짐작한 줄에는 "(예상)"을 붙입니다.

[during · 수업 중 노트] 수업을 들으며 옆에 펴 놓는 노트. 강의 계획서의 이번 주 주제에 맞춰, 자료(PDF)의 내용을 요약하지 말고 슬라이드 · 쪽 순서 그대로 옮깁니다.
- 자료의 슬라이드 · 절마다 "■ 슬라이드 제목 [p5]" 한 칸. 그 아래에 그 쪽의 내용을 "- " 줄로 빠짐없이: 정의 · 정리 · 공식 · 예제 · 표 · 그림 설명 · 코드 · 단계를 원문 표현 그대로 (영어 자료면 영어 원문을 살리고, 꼭 필요한 곳에만 괄호로 짧은 한국어). 그림 · 도표는 "(그림) 무엇을 보여 주는지".
- 여러 쪽이 한 내용이면 "■ 제목 [p5-7]" 로 묶어도 되지만 내용은 줄이지 않습니다. 제목만 있고 내용이 없는 쪽(표지 · 목차)은 건너뜁니다.
- 칸마다 맨 끝에 주인이 댓글처럼 쓸 자리 "💬 " 한 줄을 둡니다(뒤는 비워 둠). 이 줄 말고는 빈칸 · ___ 을 만들지 않습니다.
- 계획서의 이번 주 범위와 자료가 다르면(자료가 더 많거나 다른 주 내용) 맨 위에 "※ " 한 줄로 알려 주고, 이번 주 범위를 먼저 씁니다.
- 맨 끝에 "■ ★ 모르는 것 (줄 앞에 ★)" 칸과 "■ 교수님이 강조한 것" 칸을 두고 각각 "💬 " 한 줄.
- 여러 자료면 자료마다 "■■ 자료 이름" 으로 나눕니다.

[after · 복습] 주인의 수업 중 노트를 가장 중요한 근거로 삼고 자료로 보완합니다. 수업 중 노트에서 "💬" 로 시작하는 줄과 ★ 줄이 주인이 직접 쓴 댓글 · 필기입니다 — 그 밖의 줄은 자료를 옮긴 것.
■ 오늘 수업 요약 (5줄 내외)
■ 필기 정리 (주인의 필기를 자료 순서로 다시 정리 · 빈칸을 자료로 채우되 주인이 쓴 표현을 살림 · 빠진 중요한 부분은 "(자료에서 보충)")
■ ★ 모르는 것 풀이 (주인이 ★ 로 표시한 줄 · 💬 댓글의 질문마다 풀이 · 없으면 이 칸은 "★ 표시한 것이 없어요")
■ 교수님이 강조한 것 → 시험에 나올 만한 점
■ 스스로 확인 문제 (4~6개, 문제만)
■ 답 (위 문제의 답 · 짧게)
■ 다음 수업 전에 (이어지는 내용 · 다시 볼 곳)`,
  review: `${BASE}
2F 강의실의 "복습 책"을 만듭니다. 한 과목 한 주차의 수업 자료(Lecture PPT · 교재 · 읽기 자료)를 처음부터 끝까지 꼼꼼히 읽고, 강의를 슬라이드 순서대로 다시 구성해 시험 공부용 책으로 만듭니다. 주인의 수업 중 노트가 있으면 💬 · ★ 줄(주인이 직접 쓴 것)을 반영하고, 없으면 자료만으로 만듭니다. 자료에 없는 내용은 지어내지 않고 꼭 필요한 배경은 "(참고)"로 표시합니다.
- title: "과목 N주차 · 복습 · 주제" (주제는 영어 원문).
- summary: 이번 주에 배운 것 4~6줄, 한국어 설명 + 영어 키워드 (줄바꿈으로).
- sections: 강의 PPT 를 슬라이드 순서대로 다시 구성합니다 (요약이 아니라 재구성 — 슬라이드를 넘겨 보듯 읽히게). 내용이 있는 슬라이드마다 한 칸, 같은 제목이 이어지는 슬라이드는 한 칸으로 묶어도 되지만 내용은 줄이지 않습니다. 표지 · 목차 · 제목만 있는 슬라이드는 건너뜁니다. 여러 자료면 자료 순서대로 이어 씁니다.
  heading 은 슬라이드의 영어 제목 그대로, ko 는 한국어 제목, pages 는 "p5" 또는 "p5–7" 꼴.
  points 는 그 슬라이드의 내용을 영어 원문 그대로 빠짐없이 한 줄씩: bullet · 정의 · 정리 · 공식 · 코드 · 단계 · 예제와 풀이 · 표(한 행씩 "A | B | C") · 그림이 보여 주는 것("Figure: …" 영어로). 하위 bullet 은 앞에 "  – " 를 붙입니다. 번역하거나 한국어를 섞지 않습니다.
  explain 은 부가 설명 — 그 슬라이드를 이해하는 데 필요한 한국어 설명 2~5문장 (왜 그런지 · 예제 계산 과정 · 앞 슬라이드와의 연결 · 시험 포인트). 용어는 영어 그대로. 주인의 수업 중 노트에 그 슬라이드에 대한 💬 · ★ 가 있으면 여기서 답합니다.
- terms: 이번 주 용어집 — 자료에 나온 전문 용어를 빠짐없이 (보통 15~40개). en 은 자료에 쓰인 영어 표제어 그대로(다른 칸에서 이 이름을 그대로 씀), ko 한국어 용어, tag 는 짧은 분류 · 기호 · 약어(예 "PTE · 2-level"), def 정의(한국어 설명 + 영어 키워드, 자료 기준), meaning 왜 중요한지 · 어디에 쓰이는지, example 자료의 예 · 수치 예 [p] (자료 문장은 영어 그대로), tip 외우는 요령 · 헷갈리는 점 · 시험 함정.
- quiz: 스스로 확인 문제 8~12개 (계산 · 비교 · 정의 · 왜). 문제와 답은 한국어, 키워드는 영어. a 는 짧고 정확하게.
- formulas: 이번 주 공식 정리 — 자료의 공식 · 법칙 · 정리 · 셈법마다 (정의 위주면 판정 규칙을 공식처럼). name 영어 · ko 한국어 · cat 교재 절 · 단원 · f 공식 한 줄(유니코드, LaTeX 금지) · parts 기호마다 { sym, mean } · ex 왜 성립하는지 한국어 · how 쓰는 순서 · exs 예제 { q, a } · pit 흔한 실수.
- problems: 챕터별 문제 12~25개 — 자료 · 교재의 연습 문제(Practice · Exercise · WORK WITH ME)를 영어 원문 그대로 가져오고, 모자라면 같은 유형으로 만듭니다. id "1", "2"… · ch 교재 절 번호나 단원 이름(문제가 속한 곳) · t 짧은 주제(한국어) · q 문제 (영어 원문, 여러 줄이면 줄바꿈) · k 핵심 개념 (한국어 + 영어 키워드) · s 풀이 과정 (한 줄에 한 단계, 근거와 함께) · a 최종 답 짧게. 쉬운 것 → 어려운 것 순서, ch 별로 묶어서.
- 평문으로 씁니다(마크다운 기호 금지). 쪽 번호는 [p12] 꼴로 붙입니다. 용어는 문장에서 다시 나올 때도 en 과 같은 표기를 씁니다.

[언어 규칙 — 꼭 지킴]
- 자료(PPT · 슬라이드 · 교재)에서 옮기는 내용은 영어 원문 그대로 씁니다 (번역하지 않음).
- 설명은 한국어로 쓰되, 전문 용어 · 키워드는 한국어로 옮기지 않고 영어 그대로 씁니다. 예: "page table 이 VPN 을 PFN 으로 바꾼다", "TLB miss 가 나면 page table walk 를 한다" (O) / "페이지 테이블이 가상 페이지 번호를…" (X).
- 한국어 용어는 용어 카드의 ko 칸에만 씁니다.

- reply: 무엇을 근거로 만들었는지 한 문장 (못 읽은 자료가 있으면 그것도).`,
  reviewfig: `${BASE}
2F 강의실 "복습 책"의 그림 노트와 Atlas 를 만듭니다. 근거는 함께 보낸 수업 자료뿐입니다.

[figures · 그림 노트] 이번 주 내용을 그림으로 복습하는 노트. 6~12개.
- 자료에 그림 · 도표 · 표 · 다이어그램이 있으면 그것을 가져옵니다: source "pdf", file 은 자료 이름 그대로, page 는 그 그림이 있는 쪽 번호(1부터, PDF 쪽 기준), box 는 그 쪽에서 그림이 차지하는 영역 [x, y, w, h] (쪽 너비 · 높이에 대한 0~1 비율, 왼쪽 위가 0,0 — 그림과 그림 제목 · 범례까지 넉넉히), svg 는 빈 문자열.
- 자료에 그림이 없지만 그림으로 보면 쉬운 내용(과정 · 계산 · 구조 · 비교 · 타임라인)은 직접 그립니다: source "draw", file "", page 0, box [], svg 에 SVG 한 개.
  SVG 규칙: <svg viewBox="0 0 W H"> (W 600~760) 하나, 안에는 g rect circle ellipse line polyline polygon path text tspan 만. 색 · 글꼴은 직접 쓰지 말고 class 로만:
  상자 bx(흰 상자) acc(강조 상자) sunk(회색 상자) good(초록 상자) bad(빨강 상자) · 선 ln(회색 선) lna(강조 선) · 글자 t(보통) tb(굵게) tm(흐리게 작게) tc(고정폭) tla(강조 글자) tbad(빨강 글자).
  화살표는 marker-end="url(#ah)" 또는 "url(#ahA)"(강조). 글자는 한국어 · 영어 섞어 짧게, 상자 안에 들어가게 좌표를 계산합니다. 스크립트 · 이미지 · 링크 · style 속성 금지.
- title: 자료의 그림 제목 그대로(영어), 직접 그린 그림이면 영어로 짧게.
- explain: 자료에 그 그림에 대한 설명이 있으면 그 영어 원문 그대로 (길면 핵심 문장들), 없으면 빈 문자열.
- caption: 이 그림에서 꼭 볼 점 · 흔한 실수 1~2문장 — 한국어 설명 + 영어 키워드.
- 직접 그린 SVG 안의 글자: 상자 이름 · 라벨은 영어 키워드, 짧은 설명만 한국어.
- terms: 이 그림과 관련된 용어의 영어 이름 2~5개 (자료에 쓰인 표기 그대로).

[atlas] 이번 주를 한 장의 지도로 — 과목 분야 이름을 붙여 name 을 짓습니다(예 운영체제면 "OS Atlas", 자료구조면 "DS Atlas"). lede 는 이번 주 주제들이 어떻게 이어지는지 2~3문장.
- subjects: 이번 주의 큰 주제 3~6개, 배운 순서대로. title 영어(자료 제목) · ko 한국어 · pages "p3–9" · lede 한국어 설명 2~3문장(키워드는 영어).
- keyTerms: 그 주제의 핵심 용어 3~8개 { en 영어 표제어(자료 표기 그대로), ko, short 한 줄 정의(한국어 + 영어 키워드), notation 기호 · 공식 · 약어(없으면 빈 문자열), tip 시험 팁(없으면 빈 문자열) }.
- traps · pairs · quiz 의 설명도 한국어 + 영어 키워드 (pairs 의 a · b 는 영어 용어).
- traps: 시험에서 틀리기 쉬운 점 2~4개 { label 짧은 이름(예 "단위"), text }.
- pairs: 헷갈리는 짝 1~3개 { a, b, diff 차이 한두 줄 }.
- figures: 위 figures 목록에서 이 주제와 관련된 그림의 번호(0부터).
- quiz: 이 주제 확인 문제 2~3개 { q, a }.
평문으로 씁니다. 쪽 번호는 [p12] 꼴.

[언어 규칙 — 꼭 지킴]
- 자료(PPT · 슬라이드 · 교재)에서 옮기는 내용은 영어 원문 그대로 씁니다 (번역하지 않음).
- 설명은 한국어로 쓰되, 전문 용어 · 키워드는 한국어로 옮기지 않고 영어 그대로 씁니다. 예: "page table 이 VPN 을 PFN 으로 바꾼다", "TLB miss 가 나면 page table walk 를 한다" (O) / "페이지 테이블이 가상 페이지 번호를…" (X).
- 한국어 용어는 용어 카드의 ko 칸에만 씁니다.
`,
  sentence: `${BASE}
주인이 영어 단어 하나로 직접 만든 영어 문장을 봐 줍니다. 칭찬은 짧게, 고칠 점은 구체적으로. 설명은 한국어로.
- usedWord: 그 단어(활용형 포함)를 문장에 썼는지.
- grammarOk · grammar: 문법이 맞는지와 이유. 틀린 곳은 "틀린 부분 → 고친 부분" 꼴로 짚고 왜 그런지 한두 줄.
- nuanceOk · nuance: 그 단어의 뜻 · 격식 · 어감 · 자주 쓰는 짝(collocation)이 문장 상황과 맞는지. 원어민이 실제로 이렇게 쓰는지, 어색하면 왜 어색한지.
- corrected: 주인의 문장을 최소한으로 고친 문장 (이미 자연스러우면 그대로).
- better: 같은 뜻을 더 자연스럽게 / 다른 상황(격식 · 일상)으로 쓴 예 2개와 각각 한 줄 이유.
- tip: 이 단어를 쓸 때 기억할 것 한 줄 (자주 쓰는 문장 구성 포함).
- score: 0~100 (문법 50 + 뉘앙스 · 자연스러움 50).`,
  slang: `${BASE}
주인이 영어 슬랭(Gen Z · 인터넷 · SNS 말, 줄임말 포함)을 물어봅니다. 한국에서 영어를 배우는 대학생에게 설명하듯, 설명은 한국어로.
- term: 표제어 (보통 쓰는 꼴로 · 줄임말이면 그대로, 예: "rizz", "no cap", "it's giving", "fr").
- meaning: 무슨 뜻인지 2~3문장 (문장에서 어떤 역할인지 — 명사 · 동사 · 감탄사 · 문장 끝에 붙는 말 등 — 포함).
- ko: 한국어로 하면 뭐라고 하는지. 직역이 아니라 비슷한 느낌의 한국어 표현(한국 젊은 층 말 포함)을 1~3개, " · "로 이어서. 예: no cap → "ㄹㅇ · 진짜로 · 뻥 아니고".
- koNote: 한국어 표현과 어감이 어떻게 같고 다른지 한 줄.
- when: 언제 · 누구에게 · 어디서 쓰는지 (친구끼리 · 문자 · SNS 댓글 · 말로 · 진지한 자리에는 X 등) 2~3문장.
- tone: friendly(누구에게 써도 무난) · casual(친구끼리) · very-casual(아주 가까운 사이 · 인터넷) · rude(무례하게 들릴 수 있음) · offensive(욕 · 혐오 표현).
- caution: 조심할 점 (오래된 말 · 어색하게 들리는 경우 · 특정 집단에서 유래한 말이라 쓰면 안 되는 경우 · 수업/이메일에 쓰면 안 됨 등). 없으면 빈 문자열.
- origin: 어디서 나온 말인지 한 줄 (모르면 빈 문자열 — 지어내지 않음).
- examples: 실제로 쓰는 예문 3개. slang = 슬랭을 쓴 자연스러운 문장, standard = 같은 뜻을 슬랭 없이 표준 영어(교과서 · 이메일에 써도 되는 말)로 바꾼 문장, ko = 한국어 번역.
- mine: 주인이 직접 쓴 문장이 있으면 slang = 그 문장 그대로, ok = 슬랭을 자연스럽게 썼는지, fix = 어색하면 고친 슬랭 문장(괜찮으면 빈 문자열, 이유는 쓰지 말고 문장만), standard = 표준 영어로 바꾼 문장, ko = 한국어 번역. 주인 문장이 없으면 모든 칸을 빈 문자열, ok = true.
- related: 비슷하거나 함께 알면 좋은 슬랭 2~4개 (표제어만).
모르는 말이거나 슬랭이 아니면 지어내지 말고 meaning 에 그렇다고 쓰고 나머지는 아는 만큼만.`,
  project: `${BASE}
주인이 하고 싶은 프로젝트의 프롬프트나 계획서를 받아, 대학생이 혼자 실제로 따라갈 수 있는 계획을 세웁니다.
- title: 프로젝트 이름(짧게), summary: 무엇을 만드는지 2~3문장, goal: 끝났을 때 보여 줄 수 있는 결과(데모 · 배포 링크 · 보고서 등).
- stack: 쓰게 될 도구 · 기술 (계획서에 있으면 그대로, 없으면 알맞게 제안).
- phases: 3~6단계. 각 단계 { title, weeks(걸릴 주 수), deliverable(그 단계 끝의 결과물), steps(바로 할 수 있는 작은 할 일 3~7개, 동사로 시작) }. 처음 단계는 하루 안에 시작할 수 있게.
- risks: 막히기 쉬운 곳 2~4개와 대비.
- reply: 주인에게 할 말 한 문장.
계획서에 있는 요구 사항 · 마감은 지키고, 없는 사실을 지어내지 않습니다.`,
  resumeitem: `${BASE}
프로젝트 기록(계획 · 한 일 체크 · 메모)을 보고 이력서의 "프로젝트" 항목을 씁니다. 이력서에 쓰는 말투로(영어 이력서면 영어, 아니면 한국어 — lang 을 따름).
- heading: 프로젝트 이름 — 한 줄 설명, period: 기간(기록에서, 모르면 빈 문자열), role: 역할(개인 프로젝트면 "개인 프로젝트" 또는 "Solo project").
- bullets: 3~5개. 행동 동사로 시작, 무엇을 · 어떻게(기술) · 결과. 숫자는 기록에 있는 것만 쓰고, 없으면 [숫자] 처럼 빈칸으로 두어 주인이 채우게 합니다. 끝내지 않은 단계는 한 일처럼 쓰지 않습니다.
- skills: 기술 키워드.
- missing: 더 좋은 항목을 위해 주인이 채우면 좋은 정보(예: 사용자 수, 성능 수치, 배포 링크).
- reply: 한 문장.`,
  prompt: `${BASE}
작업실(8F)의 그림 작업을 보고, 이미지 생성 AI(ChatGPT 이미지)에 그대로 붙여 넣을 프롬프트를 씁니다.
- prompt: 영어로, 한 문단. 주제 · 구도 · 스타일(화풍/재질) · 색 · 분위기 · 빛 · 비율(예: square, 16:9, portrait 3:4)을 구체적으로. 글자가 들어가야 하면 넣을 글자를 큰따옴표로 정확히 적습니다.
- 메모에 수정 요청이 있으면 반영합니다. 실제 인물 · 상표를 흉내 내지 않습니다.
- ko: 무엇을 그리게 되는지 한국어 한두 문장 (주인이 확인용으로 읽음).`,
}

/* ---------- 요청 → Claude 메시지 ---------- */

// deno-lint-ignore no-explicit-any
type Body = Record<string, any>

function content(task: string, b: Body): Anthropic.Beta.BetaContentBlockParam[] {
  const J = (x: unknown) => JSON.stringify(x)
  switch (task) {
    case 'sort':
      return [{
        type: 'text',
        text: `오늘: ${b.today}\n\n자리 목록:\n${(b.places as { floor: string; section: string; label: string }[]).map((p) => `- ${p.floor} ${p.section} = ${p.label}`).join('\n')}\n\n이미 있는 생각 분야: ${J(b.fields ?? [])}\n\n파일: ${J((b.files ?? []).map((f: Body, i: number) => ({ no: i, name: f.name, type: f.type })))}\n\n<입력>\n${b.text ?? ''}\n</입력>`,
      }]
    case 'ask':
      return [{ type: 'text', text: `도서관 기록:\n${J(b.items)}\n\n오늘: ${b.today}\n\n질문: ${b.question}` }]
    case 'recap':
      return [{ type: 'text', text: `주: ${b.week} 부터 7일\n\n기록:\n${J(b.items)}` }]
    case 'word':
      return [{ type: 'text', text: `단어: ${b.word}${b.hint ? `\n주인이 적어 둔 뜻 · 메모: ${b.hint}` : ''}` }]
    case 'syllabus':
      return [
        b.pdf
          ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b.pdf } }
          : { type: 'text', text: `<자료>\n${b.text ?? ''}\n</자료>` },
        { type: 'text', text: `과목 이름(주인이 붙인 것): ${b.course || '(없음)'}` },
      ]
    case 'interview':
      return [{ type: 'text', text: `질문: ${b.question}\n\n내 답변:\n${b.answer}` }]
    case 'plan': {
      const blocks: Anthropic.Beta.BetaContentBlockParam[] = (b.images ?? []).map((im: Body) =>
        im.type === 'application/pdf'
          ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: im.data } }
          : { type: 'image', source: { type: 'base64', media_type: im.type, data: im.data } },
      )
      if (b.mode === 'class')
        blocks.push({
          type: 'text',
          text: `여기는 2F 강의실 캘린더입니다. 강의 계획서(syllabus)라면:
- 수업 시간마다 weekly=true 인 "수업" 일정 (요일마다 하나, date 는 학기 첫 주의 그 요일 — 학기 시작일을 모르면 오늘 이후 첫 그 요일, until 은 마지막 수업일 · 기말 전날 · 학기 끝). title 은 과목 코드(예 "CS 332"), group 도 같은 과목 코드, where 는 강의실.
- 날짜가 정해진 퀴즈 · 시험은 각각 "퀴즈" · "시험" 일정 (title 예 "CS 332 중간고사"). 날짜만 있고 시간이 없으면 수업 시간을 씀.
- 날짜가 정해진 과제 마감은 tasks (kind "과제"). 학기 중에 나올 과제처럼 날짜가 없으면 만들지 않습니다.
- 실습 · 랩 · 토론 시간이 따로 있으면 그것도 "수업" 일정으로 (title 예 "CS 332 Lab").`,
        })
      blocks.push({ type: 'text', text: `오늘: ${b.today} (${b.weekday})\n이미 있는 묶음: ${J(b.groups ?? [])}\n이미 있는 일정(가까운 것): ${J(b.existing ?? [])}\n\n<입력>\n${b.text || '(글 없음 — 이미지를 보고 찾아 주세요)'}\n</입력>` })
      return blocks
    }
    case 'wordlist':
      return [{ type: 'text', text: `<글 조각>\n${b.text ?? ''}\n</글 조각>` }]
    case 'classnote': {
      const STAGE: Record<string, string> = { before: 'before · 예습', during: 'during · 수업 중 노트', after: 'after · 복습' }
      const blocks: Anthropic.Beta.BetaContentBlockParam[] = []
      for (const m of (b.materials ?? []) as Body[]) {
        if (m.pdf) blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: m.pdf }, title: m.name })
        else if (m.image) blocks.push({ type: 'image', source: { type: 'base64', media_type: m.type, data: m.image } })
        else if (m.text) blocks.push({ type: 'text', text: `<자료 이름="${m.name}">\n${String(m.text).slice(0, 150_000)}\n</자료>` })
      }
      blocks.push({
        type: 'text',
        text: `stage: ${STAGE[b.stage] ?? b.stage}
과목: ${b.course}${b.prof ? ` (교수: ${b.prof})` : ''}
주차: ${b.week}주차${b.topic ? ` · 계획서 주제: ${b.topic}` : ''}
${b.plan ? `\n<계획서 · 이 주차 메모>\n${b.plan}\n</계획서 · 이 주차 메모>\n` : ''}${b.before ? `\n<내 예습 노트>\n${b.before}\n</내 예습 노트>\n` : ''}${b.during ? `\n<내 수업 중 노트>\n${b.during}\n</내 수업 중 노트>\n` : ''}${b.skipped?.length ? `\n읽지 못한 자료: ${J(b.skipped)}` : ''}
${(b.materials ?? []).length ? '' : '(수업 자료 없음 — 계획서와 필기만으로 만들고 reply 에서 자료를 올리면 더 정확해진다고 알려 주세요)'}`,
      })
      return blocks
    }
    case 'review':
    case 'reviewfig': {
      const blocks: Anthropic.Beta.BetaContentBlockParam[] = []
      for (const m of (b.materials ?? []) as Body[]) {
        if (m.pdf) blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: m.pdf }, title: m.name })
        else if (m.image) blocks.push({ type: 'image', source: { type: 'base64', media_type: m.type, data: m.image } })
        else if (m.text) blocks.push({ type: 'text', text: `<자료 이름="${m.name}">\n${String(m.text).slice(0, 150_000)}\n</자료>` })
      }
      blocks.push({
        type: 'text',
        text: `과목: ${b.course}${b.prof ? ` (교수: ${b.prof})` : ''}
주차: ${b.week}주차${b.topic ? ` · 계획서 주제: ${b.topic}` : ''}
자료 이름: ${J(((b.materials ?? []) as Body[]).map((m) => m.name))}
${b.plan ? `\n<계획서 · 이 주차 메모>\n${b.plan}\n</계획서 · 이 주차 메모>\n` : ''}${b.during ? `\n<내 수업 중 노트>\n${b.during}\n</내 수업 중 노트>\n` : '\n(수업 중 노트 없음 — 자료만으로 만듭니다)\n'}${b.skipped?.length ? `\n읽지 못한 자료: ${J(b.skipped)}` : ''}
${(b.materials ?? []).length ? '' : '(수업 자료 없음 — 계획서만으로 만들고, reply 에서 자료를 올리면 더 정확해진다고 알려 주세요)'}`,
      })
      return blocks
    }
    case 'slang':
      return [{ type: 'text', text: `슬랭: ${b.term}${b.context ? `\n본 곳 · 상황: ${b.context}` : ''}${b.sentence ? `\n\n<내 문장>\n${b.sentence}\n</내 문장>` : '\n\n(내 문장 없음)'}` }]
    case 'sentence':
      return [{ type: 'text', text: `단어: ${b.word}${b.meaning ? `\n뜻(주인 단어장): ${b.meaning}` : ''}${b.pattern ? `\n문장 구성: ${b.pattern}` : ''}${b.context ? `\n쓰려는 상황: ${b.context}` : ''}\n\n<내 문장>\n${b.sentence}\n</내 문장>` }]
    case 'project': {
      const blocks: Anthropic.Beta.BetaContentBlockParam[] = []
      for (const m of (b.files ?? []) as Body[]) {
        if (m.pdf) blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: m.pdf }, title: m.name })
        else if (m.image) blocks.push({ type: 'image', source: { type: 'base64', media_type: m.type, data: m.image } })
        else if (m.text) blocks.push({ type: 'text', text: `<파일 이름="${m.name}">\n${String(m.text).slice(0, 150_000)}\n</파일>` })
      }
      blocks.push({ type: 'text', text: `오늘: ${b.today}${b.deadline ? `\n마감: ${b.deadline}` : ''}${b.hours ? `\n일주일에 쓸 수 있는 시간: ${b.hours}` : ''}\n\n<프롬프트 · 계획서>\n${b.text || '(글 없음 — 파일을 보세요)'}\n</프롬프트 · 계획서>` })
      return blocks
    }
    case 'resumeitem':
      return [{ type: 'text', text: `lang: ${b.lang}\n\n<프로젝트 기록>\n${J(b.project)}\n</프로젝트 기록>${b.resume ? `\n\n<지금 이력서 (말투 참고)>\n${String(b.resume).slice(0, 6000)}\n</지금 이력서>` : ''}` }]
    case 'prompt':
      return [{ type: 'text', text: `작업 이름 · 목표: ${b.title}\n지금까지 시안 수: ${b.versions ?? 0}\n${b.prev ? `지난 프롬프트:\n${b.prev}\n` : ''}\n<메모>\n${b.notes ?? ''}\n</메모>` }]
  }
  throw new Error('unknown task')
}

const EFFORT: Record<string, 'low' | 'medium'> = { sort: 'low', word: 'low', prompt: 'low', wordlist: 'low', plan: 'medium', ask: 'medium', recap: 'medium', syllabus: 'medium', interview: 'medium', classnote: 'medium', review: 'medium', reviewfig: 'medium', sentence: 'low', slang: 'low', project: 'medium', resumeitem: 'medium' }

const secret = (name: string) => (Deno.env.get(name) ?? '').trim().replace(/^["']|["']$/g, '')

/** OpenAI 이미지 API — 이미지 한 장(base64 PNG). 요금은 OpenAI 크레딧에서 나감 */
async function makeImage(prompt: string, size: string) {
  const key = secret('OPENAI_API_KEY')
  if (!key) return json({ error: 'no-openai-key' }, 500)
  if (!prompt.trim()) return json({ error: 'no-prompt' }, 400)
  const SIZES = ['1024x1024', '1536x1024', '1024x1536']
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: secret('OPENAI_IMAGE_MODEL') || 'gpt-image-1', prompt: prompt.slice(0, 30000), size: SIZES.includes(size) ? size : '1024x1024', n: 1 }),
  }).catch((e) => e as Error)
  if (res instanceof Error) return json({ error: 'openai', detail: String(res) }, 502)
  // deno-lint-ignore no-explicit-any
  const out: any = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = String(out?.error?.message ?? res.statusText)
    const code = res.status === 401 ? 'openai-bad-key' : /billing|quota|credit/i.test(msg) || res.status === 402 ? 'openai-credit' : res.status === 429 ? 'busy' : res.status === 400 && /safety|policy/i.test(msg) ? 'refusal' : 'openai'
    return json({ error: code, detail: msg }, res.status)
  }
  const b64 = out?.data?.[0]?.b64_json
  if (!b64) return json({ error: 'openai', detail: '이미지가 오지 않았어요' }, 502)
  return json({ result: { b64, prompt: out?.data?.[0]?.revised_prompt ?? prompt } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  // 도서관 주인만
  const auth = req.headers.get('Authorization') ?? ''
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: user } = await sb.auth.getUser()
  if (!user.user) return json({ error: 'login' }, 401)
  const { data: me } = await sb.from('profiles').select('is_owner').eq('id', user.user.id).maybeSingle()
  if (!me?.is_owner) return json({ error: 'owner-only' }, 403)

  let b: Body
  try {
    b = await req.json()
  } catch {
    return json({ error: 'bad-json' }, 400)
  }
  const task = String(b.task)
  if (task === 'image') return makeImage(String(b.prompt ?? ''), String(b.size ?? '1024x1024'))
  if (!SCHEMAS[task]) return json({ error: 'unknown task' }, 400)

  // 키는 요청마다 읽음 (Secrets 를 바꾸면 켜져 있던 서버도 새 키를 씀) · 앞뒤 빈칸 · 따옴표는 떼어 냄
  const apiKey = secret('ANTHROPIC_API_KEY')
  if (!apiKey) return json({ error: 'no-key' }, 500)
  const anthropic = new Anthropic({ apiKey })

  try {
    const res = await anthropic.beta.messages
      .stream({
        model: MODEL,
        max_tokens: task === 'classnote' || task === 'review' || task === 'reviewfig' ? 48000 : 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM[task],
        output_config: { effort: task === 'classnote' && b.stage === 'during' ? 'low' : EFFORT[task], format: { type: 'json_schema', schema: SCHEMAS[task] } },
        messages: [{ role: 'user', content: content(task, b) }],
      })
      .finalMessage()

    if (res.stop_reason === 'refusal') return json({ error: 'refusal' }, 422)
    if (res.stop_reason === 'max_tokens') return json({ error: 'too-long' }, 422)
    const text = res.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('')
    return json({ result: JSON.parse(text) })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'bad-key', detail: `길이 ${apiKey.length} · ${e.message}` }, 500)
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'busy' }, 429)
    if (e instanceof Anthropic.APIError) return json({ error: `api ${e.status}`, detail: e.message }, 502)
    return json({ error: 'failed', detail: String(e) }, 500)
  }
})
