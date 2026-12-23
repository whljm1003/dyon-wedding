import { normalize, type Content, type SavedReply } from './content'
import { prepare } from './image'
import { SAMPLE } from './sample'
import { jpeg, randomId, type Album, type Photo, type Shelf, type Store } from './store'

/** 체험용 저장소: Firebase 없이 이 브라우저(IndexedDB)에만 저장한다. 개발 서버에서만 쓰인다. */
type Row = { id: string; w: number; h: number; by: string; at: number; full: Uint8Array; thumb: Uint8Array }

const opened = new Promise<IDBDatabase>((ok, fail) => {
  const r = indexedDB.open('invitation-demo', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('kv')
  r.onsuccess = () => ok(r.result)
  r.onerror = () => fail(r.error)
})
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const req = f((await opened).transaction('kv', mode).objectStore('kv'))
  return new Promise((ok, fail) => {
    req.onsuccess = () => ok(req.result as T)
    req.onerror = () => fail(req.error)
  })
}
const get = <T>(k: string) => run<T | undefined>('readonly', (s) => s.get(k))
const set = (k: string, v: unknown) => run<void>('readwrite', (s) => s.put(v, k))
const del = (k: string) => run<void>('readwrite', (s) => s.delete(k))
const all = <T>(prefix: string) => run<T[]>('readonly', (s) => s.getAll(IDBKeyRange.bound(prefix, prefix + '\uffff')))

const at = (s: Shelf) => (s.kind === 'invitation' ? 'photo/main/' : `photo/album-${s.key}/`)
const photo = ({ thumb, id, w, h, by, at }: Row): Photo => ({ id, w, h, by, at, thumb: jpeg(thumb) })

// 예시 사진과 영상은 Codex로 만든 가상의 인물이다. 이 파일은 개발 서버에서만 쓰여 배포본에는 들어가지 않는다.
const pictures = import.meta.glob<string>('./sample/*.jpg', { eager: true, query: '?url', import: 'default' })
const films = import.meta.glob<string>('./sample/*.mp4', { eager: true, query: '?url', import: 'default' })

// 실제 이름처럼 공개 저장소에 올리면 안 되는 내용은 깃이 무시하는 my-wedding.local.json에 적는다. 없으면 가짜 내용만 보인다.
const mine = Object.values(import.meta.glob<Record<string, unknown>>('./my-wedding.local.json', { eager: true, import: 'default' }))[0]

/** 로컬 파일에서 바뀐 항목만 한 번 덮어쓴다. 관리 화면에서 고친 다른 항목은 그대로 둔다. */
async function applyMine() {
  const now = JSON.stringify(mine ?? null)
  const before = await get<string>('mine')
  if (!mine || before === now) return
  const old: Record<string, unknown> = JSON.parse(before ?? '{}')
  const base = (await get<Content>('content')) ?? SAMPLE
  const next: Record<string, unknown> = { ...base }
  for (const [k, v] of Object.entries(mine)) {
    if (JSON.stringify(old[k]) === JSON.stringify(v)) continue
    next[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(next[k] as object), ...v } : v
  }
  await set('content', next)
  await set('mine', now)
}

/** 처음 한 번 예시 사진을 넣는다. 그 뒤에 지우거나 바꾼 것은 그대로 둔다. */
const sampled = (async () => {
  if (await get('sampled') || !Object.keys(pictures).length) return
  const ids: string[] = []
  for (const [path, url] of Object.entries(pictures)) {
    const id = path.replace(/.*\/|\.jpg$/g, '')
    await set(at({ kind: 'invitation' }) + id, { ...(await prepare(await (await fetch(url)).blob())), id, by: '', at: Date.now() })
    ids.push(id)
  }
  const film = Object.values(films)[0]
  const saved = await get<Content>('content')
  const base: Content = { ...SAMPLE, video: { ...SAMPLE.video, url: film ? new URL(film, location.origin).href : '' }, ...saved }
  await set('content', { ...base, photoIds: [...base.photoIds, ...ids] })
  await set('sampled', true)
})()
const seeded = sampled.then(applyMine)

export const demoStore: Store = {
  getContent: async () => { await seeded; return normalize(await get<Content>('content')) },
  saveContent: (c) => set('content', c),
  saveReply: (id, r) => set(`reply/${id}`, { ...r, id, at: Date.now() }),
  listReplies: async () => (await all<SavedReply>('reply/')).sort((a, b) => b.at - a.at),
  deleteReply: (id) => del(`reply/${id}`),
  getAlbum: async (key) => (await get<Album>(`album/${key}`)) ?? null,
  findAlbum: async () => (await all<Album>('album/'))[0] ?? null,
  saveAlbum: (a) => set(`album/${a.key}`, a),
  async listPhotos(shelf, size, after) {
    const from = (after as number | undefined) ?? 0
    const rows = (await all<Row>(at(shelf))).sort((a, b) => b.at - a.at)
    return { photos: rows.slice(from, from + size).map(photo), next: from + size < rows.length ? from + size : null }
  },
  async getFull(shelf, id) {
    const row = await get<Row>(at(shelf) + id)
    if (!row) throw new Error('지워진 사진이에요.')
    return jpeg(row.full)
  },
  async addPhoto(shelf, p, by) {
    const row: Row = { ...p, id: randomId(), by, at: Date.now() }
    await set(at(shelf) + row.id, row)
    return photo(row)
  },
  deletePhoto: (shelf, id) => del(at(shelf) + id),
}
