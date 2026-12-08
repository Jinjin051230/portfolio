import { useState } from 'react'
import type { FormEvent } from 'react'
import { newVisitor, ownerSignIn, submitApplication } from './identity'
import type { Identity } from './identity'
import { signInWithGoogle } from './cloudAuth'
import './EntryGate.css'

/* 처음 들어온 사람: 유령으로 둘러볼지 / 캐릭터를 만들지(승인 요청) 고르기 */

type Step = 'choose' | 'apply' | 'thanks' | 'done' | 'owner'

export function ApplyForm({ onSubmitted, onCancel }: { onSubmitted: (name: string, email: string) => void; onCancel?: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    const m = email.trim()
    if (!n) return setErr('아이디를 적어 주세요')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return setErr('Gmail 주소를 정확히 적어 주세요')
    submitApplication(n, m)
    onSubmitted(n, m)
  }
  return (
    <form className="eg-form" onSubmit={submit}>
      <label>
        아이디
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="사람들에게 보일 이름" autoFocus maxLength={20} />
      </label>
      <label>
        Gmail
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="yourname@gmail.com" type="email" />
      </label>
      {err && <p className="eg-err">{err}</p>}
      <div className="eg-row">
        {onCancel && (
          <button type="button" className="eg-ghost-btn" onClick={onCancel}>
            ← 뒤로
          </button>
        )}
        <button type="submit" className="eg-primary">
          승인 요청 보내기 (Apply)
        </button>
      </div>
    </form>
  )
}

export default function EntryGate({ onEnter, cloud = false }: { onEnter: (i: Identity | null) => void; cloud?: boolean }) {
  const [step, setStep] = useState<Step>('choose')
  const [applied, setApplied] = useState<{ name: string; email: string } | null>(null)
  const [pass, setPass] = useState('')
  const [passMsg, setPassMsg] = useState('')

  const owner = async (e: FormEvent) => {
    e.preventDefault()
    if (pass.length < 4) return setPassMsg('4자 이상')
    const r = await ownerSignIn(pass)
    if (r === 'wrong') return setPassMsg('암호가 달라요')
    onEnter({ id: 'host', role: 'owner', name: 'Owner', since: new Date().toISOString().slice(0, 10) })
  }

  return (
    <div className="eg-overlay" role="dialog" aria-modal="true" aria-label="입장">
      <div className="eg-card">
        {step === 'choose' && (
          <>
            <span className="eg-eyebrow">WELCOME TO MY VIRTUAL OFFICE</span>
            <h2>어떻게 들어오시겠어요?</h2>
            <div className="eg-choices">
              <button className="eg-choice" onClick={() => onEnter(newVisitor('guest', `Guest-${Math.floor(Math.random() * 900 + 100)}`))}>
                <span className="eg-emoji">👻</span>
                <strong>유령으로 둘러보기</strong>
                <small>가입 없이 바로 · 공개된 방만 볼 수 있어요</small>
              </button>
              {cloud ? (
                <button className="eg-choice" onClick={signInWithGoogle}>
                  <span className="eg-emoji">🔑</span>
                  <strong>Google로 로그인</strong>
                  <small>처음이면 승인 요청이 돼요 · 승인된 캐릭터 · 소유자도 여기로</small>
                </button>
              ) : (
                <button className="eg-choice" onClick={() => setStep('apply')}>
                  <span className="eg-emoji">🧑‍🎨</span>
                  <strong>캐릭터 만들기</strong>
                  <small>승인 요청 후 승인되면 내 캐릭터 · 내 방이 생겨요</small>
                </button>
              )}
            </div>
            {!cloud && (
              <button className="eg-link" onClick={() => setStep('owner')}>
                소유자이신가요?
              </button>
            )}
          </>
        )}

        {step === 'apply' && (
          <>
            <span className="eg-eyebrow">APPLY</span>
            <h2>승인 요청하기</h2>
            <p className="eg-sub">소유자가 확인하고 승인하면 캐릭터를 만들 수 있어요.</p>
            <ApplyForm
              onCancel={() => setStep('choose')}
              onSubmitted={(name, email) => {
                setApplied({ name, email })
                setStep('thanks')
              }}
            />
          </>
        )}

        {step === 'thanks' && applied && (
          <>
            <span className="eg-emoji big">💌</span>
            <h2>Apply를 해주셔서 감사합니다.</h2>
            <p className="eg-sub">유령으로 둘러보시겠습니까?</p>
            <div className="eg-row center">
              <button className="eg-primary" onClick={() => onEnter(newVisitor('pending', applied.name, applied.email))}>
                Y · 유령으로 둘러보기
              </button>
              <button className="eg-ghost-btn" onClick={() => setStep('done')}>
                N
              </button>
            </div>
          </>
        )}

        {step === 'done' && applied && (
          <>
            <span className="eg-emoji big">🙏</span>
            <h2>신청해주셔서 감사합니다</h2>
            <p className="eg-sub">되도록 빠른 시일내에 검토 후 알려드리겠습니다.</p>
            <button className="eg-link" onClick={() => onEnter(newVisitor('pending', applied.name, applied.email))}>
              그래도 지금 유령으로 둘러보기
            </button>
          </>
        )}

        {step === 'owner' && (
          <>
            <span className="eg-eyebrow">OWNER</span>
            <h2>소유자 입장</h2>
            <p className="eg-sub">이 브라우저에서 처음이면 지금 적는 암호가 소유자 암호가 돼요. (서버 연결 후에는 계정 로그인으로 바뀌어요)</p>
            <form className="eg-form" onSubmit={owner}>
              <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="소유자 암호" autoFocus />
              {passMsg && <p className="eg-err">{passMsg}</p>}
              <div className="eg-row">
                <button type="button" className="eg-ghost-btn" onClick={() => setStep('choose')}>
                  ← 뒤로
                </button>
                <button type="submit" className="eg-primary">
                  입장
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
