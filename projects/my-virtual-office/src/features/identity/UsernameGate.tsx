import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import './EntryGate.css'

/*
 * 처음 로그인하면 아이디 정하기 (Google 이름 대신 내가 쓸 이름)
 * - 2~16자, 한글 · 영문 · 숫자 · _ .
 * - 이미 있는 아이디는 못 씀 (입력하는 동안 서버에 물어봄, 마지막 확인도 서버가)
 */

const RULE = /^[A-Za-z0-9가-힣_.]{2,16}$/

export default function UsernameGate({ suggestion, onDone, onCancel }: { suggestion?: string; onDone: () => void; onCancel?: () => void }) {
  const [name, setName] = useState(() => (suggestion && RULE.test(suggestion) ? suggestion : ''))
  const [state, setState] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'bad'>('idle')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const n = name.trim()
    if (!n) return setState('idle')
    if (!RULE.test(n)) return setState('bad')
    setState('checking')
    const t = setTimeout(async () => {
      if (!supabase) return
      const { data, error } = await supabase.rpc('username_available', { p_name: n })
      if (error) return setState('idle')
      setState(data ? 'ok' : 'taken')
    }, 350)
    return () => clearTimeout(t)
  }, [name])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase || state !== 'ok') return
    setSaving(true)
    const { error } = await supabase.rpc('claim_username', { p_name: name.trim() })
    setSaving(false)
    if (error) {
      setErr(error.message)
      if (error.message.includes('이미')) setState('taken')
      return
    }
    onDone()
  }

  const hint =
    state === 'ok'
      ? '✅ 쓸 수 있는 아이디예요'
      : state === 'taken'
        ? '❌ 이미 있는 아이디예요'
        : state === 'bad'
          ? '2~16자, 한글 · 영문 · 숫자 · _ . 만 쓸 수 있어요'
          : state === 'checking'
            ? '확인하는 중…'
            : '다른 사람에게 보일 이름이에요. 겹치는 아이디는 쓸 수 없어요.'

  return (
    <div className="eg-overlay" role="dialog" aria-modal="true" aria-label="아이디 정하기">
      <div className="eg-card">
        <span className="eg-eyebrow">MY ID</span>
        <h2>아이디를 정해 주세요</h2>
        <form className="eg-form" onSubmit={submit}>
          <label>
            아이디
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: yunjin_01" autoFocus maxLength={16} />
          </label>
          <p className={state === 'ok' ? 'eg-ok' : state === 'taken' || state === 'bad' ? 'eg-err' : 'eg-sub'}>{hint}</p>
          {err && state !== 'taken' && <p className="eg-err">{err}</p>}
          <div className="eg-row">
            {onCancel && (
              <button type="button" className="eg-ghost-btn" onClick={onCancel}>
                취소
              </button>
            )}
            <button type="submit" className="eg-primary" disabled={state !== 'ok' || saving}>
              {saving ? '저장 중…' : '이 아이디로 하기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
