import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatSize, getFile, openFile, storeFiles, type FileMeta } from '../../lib/storage'
import { ALL_PLACES, floorById, placeLabel, type Floor, type Section } from '../floors'
import { Icon, Pin } from '../icons'
import { useNav } from '../store'

export interface ViewProps {
  floor: Floor
  section: Section
}

/** 층 · 섹션 칩 (누르면 그곳으로) */
export function PlaceChip({ floor, section, item, label }: { floor: string; section: string; item?: string; label?: string }) {
  const { go } = useNav()
  const f = floorById(floor)
  return (
    <button className="lw-chip" onClick={() => go(floor, section, item ?? null)}>
      <Icon name="book" size={15} />
      <span className="lw-chip-dot" style={{ background: f.main }} />
      {label ?? placeLabel(floor, section)}
      <span aria-hidden>›</span>
    </button>
  )
}

export function PlaceSelect({ value, onChange }: { value: { floor: string; section: string }; onChange: (v: { floor: string; section: string }) => void }) {
  return (
    <select className="lw-select" value={`${value.floor}:${value.section}`} onChange={(e) => {
      const [floor, section] = e.target.value.split(':')
      onChange({ floor, section })
    }}>
      {ALL_PLACES.map((p) => (
        <option key={`${p.floor}:${p.section}`} value={`${p.floor}:${p.section}`}>
          {p.label}
        </option>
      ))}
    </select>
  )
}

export function MiniPin({ floor }: { floor: string }) {
  const f = floorById(floor)
  return <Pin main={f.main} accent={f.accent} size={16} />
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="lw-empty">{children}</div>
}

/** 파일 붙이기 버튼 */
export function AttachButton({ onFiles, accept, label = '파일' }: { onFiles: (f: FileMeta[]) => void; accept?: string; label?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className="lw-btn ghost" onClick={() => ref.current?.click()}>
        <Icon name="paperclip" size={15} /> {label}
      </button>
      <input
        ref={ref}
        type="file"
        multiple
        hidden
        accept={accept}
        onChange={async (e) => {
          if (e.target.files?.length) onFiles(await storeFiles(e.target.files))
          e.target.value = ''
        }}
      />
    </>
  )
}

export function FileChips({ files, onRemove }: { files?: FileMeta[]; onRemove?: (id: string) => void }) {
  if (!files?.length) return null
  return (
    <div className={`lw-files ${files.length > 4 ? 'many' : ''}`}>
      {files.map((f) => (
        <span key={f.id} className="lw-file" title={f.name}>
          <button onClick={() => void openFile(f)} title="열기">
            <Icon name="doc" size={14} /> <span className="lw-file-name">{f.name}</span> <small>{formatSize(f.size)}</small>
          </button>
          {onRemove && (
            <button onClick={() => onRemove(f.id)} aria-label="빼기">
              ×
            </button>
          )}
        </span>
      ))}
    </div>
  )
}

/** 이미지 파일을 화면에 보여주기 (IndexedDB · 계정 저장소에서) */
export function BlobImage({ file, className }: { file: FileMeta; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let u: string | null = null
    let alive = true
    void getFile(file.id, file.owner).then((b) => {
      if (b && alive) {
        u = URL.createObjectURL(b)
        setUrl(u)
      }
    })
    return () => {
      alive = false
      if (u) URL.revokeObjectURL(u)
    }
  }, [file.id, file.owner])
  return url ? <img className={className} src={url} alt={file.name} /> : <div className={`${className ?? ''} lw-img-wait`} />
}

/** 글자 입력 칸 (바로 저장) */
export function TextField({ label, value, onChange, placeholder, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <label className="lw-field">
      <span>{label}</span>
      <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

export function AreaField({ label, value, onChange, placeholder, rows = 6 }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <label className="lw-field grow">
      {label && <span>{label}</span>}
      <textarea rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
