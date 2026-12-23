import { missingFields, type Content } from './content'
import { SAMPLE } from './sample'
import type { Photo, Store } from './store'

// 예시 사진은 Codex로 만든 가상의 인물이다
const fulls = import.meta.glob<string>('./sample/*.jpg', { eager: true, query: '?url', import: 'default' })
const thumbs = import.meta.glob<string>('./sample/thumb/*.jpg', { eager: true, query: '?url', import: 'default' })
const NAMES = Object.keys(thumbs).map((p) => p.replace(/.*\/|\.jpg$/g, ''))
const blob = async (url: string) => (await fetch(url)).blob()

/** 디자인 시안용 저장소. 관리 화면에 저장한 내용을 읽기만 하고, 올린 사진이 없으면 예시 사진을 채운다. */
export function trialStore(real: Store): Store {
  let filled = false
  const none = async () => {}
  return {
    ...real,
    async getContent(): Promise<Content> {
      const saved = await real.getContent().catch((e) => { console.error(e); return null })
      const c = saved && !missingFields(saved).length ? saved : SAMPLE
      filled = !c.photoIds.length
      return { ...c, rsvpOpen: true, photoIds: filled ? NAMES : c.photoIds }
    },
    async listPhotos(shelf, size, after) {
      if (shelf.kind !== 'invitation' || !filled) return real.listPhotos(shelf, size, after)
      const photos = await Promise.all(NAMES.map(async (id): Promise<Photo> => {
        const thumb = await blob(thumbs[`./sample/thumb/${id}.jpg`])
        const { width: w, height: h } = await createImageBitmap(thumb)
        return { id, w, h, by: '', at: 0, thumb }
      }))
      return { photos, next: null }
    },
    getFull: (shelf, id) => (shelf.kind === 'invitation' && filled ? blob(fulls[`./sample/${id}.jpg`]) : real.getFull(shelf, id)),
    saveReply: none, saveContent: none, deleteReply: none, saveAlbum: none, deletePhoto: none,
  }
}
