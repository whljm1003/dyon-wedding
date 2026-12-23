import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { arrange } from '../lib/gallery'
import { INVITATION, type Photo } from '../lib/store'
import { useBlobUrl, useFull, Viewer } from '../ui/PhotoGrid'

const HOLD = 450 // 이보다 오래 누르면 '크게 보기'가 아니라 색을 보는 것으로 친다(ms)

/** 원본에 색이 있는지 작은 그림으로 확인한다. 처음부터 흑백인 사진에는 색 안내를 하지 않는다 */
async function hasColor(photo: Blob) {
  const img = await createImageBitmap(photo, { resizeWidth: 24, resizeHeight: 24 })
  const c = document.createElement('canvas')
  c.width = c.height = 24
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, 24, 24)
  let spread = 0
  for (let i = 0; i < data.length; i += 4) spread += Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2])
  return spread / (24 * 24) > 8
}

/**
 * 흑백 사진 한 장.
 * - 화면에 들어오면 인화지에 상이 떠오르듯 나타난다.
 * - 누르고 있거나 마우스를 올리면 그 자리에만 원래 색이 돌아온다. 같은 사진을 흑백과 컬러로 두 장 겹치고, 위의 컬러를 둥글게 오려 보여 준다.
 */
function Print({ photo, mono, large, label, onOpen }: { photo: Photo; mono: boolean; large: boolean; label: string; onOpen: () => void }) {
  const el = useRef<HTMLButtonElement>(null)
  const [near, setNear] = useState(false)
  const [seen, setSeen] = useState(false)
  const [lit, setLit] = useState(false)
  const press = useRef({ at: 0, x: 0, y: 0, held: false })
  const url = useBlobUrl(useFull(INVITATION, photo, large && near).blob ?? photo.thumb)

  useEffect(() => {
    // 큰 사진은 가까이 왔을 때만 받는다
    const early = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); early.disconnect() } }, { rootMargin: '700px' })
    const inside = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); inside.disconnect() } }, { threshold: 0.25 })
    early.observe(el.current!)
    inside.observe(el.current!)
    return () => { early.disconnect(); inside.disconnect() }
  }, [])

  const follow = (e: PointerEvent) => {
    const r = el.current!.getBoundingClientRect()
    el.current!.style.setProperty('--x', `${e.clientX - r.left}px`)
    el.current!.style.setProperty('--y', `${e.clientY - r.top}px`)
  }
  const off = () => setLit(false)
  return (
    <button
      ref={el} type="button" className={mono ? 'print print-mono' : 'print'} data-seen={seen} data-lit={lit}
      style={{ aspectRatio: `${photo.w} / ${photo.h}` }} aria-label={label}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') { follow(e); setLit(true) } }}
      onPointerDown={(e) => { press.current = { at: e.timeStamp, x: e.clientX, y: e.clientY, held: false }; follow(e); setLit(true) }}
      onPointerMove={follow}
      onPointerUp={(e) => {
        const p = press.current
        p.held = mono && (e.timeStamp - p.at > HOLD || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12)
        if (e.pointerType !== 'mouse') off()
      }}
      onPointerCancel={off}
      onPointerLeave={off}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0 || !press.current.held) onOpen() }}
    >
      {url && <img className="tone" src={url} alt="" draggable={false} />}
      {url && mono && <img className="tint" src={url} alt="" draggable={false} />}
    </button>
  )
}

/** 사진을 어디에 놓든 함께 쓰는 것: 한 장 그리기와 크게 보기 창 */
export function usePrints(photos: Photo[], mono: boolean) {
  const [open, setOpen] = useState<number | null>(null)
  const [color, setColor] = useState(false)
  const first = photos[0]
  useEffect(() => {
    if (!mono || !first) return
    let live = true
    hasColor(first.thumb).then((v) => { if (live) setColor(v) }).catch(() => {})
    return () => { live = false }
  }, [mono, first])
  return {
    color,
    print: (i: number, large = true) => (
      <Print key={photos[i].id} photo={photos[i]} mono={mono} large={large} label={`${i + 1}번째 사진 크게 보기`} onOpen={() => setOpen(i)} />
    ),
    viewer: open !== null && <Viewer photos={photos} index={open} shelf={INVITATION} mono={mono && color} onMove={setOpen} onClose={() => setOpen(null)} />,
  }
}

export function Gallery({ photos, from, to, print, color }: {
  photos: Photo[]
  /** 이 사진부터(from) 이 사진 앞까지(to) 놓는다. 나머지는 첫 화면과 초대하는 말, 답장에 쓴다 */
  from: number
  to: number
} & Pick<ReturnType<typeof usePrints>, 'print' | 'color'>) {
  const mine = photos.slice(from, to)
  if (!mine.length) return null
  return (
    <section className="gallery" aria-label="사진">
      {arrange(mine).map((row, k) => (
        <div key={mine[row.items[0]].id} className={`spread spread-${row.kind}`}>
          {row.items.map((i) => print(from + i, row.kind !== 'pair'))}
          {k === 0 && color && <p className="hint">사진을 지그시 누르면 그날의 색이 돌아옵니다</p>}
        </div>
      ))}
    </section>
  )
}
