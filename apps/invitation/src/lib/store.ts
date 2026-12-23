import type { Prepared } from './image'
import type { Content, Reply, SavedReply } from './content'

/** 사진이 놓이는 곳: 청첩장 사진이거나, QR로 모으는 사진(열쇠) */
export type Shelf = { kind: 'invitation' } | { kind: 'album'; key: string }
export const INVITATION: Shelf = { kind: 'invitation' }

export interface Photo { id: string; w: number; h: number; by: string; at: number; thumb: Blob }
export interface PhotoPage {
  photos: Photo[]
  /** 다음 쪽을 부를 때 넘기는 표시. 더 없으면 null */
  next: unknown
}
export interface Album { key: string; open: boolean }

export interface Store {
  getContent(): Promise<Content | null>
  saveContent(c: Content): Promise<void>
  /** 같은 id로 다시 보내면 앞서 보낸 답장을 고친다 */
  saveReply(id: string, r: Reply): Promise<void>
  listReplies(): Promise<SavedReply[]>
  deleteReply(id: string): Promise<void>
  getAlbum(key: string): Promise<Album | null>
  findAlbum(): Promise<Album | null>
  saveAlbum(a: Album): Promise<void>
  listPhotos(shelf: Shelf, size: number, after?: unknown): Promise<PhotoPage>
  getFull(shelf: Shelf, id: string): Promise<Blob>
  addPhoto(shelf: Shelf, p: Prepared, by: string): Promise<Photo>
  deletePhoto(shelf: Shelf, id: string): Promise<void>
}

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
/** 추측할 수 없는 id. 헷갈리는 글자(0·o·1·l·i)는 뺐다 */
export function randomId(length = 20) {
  const out: string[] = []
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length))) {
      // 256이 글자 수로 나누어떨어지지 않아 남는 값은 버린다 (치우침 방지)
      if (b < 256 - (256 % ALPHABET.length) && out.length < length) out.push(ALPHABET[b % ALPHABET.length])
    }
  }
  return out.join('')
}

export const jpeg = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: 'image/jpeg' })

/** Firebase 설정이 없는 개발 서버에서는 이 브라우저에만 저장하는 체험용 저장소를 쓴다 */
export const isDemo = import.meta.env.DEV && !import.meta.env.VITE_FIREBASE_API_KEY

/** 디자인 시안(designs/)을 보는 중. 여기서 누른 것은 실제로 저장하지 않는다 */
export const isTrial = Boolean(globalThis.location?.pathname.includes('/designs/'))

let loading: Promise<Store> | undefined
export function getStore(): Promise<Store> {
  return (loading ??= (async () => {
    const real = import.meta.env.DEV && isDemo ? (await import('./store.demo')).demoStore : (await import('./store.firebase')).firebaseStore
    return isTrial ? (await import('./store.trial')).trialStore(real) : real
  })())
}
