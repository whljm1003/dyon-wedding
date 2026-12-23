import { useEffect, useRef, useState } from 'react'
import type { Content } from '../lib/content'
import { getStore, INVITATION, type Photo } from '../lib/store'
import { useBlobUrl } from '../ui/PhotoGrid'
import { UploadStatus } from '../ui/UploadStatus'
import { useUpload } from '../ui/useUpload'
import { saveContent } from './saveContent'

const MAX = 40

function Tile({ photo, index, count, onMove, onRemove }: {
  photo: Photo; index: number; count: number; onMove: (step: number) => void; onRemove: () => void
}) {
  const url = useBlobUrl(photo.thumb)
  return (
    <li>
      {url && <img src={url} alt={`${index + 1}번째 사진`} />}
      <div className="row">
        <button type="button" className="button" disabled={index === 0} onClick={() => onMove(-1)}>앞으로</button>
        <button type="button" className="button" disabled={index === count - 1} onClick={() => onMove(1)}>뒤로</button>
        <button type="button" className="button" onClick={onRemove}>지우기</button>
      </div>
    </li>
  )
}

/** 청첩장 사진. 올리기·순서·지우기는 '저장'을 누르지 않아도 바로 반영된다. */
export function PhotosEditor({ content, onSaved }: { content: Content; onSaved: (c: Content) => void }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  const [error, setError] = useState('')
  const saved = useRef(content)
  saved.current = content
  const added = useRef<Photo[]>([])
  const { upload, progress, failures } = useUpload(INVITATION, (p) => added.current.push(p))

  useEffect(() => {
    let live = true
    getStore().then((s) => s.listPhotos(INVITATION, 60)).then(({ photos: all }) => {
      if (!live) return
      const order = saved.current.photoIds
      // 순서에 없는 사진(올리다 끊긴 것)도 뒤에 붙여 보여 주어 지울 수 있게 한다
      setPhotos([...order.flatMap((id) => all.find((p) => p.id === id) ?? []), ...all.filter((p) => !order.includes(p.id))])
    }).catch((e) => { console.error(e); if (live) setError('사진을 불러오지 못했습니다. 화면을 새로 고쳐 주세요.') })
    return () => { live = false }
  }, [])

  const keep = async (next: Photo[]) => {
    setError('')
    try {
      const done = await saveContent({ ...saved.current, photoIds: next.map((p) => p.id) }, saved.current)
      if (!done) return false
      setPhotos(next)
      onSaved(done)
      return true
    } catch (e) {
      console.error(e)
      setError('사진 순서를 저장하지 못했습니다. 다시 해 주세요.')
      return false
    }
  }
  const add = async (files: File[]) => {
    added.current = []
    await upload(files.slice(0, MAX - (photos?.length ?? 0)))
    if (added.current.length) await keep([...(photos ?? []), ...added.current])
  }
  const move = (i: number, step: number) => {
    const next = [...photos!]
    ;[next[i], next[i + step]] = [next[i + step], next[i]]
    void keep(next)
  }
  const remove = async (p: Photo) => {
    if (!window.confirm('이 사진을 청첩장에서 지울까요? 되돌릴 수 없습니다.')) return
    if (!(await keep(photos!.filter((x) => x.id !== p.id)))) return
    await getStore().then((s) => s.deletePhoto(INVITATION, p.id)).catch((e) => { console.error(e); setError('사진 파일을 지우지 못했습니다. 화면을 새로 고친 뒤 다시 지워 주세요.') })
  }

  return (
    <fieldset>
      <legend>사진</legend>
      <p className="fine">첫 번째 사진은 맨 위에 크게 나오고 봉투의 우표 그림으로도 쓰입니다. 사진은 올리거나 옮기면 바로 저장되고, {MAX}장까지 넣을 수 있습니다.</p>
      {photos && photos.length > 0 && (
        <ul className="tiles">
          {photos.map((p, i) => <Tile key={p.id} photo={p} index={i} count={photos.length} onMove={(s) => move(i, s)} onRemove={() => void remove(p)} />)}
        </ul>
      )}
      {photos && photos.length < MAX && (
        <label className="button pick" aria-disabled={progress !== null}>사진 더하기
          <input type="file" accept="image/*" multiple disabled={progress !== null}
            onChange={(e) => { void add(Array.from(e.target.files ?? [])); e.target.value = '' }} />
        </label>
      )}
      <UploadStatus progress={progress} failures={failures} onRetry={(files) => void add(files)} />
      {error && <p role="alert" className="error">{error}</p>}
    </fieldset>
  )
}
