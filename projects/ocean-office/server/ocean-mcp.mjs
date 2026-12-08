// 직원 전용 도구 서버 (MCP, stdio). claude 가 일할 때 함께 켜져요.
// - approve: 허락이 필요한 도구(크레딧이 드는 커넥터 등)를 쓰기 전에 사장님께 묻는 도구.
//   Ocean Company 화면에 [허락] [거절] 버튼을 띄우고, 누를 때까지 기다려요.
// - office_status: 비서(OCEAN_SECRETARY=1)만 — 회사 전체 진행 상황 보기
// - delegate / team_status: 팀장(OCEAN_LEADS 가 있는 직원)만 — 팀원에게 일을 맡기고, 맡긴 일 진행 상황을 봐요.
// - OCEAN_DELAY_MS: claude.ai 커넥터(Higgsfield 등)가 연결될 시간을 벌어 주려고 시작을 잠깐 늦춰요.
import readline from 'node:readline'

const URL_BASE = process.env.OCEAN_URL ?? 'http://127.0.0.1:8787'
const KEY = process.env.OCEAN_KEY ?? ''
const TASK = process.env.OCEAN_TASK ?? ''
const DELAY = Number(process.env.OCEAN_DELAY_MS ?? 0)
/** 팀장이 일을 맡길 수 있는 팀원: "jelly:해롱(상세페이지),fish:꼬마(GPT 이미지)" */
const LEADS = (process.env.OCEAN_LEADS ?? '').split(',').filter(Boolean).map((x) => {
  const [id, label] = x.split(':')
  return { id, label }
})

const send = (o) => process.stdout.write(JSON.stringify(o) + '\n')
const reply = (id, result) => send({ jsonrpc: '2.0', id, result })

const LEADER_TOOLS = LEADS.length ? [
  {
    name: 'delegate',
    description: `팀원에게 일을 하나 맡겨요. 맡긴 일은 Ocean Company 작업 보드에 올라가고 팀원이 바로(또는 앞의 일이 끝나면) 시작해요. 팀원: ${LEADS.map((l) => `${l.id}=${l.label}`).join(', ')}`,
    inputSchema: {
      type: 'object',
      properties: {
        member: { type: 'string', enum: LEADS.map((l) => l.id), description: '맡을 팀원 id' },
        task: { type: 'string', description: '팀원에게 줄 구체적인 부탁 (목적·분량·형식·마감)' },
        with_references: { type: 'boolean', description: '사장님이 붙인 참고 그림도 같이 넘길지' },
        exact_prompt: { type: 'string', description: '사장님이 직접 쓴 프롬프트·문장을 한 글자도 바꾸지 않고 그대로 (있을 때만). 서버가 사장님 원문과 같은지 확인해요.' },
        image_prompt: { type: 'string', description: '꼬마(GPT 이미지)에게 맡길 때, 사장님 원문 프롬프트가 없으면 팀장이 쓴 이미지 프롬프트 문장만 (설명·형식 지시 빼고).' },
        simple: { type: 'boolean', description: '간단한 일(짧은 답·번역·간단한 확인)이면 true → 결과가 검수 없이 바로 사장님께 가요.' },
        after: { type: 'array', items: { type: 'string' }, description: '이 일보다 먼저 끝나야 하는 일의 taskId 목록 (앞서 delegate 로 받은 taskId). 순서가 필요할 때만.' },
      },
      required: ['member', 'task'],
    },
  },
  {
    name: 'team_status',
    description: '내가 맡긴 일들의 진행 상황(맡긴 일/진행 중/확인 대기/완료)과 결과 요약·파일을 봐요.',
    inputSchema: { type: 'object', properties: {} },
  },
] : []

/** 비서(느긋): 회사 전체 진행 상황 보기 */
const SECRETARY_TOOLS = process.env.OCEAN_SECRETARY === '1' ? [
  {
    name: 'office_status',
    description: 'Ocean Company 전체 직원의 최근 일(누가 맡겼는지, 상태, 결과 요약, 파일, 사장님 허락 대기)을 봐요.',
    inputSchema: { type: 'object', properties: { days: { type: 'number', description: '며칠 치 (기본 2일)' } } },
  },
] : []

