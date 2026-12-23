import { StrictMode, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Content } from '../lib/content'
import { inviteUrl } from '../lib/links'
import { getStore, type Album, type PhotoPage, type Shelf } from '../lib/store'
import { Loaded } from '../ui/Loaded'
import { PhotoGrid } from '../ui/PhotoGrid'
import { UploadStatus } from '../ui/UploadStatus'
import { useUpload } from '../ui/useUpload'
import '../ui/base.css'
import './album.css'

const PAGE = 30
const NAME = 'invitation.uploader'
const key = new URLSearchParams(location.search).get('k') ?? ''

interface Start { album: Album | null; content: Content | null; first: PhotoPage }

async function start(): Promise<Start> {
  const none = { album: null, content: null, first: { photos: [], next: null } }
  // 주소에 '/'가 섞이면 다른 문서를 가리킬 수 있으므로 우리가 만든 모양의 열쇠만 받는다
  if (!/^[a-z0-9]{8,40}$/.test(key)) return none
  const store = await getStore()
  const album = await store.getAlbum(key)
  if (!album) return none
  const [content, first] = await Promise.all([
    store.getContent().catch(() => null),
    store.listPhotos({ kind: 'album', key }, PAGE),
  ])
  return { album, content, first }
}

function AlbumPage({ album, content, first }: { album: Album; content: Content | null; first: PhotoPage }) {
  const shelf = useMemo<Shelf>(() => ({ kind: 'album', key: album.key }), [album.key])
  const [photos, setPhotos] = useState(first.photos)
  const [next, setNext] = useState(first.next)
  const [more, setMore] = useState<'idle' | 'loading' | 'failed'>('idle')
  const [name, setName] = useState(() => { try { return localStorage.getItem(NAME) ?? '' } catch { return '' } })
  const [thanks, setThanks] = useState(0)
  const { upload, progress, failures } = useUpload(shelf, (p) => setPhotos((xs) => [p, ...xs]))

  const send = async (files: File[]) => {
    setThanks(0)
    try { localStorage.setItem(NAME, name.trim()) } catch { /* 이름을 기억하지 못해도 올릴 수 있다 */ }
    setThanks(await upload(files, name.trim()))
  }
  const loadMore = async () => {
    setMore('loading')
    try {
      const page = await (await getStore()).listPhotos(shelf, PAGE, next)
      setPhotos((xs) => [...xs, ...page.photos.filter((p) => !xs.some((x) => x.id === p.id))])
      setNext(page.next)
      setMore('idle')
    } catch (e) {
      console.error(e)
      setMore('failed')
    }
  }

  return (
    <main className="album">
      <h1>{content?.groom.name && content.bride.name ? <>{content.groom.name}, {content.bride.name}<br />결혼식 사진</> : '결혼식 사진'}</h1>
      {album.open ? (
        <form className="drop" onSubmit={(e) => e.preventDefault()}>
          <p>오늘 찍은 사진을 나눠 주세요. 여러 장을 한 번에 고를 수 있습니다.</p>
          <label className="field">올리는 분 (선택)
            <input value={name} maxLength={20} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="button button-solid pick" aria-disabled={progress !== null}>
            사진 고르기
            <input type="file" accept="image/*" multiple disabled={progress !== null}
              onChange={(e) => { void send(Array.from(e.target.files ?? [])); e.target.value = '' }} />
          </label>
          <UploadStatus progress={progress} failures={failures} onRetry={(files) => void send(files)} />
          {thanks > 0 && !progress && <p role="status"><strong>사진 {thanks}장을 올렸습니다. 고맙습니다.</strong></p>}
          <p className="fine">올린 사진은 이 QR을 받은 분들이 함께 봅니다. 지우고 싶은 사진은 신랑이나 신부에게 말씀해 주세요.</p>
        </form>
      ) : <p>사진 받기는 끝났습니다. 모인 사진은 계속 볼 수 있습니다.</p>}
      {photos.length > 0
        ? <PhotoGrid photos={photos} shelf={shelf} canSave />
        : album.open && <p>아직 올라온 사진이 없습니다. 첫 번째 사진을 올려 주세요.</p>}
      {next !== null && (
        <button type="button" className="button" disabled={more === 'loading'} onClick={() => void loadMore()}>
          {more === 'loading' ? '불러오는 중' : more === 'failed' ? '불러오지 못했습니다. 다시 불러오기' : '사진 더 보기'}
        </button>
      )}
      <a href={inviteUrl()}>청첩장 보기</a>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Loaded load={start} failed="사진을 불러오지 못했습니다.">
      {({ album, content, first }) => (album
        ? <AlbumPage album={album} content={content} first={first} />
        : <p className="notice">사진첩을 찾을 수 없습니다. 예식장에 놓인 QR을 다시 찍어 주세요.</p>)}
    </Loaded>
  </StrictMode>,
)
