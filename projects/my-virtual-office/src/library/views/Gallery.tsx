import { useEffect, useState } from 'react'
import { storeFiles, type FileMeta } from '../../lib/storage'
import { aiImage, aiImagePrompt, useAI } from '../ai'
import { Icon } from '../icons'
import { fmtDate, useLibrary, useSectionItems, type Item } from '../store'
import { AreaField, AttachButton, BlobImage, Empty, FileChips, TextField, type ViewProps } from './shared'
import { useSelected } from '../util'

/** 갤러리: 8F 작업실 (작업마다 시안 버전) · 결과물 갤러리 (최종본만) */
export function Gallery(p: ViewProps) {
  return p.section.key === 'gallery' ? <Finals /> : <Workshop {...p} />
}

function Workshop({ floor, section }: ViewProps) {
  const { add, update, remove } = useLibrary()
  const works = useSectionItems(floor.id, section.key)
  const [cur, setSel] = useSelected(works)
  const addVersion = (it: Item, files: FileMeta[], body = '') => update(it.id, { versions: [...(it.versions ?? []), { at: new Date().toISOString(), body, files }] })
  return (
    <div className="lw-split">
      <aside className="lw-side">
        <button className="lw-btn" onClick={() => setSel(add({ floor: floor.id, section: section.key, title: '새 작업', body: '', versions: [] }).id)}>
          <Icon name="plus" size={15} /> 새 작업
        </button>
        {works.map((w) => (
          <button key={w.id} className={`lw-side-item ${cur?.id === w.id ? 'on' : ''}`} onClick={() => setSel(w.id)}>
            <b>{w.title}</b>
            <small>시안 {w.versions?.length ?? 0} {w.final ? '· 최종본 있음' : ''}</small>
          </button>
        ))}
        {!works.length && <Empty>표지 · 아이콘 · 그림 작업을 하나씩 만들어 시안을 쌓아요.</Empty>}
      </aside>
      {cur ? (
        <div
          className="lw-scroll lw-editor"
          onPaste={async (e) => {
            // ChatGPT 에서 복사한 그림을 붙여 넣으면 바로 시안으로
            const imgs = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'))
            if (!imgs.length) return
            e.preventDefault()
            addVersion(cur, await storeFiles(imgs))
          }}
        >
          <TextField label="작업 이름 · 목표" value={cur.title} onChange={(v) => update(cur.id, { title: v })} />
          <AreaField label="참고 · 수정 요청 메모" rows={4} value={cur.body} onChange={(v) => update(cur.id, { body: v })} />
          <ImageMaker key={cur.id} it={cur} onSave={(fs, body) => addVersion(cur, fs, body)} />
          <div className="lw-row-files">
            <AttachButton label="시안 올리기" accept="image/*" onFiles={(fs) => addVersion(cur, fs)} />
            <small className="lw-note">그림을 복사해서 여기에 붙여 넣어도(⌘V) 시안이 돼요.</small>
          </div>
          <div className="lw-versions-grid">
            {[...(cur.versions ?? [])].reverse().map((v, i, arr) => {
              const f = v.files?.[0]
              const isFinal = cur.final && cur.files?.[0]?.id === f?.id
              return (
                <figure key={v.at} className={isFinal ? 'final' : ''}>
                  {f && (f.type.startsWith('image/') ? <BlobImage file={f} className="lw-thumb" /> : <FileChips files={v.files} />)}
                  <figcaption>
                    시안 {arr.length - i} · {fmtDate(v.at)}
                    {f && (
                      <button className="lw-btn small ghost" onClick={() => update(cur.id, { final: true, files: [f] })}>
                        {isFinal ? '최종본 ✓' : '최종본으로'}
                      </button>
                    )}
                  </figcaption>
                </figure>
              )
            })}
          </div>
          <button className="lw-link danger" onClick={() => (remove(cur.id), setSel(null))}>
            <Icon name="trash" size={14} /> 작업 지우기
          </button>
        </div>
      ) : (
        <Empty>왼쪽에서 작업을 고르세요.</Empty>
      )}
    </div>
  )
}

/* ---------- 이미지 만들기: ChatGPT 에 붙여 넣기(무료) · 바로 만들기(OpenAI 요금) ---------- */

type Mode = 'chatgpt' | 'direct'
const SIZES = [
  { v: '1024x1024', label: '정사각' },
  { v: '1536x1024', label: '가로' },
  { v: '1024x1536', label: '세로' },
]
const MODE_KEY = 'mvo-8f-image-mode'