async function internal(path, body) {
  const r = await fetch(`${URL_BASE}/api/internal/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-ocean-key': KEY },
    body: JSON.stringify({ taskId: TASK, ...body }),
    signal: AbortSignal.timeout(20000),
  })
  return r.json()
}

/** 모든 직원: 사장님께 버튼으로 고르게 묻기 (답을 받을 때까지 기다려요) */
const ASK_TOOL = {
  name: 'ask_boss',
  description: '사장님께 간단한 선택 질문을 버튼으로 물어요. 화면에 버튼이 뜨고, 사장님이 고를 때까지 기다렸다가 답을 돌려줘요. 보기 2~6개. 여러 질문을 한 번에 보낼 수 있어요 (최대 5개).',
  inputSchema: {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            question: { type: 'string', description: '짧은 질문' },
            options: { type: 'array', items: { type: 'string' }, description: '고를 보기 (짧게)' },
            allow_other: { type: 'boolean', description: '직접 입력 칸도 보여 줄지 (기본: 보여 줌)' },
          },
          required: ['question', 'options'],
        },
      },
    },
    required: ['questions'],
  },
}

const TOOLS = [
  {
    name: 'approve',
    description: 'Ocean Company 사장님께 도구 사용 허락을 받는 도구 (자동으로 쓰여요).',
    inputSchema: {
      type: 'object',
      properties: {
        tool_name: { type: 'string' },
        input: { type: 'object' },
        tool_use_id: { type: 'string' },
      },
      required: ['tool_name', 'input'],
    },
  },
]

async function approve(args) {
  try {
    const r = await fetch(`${URL_BASE}/api/internal/approvals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ocean-key': KEY },
      body: JSON.stringify({ taskId: TASK, toolName: args.tool_name, input: args.input ?? {} }),
      signal: AbortSignal.timeout(31 * 60 * 1000),
    })
    const d = await r.json()
    if (d.decision === 'allow') return { behavior: 'allow', updatedInput: args.input ?? {} }
    return { behavior: 'deny', message: d.message ?? '사장님이 허락하지 않았어요. 이 도구는 쓰지 말고, 다른 방법을 찾거나 사장님께 물어봐.' }
  } catch (err) {
    return { behavior: 'deny', message: `허락을 받지 못했어요 (${err.message}).` }
  }
}

/** 달수: 엑셀(.xlsx) 파일 만들기 */
const EXCEL_TOOLS = process.env.OCEAN_EXCEL === '1' ? [{
  name: 'save_excel',
  description: '엑셀(.xlsx) 파일을 책상에 저장해요. 시트 여러 개 가능. 첫 줄은 머리글(굵게·고정). "="로 시작하는 문자열은 수식이 돼요. columns 로 열 너비·숫자 형식(예: "#,##0", "0.0%")을 정할 수 있어요. 같은 이름이면 덮어써요.',
  inputSchema: {
    type: 'object',
    properties: {
      file_name: { type: 'string', description: '파일 이름 (예: 6월-매출.xlsx)' },
      sheets: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            rows: { type: 'array', items: { type: 'array', items: {} }, description: '행 목록 (첫 행은 머리글)' },
            columns: { type: 'array', items: { type: 'object', properties: { width: { type: 'number' }, format: { type: 'string' } } } },
          },
          required: ['name', 'rows'],
        },
      },
    },
    required: ['file_name', 'sheets'],
  },
}] : []

/** 협업: GPT(ChatGPT)·Gemini 에게 부탁하기 */
const HELPERS = (process.env.OCEAN_HELPERS ?? '').split(',').filter(Boolean)
const HELPER_TOOLS = [
  HELPERS.includes('gpt') && {
    name: 'ask_gpt',
    description: 'GPT(ChatGPT)에게 일을 부탁해요. 이미지 만들기·이미지 고치기는 GPT가 잘하니 꼭 이걸 써 (make_image: true). 글 다듬기·두 번째 의견·코드도 부탁할 수 있어요. 만든 파일은 내 책상(또는 작업 폴더)에 저장되고, 답과 파일 목록이 돌아와요. 몇 분 걸릴 수 있어요. 사장님이 직접 쓴 프롬프트는 한 글자도 바꾸지 말고 request 에 그대로 넣어.',
    inputSchema: {
      type: 'object',
      properties: {
        request: { type: 'string', description: 'GPT에게 줄 부탁. 이미지면 이미지 프롬프트 문장 그대로.' },
        make_image: { type: 'boolean', description: '이미지를 만들거나 고치는 부탁이면 true' },
        files: { type: 'array', items: { type: 'string' }, description: '참고할 파일 경로 (그림이면 참고 이미지로 넘겨요). 내 책상 기준 상대 경로 또는 workspace 안 경로.' },
        draft: { type: 'boolean', description: '시안 2장(A·B)으로 만들지' },
      },
      required: ['request'],
    },
  },
  HELPERS.includes('gemini') && {
    name: 'ask_gemini',
    description: 'Gemini(Google)에게 물어요: 두 번째 의견, 사실 확인, 긴 문서 요약, 아이디어. 파일은 읽기만 해요 (파일을 만들지 않아요). 몇 분 걸릴 수 있어요.',
    inputSchema: {
      type: 'object',
      properties: {
        request: { type: 'string', description: 'Gemini에게 줄 질문·부탁' },
        files: { type: 'array', items: { type: 'string' }, description: '읽어 볼 파일 경로' },
      },
      required: ['request'],
    },
  },
].filter(Boolean)

