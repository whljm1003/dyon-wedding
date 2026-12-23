import {
  Bytes, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, limit, orderBy, query,
  serverTimestamp, setDoc, startAfter, Timestamp, writeBatch, type QueryDocumentSnapshot,
} from 'firebase/firestore/lite'
import { normalize, type SavedReply } from './content'
import { firebaseApp, useEmulator } from './firebase'
import { jpeg, randomId, type Shelf, type Store } from './store'

// 하객 화면이 빨리 뜨도록 실시간 기능이 없는 가벼운 Firestore를 쓴다
const db = getFirestore(firebaseApp())
if (useEmulator) connectFirestoreEmulator(db, '127.0.0.1', 8080)

const content = doc(db, 'invitation', 'main')
const root = (s: Shelf) => (s.kind === 'invitation' ? 'invitation/main' : `albums/${s.key}`)
const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : 0)

export const firebaseStore: Store = {
  async getContent() {
    const snap = await getDoc(content)
    return snap.exists() ? normalize(snap.data()) : null
  },
  saveContent: (c) => setDoc(content, { ...c, updatedAt: serverTimestamp() }),

  saveReply: (id, r) => setDoc(doc(db, 'replies', id), { ...r, at: serverTimestamp() }),
  async listReplies() {
    const snap = await getDocs(query(collection(db, 'replies'), orderBy('at', 'desc')))
    return snap.docs.map((d) => ({ ...(d.data() as Omit<SavedReply, 'id' | 'at'>), id: d.id, at: millis(d.data().at) }))
  },
  deleteReply: (id) => deleteDoc(doc(db, 'replies', id)),

  async getAlbum(key) {
    const snap = await getDoc(doc(db, 'albums', key))
    return snap.exists() ? { key, open: snap.data().open === true } : null
  },
  async findAlbum() {
    const [first] = (await getDocs(query(collection(db, 'albums'), limit(1)))).docs
    return first ? { key: first.id, open: first.data().open === true } : null
  },
  saveAlbum: (a) => setDoc(doc(db, 'albums', a.key), { open: a.open }),

  async listPhotos(shelf, size, after) {
    const col = collection(db, `${root(shelf)}/photos`)
    const snap = await getDocs(after
      ? query(col, orderBy('at', 'desc'), startAfter(after as QueryDocumentSnapshot), limit(size))
      : query(col, orderBy('at', 'desc'), limit(size)))
    return {
      photos: snap.docs.map((d) => {
        const v = d.data()
        return { id: d.id, w: v.w, h: v.h, by: v.by, at: millis(v.at), thumb: jpeg((v.thumb as Bytes).toUint8Array()) }
      }),
      next: snap.size === size ? snap.docs[size - 1] : null,
    }
  },
  async getFull(shelf, id) {
    const snap = await getDoc(doc(db, `${root(shelf)}/files/${id}`))
    if (!snap.exists()) throw new Error('지워진 사진이에요.')
    return jpeg((snap.data().full as Bytes).toUint8Array())
  },
  async addPhoto(shelf, p, by) {
    const id = randomId()
    const batch = writeBatch(db)
    batch.set(doc(db, `${root(shelf)}/photos/${id}`), { thumb: Bytes.fromUint8Array(p.thumb), w: p.w, h: p.h, by, at: serverTimestamp() })
    batch.set(doc(db, `${root(shelf)}/files/${id}`), { full: Bytes.fromUint8Array(p.full) })
    await batch.commit()
    return { id, w: p.w, h: p.h, by, at: Date.now(), thumb: jpeg(p.thumb) }
  },
  async deletePhoto(shelf, id) {
    const batch = writeBatch(db)
    batch.delete(doc(db, `${root(shelf)}/photos/${id}`))
    batch.delete(doc(db, `${root(shelf)}/files/${id}`))
    await batch.commit()
  },
}
