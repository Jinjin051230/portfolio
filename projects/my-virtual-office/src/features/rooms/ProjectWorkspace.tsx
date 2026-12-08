import { useState } from 'react'
import type { FormEvent } from 'react'
import { uid, useLocalState } from '../../lib/storage'
import type { FileMeta } from '../../lib/storage'
import { FileShelf, ItemList, Progress, Section, progressOf } from './common'
import type { Item } from './common'

/* Project Room: 프로젝트 → 방향 · 계획 · 현황 · 필요한 것 · 한 것 · 결과 · 파일 · 사이트 */

const STAGES = ['아이디어', '기획', '진행 중', '마무리', '완료'] as const

interface Project {
  id: string
  name: string
  stage: number
  direction: string
  status: string
  siteUrl: string
  plan: Item[]
  needs: Item[]
  done: Item[]
  results: Item[]
  files: FileMeta[]
}

const normalizeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`)

export default function ProjectWorkspace({ accent }: { accent: string }) {
  const [projects, setProjects] = useLocalState<Project[]>('mvo-projects', () => [
    {
      id: uid(),
      name: 'My Virtual Office',
      stage: 2,
      direction: '공간 자체가 UI가 되는 개인 3D 가상 오피스',
      status: '3D 구조 + Challenge Board + 방별 작업 공간 진행 중',
      siteUrl: '',
      plan: [],
      needs: [{ id: uid(), text: 'Supabase 연결 (로그인 · 권한)', done: false }],
      done: [{ id: uid(), text: '아이소메트릭 3D 오피스', done: true }],
      results: [],
      files: [],
    },
  ])
  const [openId, setOpenId] = useState<string | null>(projects[0]?.id ?? null)
  const [name, setName] = useState('')
  const [preview, setPreview] = useState(false)

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const p: Project = { id: uid(), name: name.trim(), stage: 0, direction: '', status: '', siteUrl: '', plan: [], needs: [], done: [], results: [], files: [] }
    setProjects([...projects, p])
    setOpenId(p.id)
    setName('')
  }
  const update = (id: string, patch: Partial<Project>) => setProjects(projects.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  const open = projects.find((p) => p.id === openId)

  return (
    <>
      <Section title="프로젝트" hint={`${projects.length}개`}>
        <div className="ws-cards">
          {projects.map((p) => (
            <button key={p.id} className={`ws-card${openId === p.id ? ' on' : ''}`} style={{ ['--c' as string]: accent }} onClick={() => setOpenId(openId === p.id ? null : p.id)}>
              <span className="ws-card-code">{STAGES[p.stage]}</span>
              <strong>{p.name}</strong>
              <Progress value={progressOf([...p.plan, ...p.needs])} color={accent} />
              <small>{p.siteUrl ? '🔗 사이트 연결됨' : `파일 ${p.files.length}개`}</small>
            </button>
          ))}
        </div>
        <form onSubmit={add} className="ws-inline-form">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="새 프로젝트 이름" />
          <button type="submit" style={{ background: accent }}>
            + 프로젝트
          </button>
        </form>
      </Section>

      {open && (
        <div className="ws-detail" style={{ ['--c' as string]: accent }}>
          <div className="ws-detail-head">
            <h3>{open.name}</h3>
            <button
              className="ws-danger"
              onClick={() => {
                if (confirm(`'${open.name}' 프로젝트를 삭제할까요?`)) {
                  setProjects(projects.filter((p) => p.id !== open.id))
                  setOpenId(null)
                }
              }}
            >
              삭제
            </button>
          </div>

          <div className="ws-stages">
            {STAGES.map((s, i) => (
              <button key={s} className={i <= open.stage ? 'on' : ''} onClick={() => update(open.id, { stage: i })}>
                {s}
              </button>
            ))}
          </div>

          <Section title="방향">
            <textarea className="ws-textarea" rows={2} value={open.direction} placeholder="이 프로젝트로 무엇을 만들고 싶은지" onChange={(e) => update(open.id, { direction: e.target.value })} />
          </Section>
          <Section title="현황">
            <textarea className="ws-textarea" rows={2} value={open.status} placeholder="지금 어디까지 왔는지" onChange={(e) => update(open.id, { status: e.target.value })} />
          </Section>

          <div className="ws-columns">
            <Section title="계획">
              <ItemList items={open.plan} onChange={(v) => update(open.id, { plan: v })} placeholder="할 일" withDue />
            </Section>
            <Section title="필요한 것">
              <ItemList items={open.needs} onChange={(v) => update(open.id, { needs: v })} placeholder="필요한 기술 · 자료 · 사람" />
            </Section>
            <Section title="한 것">
              <ItemList items={open.done} onChange={(v) => update(open.id, { done: v })} placeholder="완료한 작업" checkable={false} />
            </Section>
            <Section title="결과">
              <ItemList items={open.results} onChange={(v) => update(open.id, { results: v })} placeholder="결과물 · 배운 점 · 수치" checkable={false} />
            </Section>
          </div>

          <Section title="사이트 연결" hint="만든 사이트가 있다면">
            <div className="ws-inline-form">
              <input value={open.siteUrl} onChange={(e) => update(open.id, { siteUrl: e.target.value.trim() })} placeholder="https://my-site.vercel.app" />
              {open.siteUrl && (
                <>
                  <a className="ws-link-btn" href={normalizeUrl(open.siteUrl)} target="_blank" rel="noopener noreferrer">
                    열기 ↗
                  </a>
                  <button type="button" onClick={() => setPreview(!preview)}>
                    {preview ? '미리보기 닫기' : '미리보기'}
                  </button>
                </>
              )}
            </div>
            {open.siteUrl && preview && (
              <>
                <iframe className="ws-site" src={normalizeUrl(open.siteUrl)} title={`${open.name} 사이트`} sandbox="allow-scripts allow-same-origin allow-forms" />
                <p className="ws-note">일부 사이트는 보안 설정 때문에 미리보기가 막힐 수 있어요. 그럴 땐 '열기'를 눌러 주세요.</p>
              </>
            )}
          </Section>

          <Section title="파일">
            <FileShelf files={open.files} onChange={(f) => update(open.id, { files: f })} />
          </Section>
        </div>
      )}
    </>
  )
}
