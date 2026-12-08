import { useState } from 'react'
import type { ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Avatar3D } from '../../components/AvatarModel'
import { useModelList } from './glbModels'
import {
  BLUSH_STYLES,
  BOTTOM_COLORS,
  CLOTHES_COLORS,
  DEFAULT_AVATAR,
  EYE_COLORS,
  EYE_SHAPES,
  FACE_SHAPES,
  HAIR_COLORS,
  HAIR_STYLES,
  HAT_COLORS,
  HAT_STYLES,
  MOUTH_COLORS,
  MOUTH_SHAPES,
  NOSE_SHAPES,
  OUTFITS,
  SKIN_COLORS,
  normalizeAvatar,
  randomAvatar,
  sameAvatar,
} from './avatarTypes'
import type { Avatar, FaceShape } from './avatarTypes'
import { faceIcon } from './faceTexture'
import './CharacterCreator.css'

/* 캐릭터 만들기 / 바꾸기 — 실시간 3D 미리보기 + 헤어 · 얼굴 · 옷 · 모자 탭 */

type Tab = 'model' | 'hair' | 'face' | 'outfit' | 'hat'
const TABS: { id: Tab; label: string }[] = [
  { id: 'model', label: '🧑 3D 모델' },
  { id: 'hair', label: '💇 헤어' },
  { id: 'face', label: '🙂 얼굴' },
  { id: 'outfit', label: '👗 옷' },
  { id: 'hat', label: '🎩 모자' },
]

function Preview({ avatar, rotate = true, small = false, close = false }: { avatar: Avatar; rotate?: boolean; small?: boolean; close?: boolean }) {
  const cam: [number, number, number] = close ? [0, 1.22, 1.7] : [0, 1.0, small ? 3.6 : 3.2]
  return (
    <Canvas key={close ? 'close' : 'full'} shadows dpr={[1, 2]} camera={{ position: cam, fov: 34 }}>
      <ambientLight intensity={0.75} />
      <directionalLight position={[2, 4, 3]} intensity={1.4} castShadow />
      <hemisphereLight args={['#FFFFFF', '#E9DCEB', 0.5]} />
      <group position={[0, -0.05, 0]}>
        <Avatar3D avatar={avatar} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[0.6, 40]} />
          <meshStandardMaterial color="#FFFFFF" transparent opacity={0.7} />
        </mesh>
      </group>
      <OrbitControls
        target={close ? [0, 1.12, 0] : [0, 0.75, 0]}
        enableZoom={false}
        enablePan={false}
        autoRotate={rotate && !close}
        autoRotateSpeed={1.6}
        minPolarAngle={1.1}
        maxPolarAngle={1.7}
      />
    </Canvas>
  )
}

function Swatches({ colors, value, onPick, label }: { colors: string[]; value: string; onPick: (c: string) => void; label: string }) {
  return (
    <div className="cc-swatches" role="radiogroup" aria-label={label}>
      {colors.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} className={value === c ? 'on' : ''} style={{ background: c }} onClick={() => onPick(c)} />
      ))}
    </div>
  )
}

function Choices<T extends string>({
  items,
  value,
  onPick,
  render,
  wide = false,
}: {
  items: { id: T; label: string }[]
  value: T
  onPick: (v: T) => void
  render?: (id: T) => ReactNode
  wide?: boolean
}) {
  return (
    <div className={`cc-choices${wide ? ' wide' : ''}`}>
      {items.map((it) => (
        <button key={it.id} type="button" className={value === it.id ? 'on' : ''} onClick={() => onPick(it.id)}>
          {render && <span className="cc-ico">{render(it.id)}</span>}
          <span className="cc-lbl">{it.label}</span>
        </button>
      ))}
    </div>
  )
}

/** 얼굴형 아이콘 (윤곽선) */
const FACE_PATH: Record<FaceShape, string> = {
  oval: 'M20 4 C33 4 36 14 36 22 C36 33 28 42 20 42 C12 42 4 33 4 22 C4 14 7 4 20 4Z',
  round: 'M20 5 C32 5 37 13 37 23 C37 34 30 40 20 40 C10 40 3 34 3 23 C3 13 8 5 20 5Z',
  heart: 'M20 5 C33 5 37 12 37 19 C37 28 28 37 20 43 C12 37 3 28 3 19 C3 12 7 5 20 5Z',
  square: 'M20 5 C32 5 36 11 36 19 L36 32 C36 38 30 41 20 41 C10 41 4 38 4 32 L4 19 C4 11 8 5 20 5Z',
  triangle: 'M20 4 C34 4 38 10 38 16 C38 26 27 37 20 43 C13 37 2 26 2 16 C2 10 6 4 20 4Z',
}

