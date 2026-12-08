import type { ReactNode } from 'react'

// 직원 답장용 아주 작은 마크다운 표시기 (굵게, `코드`, 링크, 목록, 제목, 코드 블록).
// HTML 을 직접 넣지 않아서 안전해요.

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+)/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const tok = m[0]
    const k = `${key}-${i++}`
    if (tok.startsWith('**')) out.push(<strong key={k}>{tok.slice(2, -2)}</strong>)
    else if (tok.startsWith('*')) out.push(<em key={k}>{tok.slice(1, -1)}</em>)
    else if (tok.startsWith('`')) out.push(<code key={k}>{tok.slice(1, -1)}</code>)
    else if (tok.startsWith('[')) {
      const [, label, href] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok)!
      out.push(<a key={k} href={href} target="_blank" rel="noreferrer">{label}</a>)
    } else out.push(<a key={k} href={tok} target="_blank" rel="noreferrer">{tok}</a>)
    last = m.index + tok.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n')
  const blocks: ReactNode[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  let code: string[] | null = null
  let para: string[] = []

  const flushPara = () => {
    if (para.length) {
      const k = `p${blocks.length}`
      blocks.push(<p key={k}>{para.flatMap((l, i) => (i ? [<br key={`${k}b${i}`} />, ...inline(l, `${k}-${i}`)] : inline(l, `${k}-${i}`)))}</p>)
      para = []
    }
  }
  const flushList = () => {
    if (list) {
      const k = `l${blocks.length}`
      const items = list.items.map((it, i) => <li key={i}>{inline(it, `${k}-${i}`)}</li>)
      blocks.push(list.ordered ? <ol key={k}>{items}</ol> : <ul key={k}>{items}</ul>)
      list = null
    }
  }

  for (const line of lines) {
    if (code) {
      if (line.trim().startsWith('```')) {
        blocks.push(<pre key={`c${blocks.length}`}><code>{code.join('\n')}</code></pre>)
        code = null
      } else code.push(line)
      continue
    }
    if (line.trim().startsWith('```')) {
      flushPara(); flushList()
      code = []
      continue
    }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line)
    const num = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    const head = /^(#{1,4})\s+(.*)$/.exec(line)
    if (bullet || num) {
      flushPara()
      const ordered = !!num
      if (!list || list.ordered !== ordered) { flushList(); list = { ordered, items: [] } }
      list.items.push((bullet ?? num)![1])
    } else if (head) {
      flushPara(); flushList()
      blocks.push(<h4 key={`h${blocks.length}`}>{inline(head[2], `h${blocks.length}`)}</h4>)
    } else if (!line.trim()) {
      flushPara(); flushList()
    } else {
      flushList()
      para.push(line)
    }
  }
  if (code) blocks.push(<pre key={`c${blocks.length}`}><code>{code.join('\n')}</code></pre>)
  flushPara(); flushList()
  return <>{blocks}</>
}
