import { useMemo, useState } from 'react'
import { encode } from 'uqr'
import type { Content } from '../lib/content'
import { albumUrl, download } from '../lib/links'
import { getStore, randomId, type Album, type Photo, type PhotoPage, type Shelf } from '../lib/store'
import { CopyButton } from '../ui/CopyButton'
import { Loaded } from '../ui/Loaded'
import { PhotoGrid } from '../ui/PhotoGrid'
import { saveContent } from './saveContent'

const PAGE = 60
const ZIP = 100 // 압축 파일 하나에 담는 사진 수. 휴대폰·노트북 메모리를 넘기지 않게 나눈다

interface Matrix { size: number; path: string }
function qrMatrix(text: string): Matrix {
  const { data, size } = encode(text, { ecc: 'M', border: 0 })
  return { size, path: data.flatMap((row, y) => row.flatMap((on, x) => (on ? `M${x} ${y}h1v1h-1z` : []))).join('') }
}

function Qr({ matrix, label }: { matrix: Matrix; label: string }) {
  return (
    <svg className="qr" viewBox={`-3 -3 ${matrix.size + 6} ${matrix.size + 6}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={`M-3 -3h${matrix.size + 6}v${matrix.size + 6}h-${matrix.size + 6}z`} fill="#fff" />
      <path d={matrix.path} fill="#23211f" />
    </svg>
  )
}

async function qrPng({ size, path }: Matrix) {
  const k = Math.floor(1200 / (size + 8))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = k * (size + 8)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(k, 0, 0, k, 4 * k, 4 * k)
  ctx.fillStyle = '#23211f'
  ctx.fill(new Path2D(path))
  return new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('QR 그림을 만들지 못했습니다.'))), 'image/png'))
}

function Manage({ album, first, content, onAlbum, onSaved }: {
  album: Album; first: PhotoPage; content: Content; onAlbum: (a: Album) => void; onSaved: (c: Content) => void
}) {
  const shelf = useMemo<Shelf>(() => ({ kind: 'album', key: album.key }), [album.key])
  const url = albumUrl(album.key)
  const matrix = useMemo(() => qrMatrix(url), [url])
  const [photos, setPhotos] = useState(first.photos)
  const [next, setNext] = useState(first.next)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const linked = content.albumKey === album.key

  /** 한 번에 하나씩 실행하고, 실패하면 무엇이 안 됐는지 알려 준다 */
  const run = async (doing: string, failed: string, job: () => Promise<void>) => {
    if (busy) return
    setBusy(doing)
    setError('')
    try { await job() } catch (e) { console.error(e); setError(failed) }
    setBusy('')
  }
  const more = () => run('사진을 불러오는 중', '사진을 더 불러오지 못했습니다.', async () => {
    const page = await (await getStore()).listPhotos(shelf, PAGE, next)
    setPhotos((xs) => [...xs, ...page.photos])
    setNext(page.next)
  })
  const toggle = () => run('바꾸는 중', '바꾸지 못했습니다. 다시 해 주세요.', async () => {
    const a = { ...album, open: !album.open }
    await (await getStore()).saveAlbum(a)
    onAlbum(a)
  })
  const link = () => run('바꾸는 중', '바꾸지 못했습니다. 다시 해 주세요.', async () => {
    const done = await saveContent({ ...content, albumKey: linked ? '' : album.key }, content)
    if (done) onSaved(done)
  })
  const remove = (p: Photo, close: () => void) => {
    if (!window.confirm('이 사진을 지울까요? 되돌릴 수 없습니다.')) return
    void run('지우는 중', '사진을 지우지 못했습니다.', async () => {
      await (await getStore()).deletePhoto(shelf, p.id)
      close()
      setPhotos((xs) => xs.filter((x) => x.id !== p.id))
    })
  }
  const saveAll = () => run('사진을 모으는 중', '사진을 모두 내려받지 못했습니다. 다시 해 주세요.', async () => {
    const [store, { zipSync }] = await Promise.all([getStore(), import('fflate')])
    const all: Photo[] = []
    let cursor: unknown
    do {
      const page = await store.listPhotos(shelf, PAGE, cursor ?? undefined)
      all.push(...page.photos)
      cursor = page.next
    } while (cursor !== null)
    all.reverse() // 먼저 올린 사진이 앞 번호가 되게
    for (let from = 0; from < all.length; from += ZIP) {
      const files: Record<string, Uint8Array> = {}
      for (const [i, p] of all.slice(from, from + ZIP).entries()) {
        const n = from + i + 1
        setBusy(`${all.length}장 중 ${n}번째 사진을 받는 중`)
        const by = p.by.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim()
        files[`${String(n).padStart(4, '0')}${by && ` ${by}`}.jpg`] = new Uint8Array(await (await store.getFull(shelf, p.id)).arrayBuffer())
      }
      // JPG는 더 줄지 않으므로 압축하지 않고 묶기만 한다
      const zip = zipSync(files, { level: 0 })
      download(new Blob([zip as BlobPart], { type: 'application/zip' }), `결혼식 사진 ${from / ZIP + 1}.zip`)
    }
  })

  const card = (
    <div className="card">
      <p className="card-title">오늘 찍은 사진을<br />나눠 주세요</p>
      <Qr matrix={matrix} label="사진 모으기 QR" />
      <p>휴대폰 카메라로 QR을 비추면<br />사진을 올리고 볼 수 있습니다</p>
      <p className="card-names">{content.groom.name}, {content.bride.name}</p>
    </div>
  )
  return (
    <>
      <div className="qr-row">
        {card}
        <div className="qr-actions">
          <h2>테이블에 놓을 QR</h2>
          <p>인쇄하면 A4 한 장에 카드 네 장이 나옵니다. 잘라서 테이블이나 포토존에 놓으세요.</p>
          <div className="row">
            <button type="button" className="button button-solid" onClick={() => window.print()}>카드 인쇄하기</button>
            <button type="button" className="button" onClick={() => void run('그림을 만드는 중', 'QR 그림을 만들지 못했습니다.', async () => download(await qrPng(matrix), '사진 모으기 QR.png'))}>QR 그림 받기</button>
            <CopyButton text={url} label="주소 복사" />
          </div>
          <p>{album.open ? '지금 QR을 찍은 사람은 누구나 사진을 올릴 수 있습니다.' : '사진 받기를 멈췄습니다. 모인 사진은 계속 볼 수 있습니다.'}</p>
          <div className="row">
            <button type="button" className="button" disabled={!!busy} onClick={() => void toggle()}>{album.open ? '사진 받기 멈추기' : '사진 다시 받기'}</button>
            <button type="button" className="button" disabled={!!busy} onClick={() => void link()}>{linked ? '청첩장에서 링크 빼기' : '청첩장에도 링크 넣기'}</button>
          </div>
        </div>
      </div>
      <p role="status">{busy}</p>
      {error && <p role="alert" className="error">{error}</p>}
      <h2>모인 사진</h2>
      {photos.length ? (
        <>
          <button type="button" className="button" disabled={!!busy} onClick={() => void saveAll()}>사진 모두 내려받기</button>
          <PhotoGrid photos={photos} shelf={shelf} canSave action={(p, close) => <button type="button" className="button" onClick={() => remove(p, close)}>지우기</button>} />
        </>
      ) : <p>아직 올라온 사진이 없습니다.</p>}
      {next !== null && <button type="button" className="button" disabled={!!busy} onClick={() => void more()}>사진 더 보기</button>}
      <div className="print-sheet" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i}>{card}</div>)}</div>
    </>
  )
}

function Start({ onAlbum }: { onAlbum: (a: Album) => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const create = async () => {
    setState('busy')
    try {
      const album = { key: randomId(16), open: true }
      await (await getStore()).saveAlbum(album)
      onAlbum(album)
    } catch (e) {
      console.error(e)
      setState('failed')
    }
  }
  return (
    <>
      <h2>결혼식 날 찍은 사진을 QR로 모으세요</h2>
      <p>하객이 QR을 찍으면 앱을 깔거나 가입하지 않고 바로 사진을 올립니다. 주소를 짐작할 수 없게 만들어서 QR을 받은 사람만 들어올 수 있습니다.</p>
      {state === 'failed' && <p role="alert" className="error">QR을 만들지 못했습니다. 다시 해 주세요.</p>}
      <button type="button" className="button button-solid" disabled={state === 'busy'} onClick={() => void create()}>QR 만들기</button>
    </>
  )
}

export function AlbumTab({ content, onSaved }: { content: Content; onSaved: (c: Content) => void }) {
  const [changed, setChanged] = useState<Album | null>(null)
  const load = async () => {
    const store = await getStore()
    const album = await store.findAlbum()
    return { album, first: album ? await store.listPhotos({ kind: 'album', key: album.key }, PAGE) : { photos: [], next: null } }
  }
  return (
    <Loaded load={load} failed="사진첩을 불러오지 못했습니다.">
      {({ album, first }) => {
        const now = changed ?? album
        return now ? <Manage album={now} first={first} content={content} onAlbum={setChanged} onSaved={onSaved} /> : <Start onAlbum={setChanged} />
      }}
    </Loaded>
  )
}