TOOLS.push(ASK_TOOL, ...LEADER_TOOLS, ...SECRETARY_TOOLS, ...EXCEL_TOOLS, ...HELPER_TOOLS)

const rl = readline.createInterface({ input: process.stdin })
rl.on('line', async (line) => {
  let m
  try { m = JSON.parse(line) } catch { return }
  if (m.method === 'initialize') {
    if (DELAY > 0) await new Promise((r) => setTimeout(r, DELAY))
    reply(m.id, {
      protocolVersion: m.params?.protocolVersion ?? '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'ocean', version: '1.0.0' },
    })
  } else if (m.method === 'tools/list') {
    reply(m.id, { tools: TOOLS })
  } else if (m.method === 'tools/call') {
    const { name, arguments: args = {} } = m.params ?? {}
    if (name === 'approve') {
      const decision = await approve(args)
      reply(m.id, { content: [{ type: 'text', text: JSON.stringify(decision) }] })
    } else if (name === 'ask_boss') {
      try {
        const r = await fetch(`${URL_BASE}/api/internal/ask`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-ocean-key': KEY },
          body: JSON.stringify({ taskId: TASK, questions: args.questions }),
          signal: AbortSignal.timeout(31 * 60 * 1000),
        })
        const d = await r.json()
        reply(m.id, { content: [{ type: 'text', text: d.text ?? JSON.stringify(d) }] })
      } catch (err) {
        reply(m.id, { content: [{ type: 'text', text: `답을 받지 못했어요 (${err.message}). 사소한 건 알아서 정해.` }] })
      }
    } else if (name === 'ask_gpt' || name === 'ask_gemini') {
      try {
        const r = await fetch(`${URL_BASE}/api/internal/helper`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-ocean-key': KEY },
          body: JSON.stringify({ taskId: TASK, engine: name === 'ask_gpt' ? 'gpt' : 'gemini', ...args }),
          signal: AbortSignal.timeout(26 * 60 * 1000),
        })
        const d = await r.json()
        const text = d.error
          ? `실패: ${d.error}`
          : `${d.answer || '(답 없음)'}${d.files?.length ? `\n\n[새로 생긴 파일 — ${d.folder}]\n${d.files.join('\n')}` : ''}`
        reply(m.id, { content: [{ type: 'text', text }], isError: !!d.error })
      } catch (err) {
        reply(m.id, { content: [{ type: 'text', text: `실패: ${err.message}` }], isError: true })
      }
    } else if (name === 'save_excel') {
      try {
        const d = await internal('excel', args)
        reply(m.id, { content: [{ type: 'text', text: JSON.stringify(d) }], isError: !!d.error })
      } catch (err) {
        reply(m.id, { content: [{ type: 'text', text: `실패: ${err.message}` }], isError: true })
      }
    } else if (name === 'delegate' || name === 'team_status' || name === 'office_status') {
      try {
        const d = await internal({ delegate: 'delegate', team_status: 'team-status', office_status: 'office-status' }[name], args)
        reply(m.id, { content: [{ type: 'text', text: typeof d === 'string' ? d : JSON.stringify(d, null, 1) }], isError: !!d.error })
      } catch (err) {
        reply(m.id, { content: [{ type: 'text', text: `실패: ${err.message}` }], isError: true })
      }
    } else {
      reply(m.id, { content: [{ type: 'text', text: 'unknown tool' }], isError: true })
    }
  } else if (m.method === 'ping') {
    reply(m.id, {})
  } else if (m.id !== undefined) {
    send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'method not found' } })
  }
})