function ImageMaker({ it, onSave }: { it: Item; onSave: (files: FileMeta[], body: string) => void }) {
  const { update } = useLibrary()
  const ai = useAI()
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === 'direct' ? 'direct' : 'chatgpt'))
  const [writing, setWriting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [size, setSize] = useState('1024x1024')
  const [made, setMade] = useState<{ file: File; url: string; prompt: string } | 'wait' | { error: string } | null>(null)
  const prompt = it.fields?.prompt ?? ''
  const ko = it.fields?.promptKo ?? ''
  const setPrompt = (v: string, k = ko) => update(it.id, { fields: { ...it.fields, prompt: v, promptKo: k } })

  useEffect(() => () => {
    if (made && made !== 'wait' && 'url' in made) URL.revokeObjectURL(made.url)
  }, [made])

  const pick = (m: Mode) => (setMode(m), localStorage.setItem(MODE_KEY, m))
  const write = async () => {
    setWriting(true)
    const out = await aiImagePrompt(it.title, it.body, it.versions?.length ?? 0, prompt || undefined)
    setWriting(false)
    if (out) setPrompt(out.prompt, out.ko)
  }
  const copy = async () => {
    await navigator.clipboard.writeText(prompt)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }
  const make = async () => {
    setMade('wait')
    const out = await aiImage(prompt, size)
    setMade('error' in out ? out : { file: out.file, url: URL.createObjectURL(out.file), prompt: out.prompt })
  }
  const keep = async () => {
    if (!made || made === 'wait' || !('file' in made)) return
    onSave(await storeFiles([made.file]), prompt)
    setMade(null)
  }

  return (
    <div className="lw-imgmaker">
      <div className="lw-imgmaker-head">
        <b>이미지 만들기</b>
        <div className="lw-seg">
          <button className={mode === 'chatgpt' ? 'on' : ''} onClick={() => pick('chatgpt')}>
            ChatGPT에 붙여 넣기 <small>무료</small>
          </button>
          <button className={mode === 'direct' ? 'on' : ''} onClick={() => pick('direct')}>
            바로 만들기 <small>OpenAI 요금</small>
          </button>
        </div>
      </div>

      <AreaField label="프롬프트 (직접 고쳐도 돼요)" rows={4} value={prompt} placeholder="사서에게 써 달라고 하거나 직접 적어요." onChange={(v) => setPrompt(v)} />
      {ko && <small className="lw-why">사서: {ko}</small>}

      <div className="lw-actions start">
        {ai.on && (
          <button className="lw-btn ghost" onClick={write} disabled={writing}>
            <Icon name="librarian" size={15} /> {writing ? '사서가 쓰는 중…' : prompt ? '사서에게 다시 써 달라기' : '사서에게 프롬프트 써 달라기'}
          </button>
        )}
        {mode === 'chatgpt' ? (
          <>
            <button className="lw-btn" onClick={copy} disabled={!prompt.trim()}>
              {copied ? '복사했어요 ✓' : '프롬프트 복사'}
            </button>
            <a className="lw-btn ghost" href="https://chatgpt.com/" target="_blank" rel="noreferrer">
              ChatGPT 열기 ↗
            </a>
          </>
        ) : (
          <>
            <div className="lw-seg small">
              {SIZES.map((s) => (
                <button key={s.v} className={size === s.v ? 'on' : ''} onClick={() => setSize(s.v)}>
                  {s.label}
                </button>
              ))}
            </div>
            <button className="lw-btn" onClick={make} disabled={!prompt.trim() || made === 'wait'}>
              {made === 'wait' ? '만드는 중… (1분쯤)' : '한 장 만들기'}
            </button>
          </>
        )}
      </div>
      <small className="lw-note">
        {mode === 'chatgpt'
          ? '복사한 프롬프트를 ChatGPT에 붙여 넣고, 나온 그림을 저장하거나 복사해서 아래 "시안 올리기" 또는 ⌘V로 넣어요.'
          : '누를 때마다 한 장씩 OpenAI 크레딧이 쓰여요. 만든 그림은 "시안으로 저장"을 눌러야 저장돼요.'}
      </small>

      {made && made !== 'wait' && (
        <div className="lw-proposal recap">
          {'error' in made ? (
            <>
              <small>{made.error}</small>
              <div className="lw-actions">
                <button className="lw-btn ghost" onClick={() => setMade(null)}>
                  닫기
                </button>
              </div>
            </>
          ) : (
            <>
              <small className="lw-why">새 시안이에요. 저장할까요?</small>
              <img src={made.url} alt="새 시안" className="lw-thumb big" />
              <div className="lw-actions">
                <button className="lw-btn" onClick={keep}>
                  시안으로 저장
                </button>
                <button className="lw-btn ghost" onClick={() => setMade(null)}>
                  버리기
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function Finals() {
  const { items } = useLibrary()
  const finals = items.filter((it) => it.section === 'workshop' && it.final && it.files?.[0])
  if (!finals.length) return <Empty>8F 작업실에서 "최종본으로"를 누른 결과물이 여기 걸려요.</Empty>
  return (
    <div className="lw-scroll">
      <div className="lw-gallery">
        {finals.map((w) => (
          <figure key={w.id}>
            {w.files![0].type.startsWith('image/') ? <BlobImage file={w.files![0]} className="lw-thumb big" /> : <FileChips files={w.files} />}
            <figcaption>
              <b>{w.title}</b>
              <FileChips files={w.files} />
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}