function FaceShapeIcon({ shape, skin }: { shape: FaceShape; skin: string }) {
  return (
    <svg viewBox="0 0 40 46" width="34" height="38" aria-hidden>
      <path d={FACE_PATH[shape]} fill={skin} stroke="#6B5B6E" strokeWidth="1.6" />
    </svg>
  )
}

export default function CharacterCreator({
  mode,
  initial: rawInitial,
  previous,
  onSave,
  onCancel,
}: {
  mode: 'first' | 'edit'
  initial: Avatar
  previous: Avatar | null
  onSave: (a: Avatar) => void
  onCancel?: () => void
}) {
  const initial = normalizeAvatar(rawInitial)
  const [draft, setDraft] = useState<Avatar>(initial)
  const models = useModelList()
  const [tab, setTab] = useState<Tab>(initial.model ? 'model' : 'hair')
  const set = (p: Partial<Avatar>) => setDraft({ ...draft, ...p })
  const changed = !sameAvatar(draft, initial)
  const icon = (region: 'eyes' | 'nose' | 'mouth', p: Partial<Avatar>) => <img src={faceIcon({ ...draft, ...p }, region)} alt="" />

  return (
    <div className="cc-overlay" role="dialog" aria-modal="true" aria-label="캐릭터 만들기">
      <div className="cc-card">
        <header className="cc-head">
          <div>
            <span>{mode === 'first' ? 'WELCOME TO MY VIRTUAL OFFICE' : 'MY PROFILE'}</span>
            <h2>{mode === 'first' ? '먼저 내 캐릭터를 만들어요' : 'Customize Character'}</h2>
          </div>
          {mode === 'edit' && onCancel && (
            <button className="cc-close" onClick={onCancel} aria-label="닫기">
              ×
            </button>
          )}
        </header>

        <div className="cc-body">
          <div className="cc-stage">
            <div className="cc-preview">
              <Preview avatar={draft} close={tab === 'face'} />
              <span className="cc-tag">{mode === 'edit' && changed ? '변경 후' : 'My Character'}</span>
            </div>
            {mode === 'edit' && changed && (
              <div className="cc-before">
                <Preview avatar={initial} rotate={false} small />
                <span className="cc-tag">변경 전</span>
              </div>
            )}
            <div className="cc-quick">
              <button onClick={() => setDraft(randomAvatar())}>🎲 Randomize</button>
              <button onClick={() => setDraft(DEFAULT_AVATAR)}>기본 캐릭터</button>
              {previous && <button onClick={() => setDraft(normalizeAvatar(previous))}>↺ 이전 설정</button>}
              {changed && mode === 'edit' && <button onClick={() => setDraft(initial)}>되돌리기</button>}
            </div>
          </div>

          <div className="cc-options">
            <nav className="cc-tabs" role="tablist">
              {TABS.filter((t) => t.id !== 'model' || models.length > 0).map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </nav>

            {tab === 'model' && (
              <div className="cc-sprites">
                <p className="cc-note">3D 모델 캐릭터 중에 골라요. 머리 · 옷 · 소품이 모델에 다 들어 있어요.</p>
                <div className="cc-sprite-grid">
                  {models.map((m) => (
                    <button key={m.id} type="button" className={draft.model === m.id ? 'on' : ''} onClick={() => set({ model: m.id })} title={m.label}>
                      {m.thumb ? <img src={m.thumb} alt={m.label} loading="lazy" /> : <span className="cc-model-ico">🧑</span>}
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className={`cc-sprite-3d${!draft.model ? ' on' : ''}`} onClick={() => {
                  set({ model: '' })
                  setTab('hair')
                }}>
                  🛠️ 직접 꾸미기 (헤어 · 얼굴 · 옷 · 모자)
                </button>
              </div>
            )}
            {tab !== 'model' && draft.model && (
              <p className="cc-note">
                지금은 3D 모델 캐릭터예요. 여기서 바꾼 건 <b>직접 꾸민 캐릭터</b>에만 보여요.{' '}
                <button type="button" className="cc-inline-btn" onClick={() => set({ model: '' })}>
                  직접 꾸민 캐릭터로 바꾸기
                </button>
              </p>
            )}
            {tab === 'hair' && (
              <>
                <section>
                  <h3>헤어스타일</h3>
                  <Choices items={HAIR_STYLES} value={draft.hairStyle} onPick={(hairStyle) => set({ hairStyle })} />
                </section>
                <section>
                  <h3>머리색</h3>
                  <Swatches label="머리색" colors={HAIR_COLORS} value={draft.hair} onPick={(hair) => set({ hair })} />
                </section>
              </>
            )}

            {tab === 'face' && (
              <>
                <section>
                  <h3>얼굴형</h3>
                  <Choices items={FACE_SHAPES} value={draft.faceShape} onPick={(faceShape) => set({ faceShape })} render={(id) => <FaceShapeIcon shape={id} skin={draft.skin} />} />
                </section>
                <section>
                  <h3>피부색</h3>
                  <Swatches label="피부색" colors={SKIN_COLORS} value={draft.skin} onPick={(skin) => set({ skin })} />
                </section>
                <section>
                  <h3>눈 모양</h3>
                  <Choices items={EYE_SHAPES} value={draft.eyeShape} onPick={(eyeShape) => set({ eyeShape })} render={(id) => icon('eyes', { eyeShape: id })} wide />
                </section>
                <section>
                  <h3>눈동자 색</h3>
                  <Swatches label="눈 색" colors={EYE_COLORS} value={draft.eyeColor} onPick={(eyeColor) => set({ eyeColor })} />
                </section>
                <section>
                  <h3>코</h3>
                  <Choices items={NOSE_SHAPES} value={draft.noseShape} onPick={(noseShape) => set({ noseShape })} render={(id) => icon('nose', { noseShape: id })} />
                </section>
                <section>
                  <h3>입 모양</h3>
                  <Choices items={MOUTH_SHAPES} value={draft.mouthShape} onPick={(mouthShape) => set({ mouthShape })} render={(id) => icon('mouth', { mouthShape: id })} />
                </section>
                <section>
                  <h3>입술 색</h3>
                  <Swatches label="입 색" colors={MOUTH_COLORS} value={draft.mouthColor} onPick={(mouthColor) => set({ mouthColor })} />
                </section>
                <section>
                  <h3>볼터치</h3>
                  <Choices items={BLUSH_STYLES} value={draft.blush} onPick={(blush) => set({ blush })} />
                </section>
              </>
            )}

            {tab === 'outfit' && (
              <>
                <section>
                  <h3>옷 스타일</h3>
                  <Choices items={OUTFITS} value={draft.outfit} onPick={(outfit) => {
                    const o = OUTFITS.find((x) => x.id === outfit)
                    set(o ? { outfit, clothes: o.main, bottom: o.point } : { outfit })
                  }} render={(id) => OUTFITS.find((o) => o.id === id)?.icon} />
                </section>
                <section>
                  <h3>메인 색</h3>
                  <Swatches label="옷 메인 색" colors={CLOTHES_COLORS} value={draft.clothes} onPick={(clothes) => set({ clothes })} />
                </section>
                <section>
                  <h3>포인트 색 (하의 · 리본 · 장식)</h3>
                  <Swatches label="포인트 색" colors={BOTTOM_COLORS} value={draft.bottom} onPick={(bottom) => set({ bottom })} />
                </section>
              </>
            )}

            {tab === 'hat' && (
              <>
                <section>
                  <h3>모자</h3>
                  <Choices items={HAT_STYLES} value={draft.hatStyle} onPick={(hatStyle) => set({ hatStyle })} render={(id) => HAT_STYLES.find((h) => h.id === id)?.icon} />
                </section>
                <section className={draft.hatStyle === 'none' ? 'cc-disabled' : ''}>
                  <h3>모자 색</h3>
                  <Swatches label="모자 색상" colors={HAT_COLORS} value={draft.hatColor} onPick={(hatColor) => set({ hatColor })} />
                </section>
              </>
            )}

            <div className="cc-actions">
              {mode === 'edit' && onCancel && (
                <button className="cc-secondary" onClick={onCancel}>
                  취소
                </button>
              )}
              <button className="cc-primary" onClick={() => onSave(draft)} disabled={mode === 'edit' && !changed}>
                {mode === 'first' ? '이 캐릭터로 입장하기 →' : '저장하기'}
              </button>
            </div>
            <p className="cc-note">지금은 이 브라우저에 저장돼요. 서버 연결 후에는 계정에 저장되어 Mac · iPad에서 똑같이 보여요.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
