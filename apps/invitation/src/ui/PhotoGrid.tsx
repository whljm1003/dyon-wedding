import { useEffect, useRef, useState, type ReactNode } from 'react'
import { download } from '../lib/links'
import { getStore, type Photo, type Shelf } from '../lib/store'

type Action = (photo: Photo, close: () => void) => ReactNode

export function useBlobUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!blob) return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

/** 큰 사진을 받아 온다. 받는 동안과 실패했을 때는 작은 미리보기를 쓴다. */
export function useFull(shelf: Shelf, photo: Photo | undefined, wanted: boolean) {
  const id = photo?.id
  const [full, setFull] = useState<{ id: string; blob: Blob | null } | null>(null)
  useEffect(() => {
    if (!wanted || !id) return
    let live = true
    getStore().then((s) => s.getFull(shelf, id)).then(
      (blob) => { if (live) setFull({ id, blob }) },
      (e) => { console.error(e); if (live) setFull({ id, blob: null }) },
    )
    return () => { live = false }
  }, [shelf, id, wanted])
  const mine = full && full.id === id ? full : null
  return { blob: mine?.blob ?? null, failed: mine !== null && mine.blob === null }
}

const describe = (p: Photo) => (p.by ? `${p.by} 님이 올린 사진` : '사진')

function Thumb({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const url = useBlobUrl(photo.thumb)
  return (
    <button type="button" className="thumb" style={{ aspectRatio: `${photo.w} / ${photo.h}` }} onClick={onOpen} aria-label={`${describe(photo)} 크게 보기`}>
      {url && <img src={url} alt="" />}
    </button>
  )
}

/** 두 줄로 채우는 사진 목록. 높이가 낮은 줄에 차례로 놓아 순서와 빈자리를 함께 맞춘다. */
export function PhotoGrid({ photos, shelf, canSave = false, action }: {
  photos: Photo[]
  shelf: Shelf
  canSave?: boolean
  /** 크게 보기 화면에 더할 단추 (관리 화면의 '지우기') */
  action?: Action
}) {
  const [open, setOpen] = useState<number | null>(null)
  const columns: number[][] = [[], []]
  const heights = [0, 0]
  photos.forEach((p, i) => {
    const c = heights[0] <= heights[1] ? 0 : 1
    columns[c].push(i)
    heights[c] += p.h / p.w
  })
  return (
    <div className="photos">
      <div className="photo-grid">
        {columns.map((c, k) => <div key={k}>{c.map((i) => <Thumb key={photos[i].id} photo={photos[i]} onOpen={() => setOpen(i)} />)}</div>)}
      </div>
      {open !== null && photos[open] && (
        <Viewer photos={photos} index={open} shelf={shelf} canSave={canSave} action={action} onMove={setOpen} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}

export function Viewer({ photos, index, shelf, canSave = false, mono = false, action, onMove, onClose }: {
  photos: Photo[]
  index: number
  shelf: Shelf
  canSave?: boolean
  /** 흑백으로 보여 주고, 단추로 원래 색을 볼 수 있게 한다 */
  mono?: boolean
  action?: Action
  onMove: (i: number) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [color, setColor] = useState(false)
  const swipe = useRef<number | null>(null)
  const photo = photos[index]
  const { blob, failed } = useFull(shelf, photo, true)
  const url = useBlobUrl(blob ?? photo.thumb)

  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])

  const go = (step: number) => {
    const n = index + step
    if (n >= 0 && n < photos.length) onMove(n)
  }
  const save = async () => {
    if (!blob) return
    const file = new File([blob], `wedding-${photo.id.slice(0, 6)}.jpg`, { type: 'image/jpeg' })
    // 아이폰은 공유 창에서 '이미지 저장'을 눌러야 사진첩에 들어간다
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {})
    } else download(file, file.name)
  }

  return (
    <dialog
      ref={dialog} className="viewer" aria-label="사진 크게 보기"
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1) }}
    >
      <div
        className="viewer-photo"
        onPointerDown={(e) => { swipe.current = e.isPrimary ? e.clientX : null }}
        onPointerUp={(e) => {
          const dx = swipe.current === null ? 0 : e.clientX - swipe.current
          swipe.current = null
          if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1)
        }}
      >
        {url && <img src={url} alt={describe(photo)} draggable={false} className={mono && !color ? 'gray' : undefined} />}
      </div>
      <p className="viewer-caption" aria-live="polite">
        {failed ? '큰 사진을 불러오지 못했습니다.' : `${index + 1} / ${photos.length}${photo.by ? `, ${photo.by}` : ''}`}
      </p>
      <div className="viewer-bar">
        <button type="button" className="button" onClick={() => go(-1)} disabled={index === 0}>이전</button>
        <button type="button" className="button" onClick={() => go(1)} disabled={index === photos.length - 1}>다음</button>
        {mono && <button type="button" className="button" onClick={() => setColor(!color)}>{color ? '흑백으로 보기' : '색으로 보기'}</button>}
        {canSave && <button type="button" className="button" onClick={() => void save()} disabled={!blob}>저장</button>}
        {action?.(photo, onClose)}
        <button type="button" className="button" onClick={onClose} autoFocus>닫기</button>
      </div>
    </dialog>
  )
}
