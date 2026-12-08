/* 섹션 아이콘 — 얇은 선 아이콘 (currentColor) */

const P: Record<string, string> = {
  inbox: 'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z',
  librarian: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM8.5 7h7M4 21v-1c0-3 3.5-5 8-5s8 2 8 5v1M7 21l5-3 5 3',
  check: 'M4 12l5 5L20 6M4 4h10M4 20h16',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7v5l3 2',
  books: 'M4 4h4v16H4zM10 4h4v16h-4zM15.5 5l3.8-1 2.7 15.5-3.8 1z',
  lamp: 'M8 3h8l3 8H5zM12 11v7M8 21h8M12 18v3',
  screen: 'M3 4h18v12H3zM8 20h8M12 16v4M7 12l3-3 2 2 4-4',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  target: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM12 11a1 1 0 1 1 0 2 1 1 0 0 1 0-2z',
  cards: 'M7 3h12v15H7zM4 6v15h12',
  hourglass: 'M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9',
  bubble: 'M4 5h16v11H10l-5 4v-4H4zM8 10.5h.01M12 10.5h.01M16 10.5h.01',
  puzzle: 'M3 6h6v-.5a2 2 0 1 1 4 0V6h6v6h-.5a2 2 0 1 0 0 4h.5v4H3z',
  headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v6H4zM17 15h3v6h-3z',
  feather: 'M20 4c-8 0-14 6-14 14v2M6 18h7c4 0 7-5 7-14M10 14h6',
  network: 'M5 5h4v4H5zM15 4h4v4h-4zM10 15h4v4h-4zM9 7h6M7 9l5 6M17 8l-4 7',
  calendar: 'M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 13h2M12 13h2M16 13h1M8 16h2M12 16h2',
  journal: 'M6 3h12v18H6zM9 3v18M12 8h4M12 11h4M3 6h3M3 10h3M3 14h3',
  newspaper: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 8h7M7 11h7M7 14h4',
  candle: 'M12 3c1.5 2 1.5 3.5 0 5-1.5-1.5-1.5-3 0-5zM9 9h6v11H9zM6 20h12',
  signpost: 'M12 3v18M5 6h11l2 2-2 2H5zM19 12H8l-2 2 2 2h11z',
  doc: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 15h7M9 18h4',
  mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6',
  briefcase: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18M11 13v2h2v-2',
  wrench: 'M14.5 4a4.5 4.5 0 0 0 4.9 6.1L20 11l-9.5 9.5a2.1 2.1 0 0 1-3-3L17 8l.9-.6A4.5 4.5 0 0 1 14.5 4z',
  devices: 'M3 5h13v10H3zM1 18h17M18 9h5v11h-5zM20 17h1',
  binder: 'M5 3h13v18H5zM5 7H3M5 12H3M5 17H3M9 3v18M12 8h4',
  pinboard: 'M3 4h18v14H3zM7 8h4v4H7zM13 7h4v3h-4zM13 12h4v3h-4zM12 18v3',
  palette: 'M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.5-4-8-9-8zM7.5 11a1 1 0 1 0 0-.1M10 7a1 1 0 1 0 0-.1M15 7a1 1 0 1 0 0-.1',
  frame: 'M3 4h18v16H3zM6 7h12v10H6zM6 15l4-4 3 3 2-2 3 3',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16 16l5 5',
  send: 'M3 11l18-8-8 18-2-8z',
  user: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 5v14M5 12h14',
  book: 'M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v14',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  back: 'M15 5l-7 7 7 7',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  paperclip: 'M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
}

export function Icon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[name] ?? P.book} />
    </svg>
  )
}

/** 지도 핀 (참고 아이콘을 다시 그린 모양) — 왼쪽 주색, 오른쪽 절반은 조금 어둡게 */
export function Pin({ main, accent, label, size = 40 }: { main: string; accent: string; label?: string | number; size?: number }) {
  const R = 40
  const d = 1.6 * R
  const phi = Math.acos(R / d)
  const cx = 46
  const cy = 46
  const px = R * Math.sin(phi)
  const py = R * Math.cos(phi)
  const path = `M${cx - px},${cy + py} L${cx},${cy + d} L${cx + px},${cy + py} A${R},${R} 0 1 0 ${cx - px},${cy + py} Z`
  const id = `pr-${main.slice(1)}`
  return (
    <svg width={size} height={(size * 116) / 92} viewBox="0 0 92 116" aria-hidden>
      <defs>
        <clipPath id={id}>
          <rect x={cx} y={0} width={92} height={116} />
        </clipPath>
      </defs>
      <ellipse cx={cx} cy={cy + d} rx={18} ry={4} fill="rgba(0,0,0,.35)" />
      <path d={path} fill={main} />
      <path d={path} fill="rgba(0,0,0,.22)" clipPath={`url(#${id})`} />
      <circle cx={cx} cy={cy} r={R * 0.56} fill={accent} />
      <circle cx={cx} cy={cy} r={R * 0.46} fill="#fff" />
      {label !== undefined && (
        <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="central" fontSize={22} fontWeight={700} fill={main}>
          {label}
        </text>
      )}
    </svg>
  )
}

/** 핀 모양 (viewBox 92×116) — 유리 핀 · 그림 핀이 같은 모양을 씀 */
function pinPath() {
  const R = 40
  const d = 1.6 * R
  const phi = Math.acos(R / d)
  const [cx, cy] = [46, 46]
  const [px, py] = [R * Math.sin(phi), R * Math.cos(phi)]
  return { R, d, cx, cy, path: `M${cx - px},${cy + py} L${cx},${cy + d} L${cx + px},${cy + py} A${R},${R} 0 1 0 ${cx - px},${cy + py} Z` }
}

/**
 * 유리 핀 — 층 창과 같은 색유리(--g-bg, 뒤가 흐리게 비침) + 크림 테두리 + 강조색 고리
 * 유리는 핀 모양으로 자른 칸(clip-path)에 backdrop-filter 를 걸어 만듦
 */
export function GlassPin({ label, size = 40 }: { label?: string | number; size?: number }) {
  const { R, d, cx, cy, path } = pinPath()
  const k = size / 92
  return (
    <span className="lib-pin-shape" style={{ width: size, height: 116 * k }}>
      <span className="lib-pin-glass" style={{ transform: `scale(${k})`, clipPath: `path('${path}')` }} />
      <svg width={size} height={116 * k} viewBox="0 0 92 116" aria-hidden>
        <ellipse cx={cx} cy={cy + d} rx={16} ry={3.5} fill="rgba(0,0,0,.35)" />
        {/* 왼쪽 위 빛 */}
        <path d={`M${cx - R * 0.62},${cy - R * 0.5} A${R * 0.8},${R * 0.8} 0 0 1 ${cx + R * 0.1},${cy - R * 0.8}`} fill="none" stroke="rgba(255,240,215,.75)" strokeWidth={3} strokeLinecap="round" />
        <path d={path} fill="none" stroke="rgba(255,246,230,.85)" strokeWidth={3} />
        <circle cx={cx} cy={cy} r={R * 0.52} fill="rgba(255,255,255,.08)" strokeWidth={4} style={{ stroke: "var(--g-hl)" }} />
        {label !== undefined && (
          <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="central" fontSize={24} fontWeight={800} style={{ fill: "var(--g-text)" }}>
            {label}
          </text>
        )}
      </svg>
    </span>
  )
}

