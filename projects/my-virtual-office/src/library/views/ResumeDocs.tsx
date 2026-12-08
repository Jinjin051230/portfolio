import { useEffect, useRef, useState } from 'react'
import { Icon } from '../icons'
import { connectGoogleDocs, createDoc, docUrl, DocsError, useGoogleDocs, writeDoc } from '../gdocs'
import { useLibrary, type Item } from '../store'
import { useSaveState } from '../../lib/personal'
import './lab.css'

/*
 * 6F 이력서 작업실 — 여기서 쓰는 이력서를 Google Docs 문서로 (쓰는 동안 몇 초마다 Docs 에도 저장)
 * 문서 id 는 이력서 항목(fields.gdoc)에 저장 → 다른 기기에서도 같은 문서로 이어짐
 */

type St = { kind: 'idle' | 'saving' | 'saved' | 'error'; msg?: string; at?: Date }

export function ResumeDocs({ it }: { it: Item }) {
  const { update } = useLibrary()
  const { uid } = useSaveState()
  const tok = useGoogleDocs()
  const id = it.fields?.gdoc
  const [st, setSt] = useState<St>({ kind: 'idle' })
  const sent = useRef('')
  const content = `${it.body}`

  const push = async (docId: string, body: string) => {
    setSt({ kind: 'saving' })
    try {
      await writeDoc(docId, body)
      sent.current = body
      setSt({ kind: 'saved', at: new Date() })
    } catch (e) {
      if (e instanceof DocsError && e.code === 'gone') update(it.id, { fields: { ...it.fields, gdoc: '' } })
      setSt({ kind: 'error', msg: e instanceof Error ? e.message : String(e) })
    }
  }

  // 쓰는 동안: 멈추고 3초 뒤 Docs 에 저장
  useEffect(() => {
    if (!id || !tok || content === sent.current) return
    const t = setTimeout(() => void push(id, content), 3000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, tok, content])

  const make = async () => {
    setSt({ kind: 'saving' })
    try {
      const docId = await createDoc(it.title || '이력서')
      update(it.id, { fields: { ...it.fields, gdoc: docId } })
      await push(docId, content)
    } catch (e) {
      setSt({ kind: 'error', msg: e instanceof Error ? e.message : String(e) })
    }
  }
  const connect = async () => {
    const err = await connectGoogleDocs()
    if (err) setSt({ kind: 'error', msg: err })
  }

  if (!uid)
    return (
      <div className="rd">
        <Icon name="doc" size={16} /> <span>로그인하면 이 이력서를 Google Docs 로 만들 수 있어요.</span>
      </div>
    )

  return (
    <div className="rd">
      <span className="rd-logo" aria-hidden>
        <Icon name="doc" size={16} />
      </span>
      <span className="rd-t">Google Docs</span>
      {!tok ? (
        <>
          <span className="rd-s">{id ? '연결이 끝났어요 — 다시 연결하면 이어서 저장돼요.' : '연결하면 여기서 쓰는 내용이 Docs 이력서로 만들어져요.'}</span>
          <button className="lw-btn small" onClick={connect}>
            {id ? '다시 연결' : 'Google Docs 연결'}
          </button>
        </>
      ) : !id ? (
        <>
          <span className="rd-s">연결됨 — 이 이력서를 Docs 문서로 만들까요?</span>
          <button className="lw-btn small" disabled={st.kind === 'saving'} onClick={make}>
            {st.kind === 'saving' ? '만드는 중…' : 'Docs 이력서 만들기'}
          </button>
        </>
      ) : (
        <>
          <span className={`rd-s ${st.kind}`}>
            {st.kind === 'saving'
              ? 'Docs에 저장 중…'
              : st.kind === 'error'
                ? st.msg
                : st.kind === 'saved'
                  ? `Docs에 저장됨 ${st.at!.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}`
                  : '쓰면 3초 뒤 Docs에 저장돼요'}
          </span>
          <a className="lw-btn small ghost" href={docUrl(id)} target="_blank" rel="noreferrer">
            Docs에서 열기 ↗
          </a>
          <button className="lw-btn small ghost" disabled={st.kind === 'saving'} onClick={() => void push(id, content)}>
            지금 저장
          </button>
        </>
      )}
      {st.kind === 'error' && !id && <span className="rd-s error">{st.msg}</span>}
      {id && <small className="rd-note">이력서는 여기서 고치세요 — Docs에서 직접 고친 내용은 다음 저장 때 여기 내용으로 바뀌어요. ■ 줄은 제목, - 줄은 글머리표가 돼요.</small>}
    </div>
  )
}
