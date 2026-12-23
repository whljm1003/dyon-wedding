/**
 * Firestore 보안 규칙 시험. 에뮬레이터가 있을 때만 돈다: npm run test:rules
 * (에뮬레이터는 Java 21이 필요하다. 일반 npm test와 CI에서는 건너뛴다)
 */
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { Bytes, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const EMAIL = 'us@example.com'
const KEY = 'abcdefgh23456789'
const ID = 'aaaaabbbbbcccccddddd'
const reply = (v = {}) => ({ side: 'groom', name: '홍길동', attending: true, count: 2, meal: 'yes', message: '', at: serverTimestamp(), ...v })
const photo = (v = {}) => ({ thumb: Bytes.fromUint8Array(new Uint8Array(1000)), w: 100, h: 80, by: '', at: serverTimestamp(), ...v })
const file = (size = 1000) => ({ full: Bytes.fromUint8Array(new Uint8Array(size)) })

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('보안 규칙', () => {
  let env: RulesTestEnvironment
  let guest: Firestore
  let couple: Firestore
  let stranger: Firestore
  const seed = (f: (db: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async (c) => { await f(c.firestore() as unknown as Firestore) })
  const add = (db: Firestore, id = ID, p: object | null = photo(), f: object | null = file()) => {
    const b = writeBatch(db)
    if (p) b.set(doc(db, `albums/${KEY}/photos/${id}`), p)
    if (f) b.set(doc(db, `albums/${KEY}/files/${id}`), f)
    return b.commit()
  }

  beforeAll(async () => {
    const rules = readFileSync(new URL('../../planner/firestore.rules', import.meta.url), 'utf8').replaceAll('REPLACE_WITH_LOGIN_EMAIL', EMAIL)
    env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { rules } })
    const as = (uid: string, email: string) => env.authenticatedContext(uid, { email }).firestore() as unknown as Firestore
    guest = env.unauthenticatedContext().firestore() as unknown as Firestore
    couple = as('us', EMAIL)
    stranger = as('x', 'other@example.com')
  })
  afterAll(() => env?.cleanup())
  beforeEach(async () => {
    await env.clearFirestore()
    await seed(async (db) => {
      await setDoc(doc(db, 'invitation/main'), { rsvpOpen: true })
      await setDoc(doc(db, 'planner/main'), { data: {} })
      await setDoc(doc(db, `albums/${KEY}`), { open: true })
    })
  })

  it('플래너는 그대로 신랑·신부만 본다', async () => {
    await assertFails(getDoc(doc(guest, 'planner/main')))
    await assertFails(getDoc(doc(stranger, 'planner/main')))
    await assertSucceeds(getDoc(doc(couple, 'planner/main')))
    await assertSucceeds(setDoc(doc(couple, 'planner/main'), { data: {} }))
  })
  it('청첩장은 누구나 읽고 신랑·신부만 고친다', async () => {
    await assertSucceeds(getDoc(doc(guest, 'invitation/main')))
    await assertSucceeds(getDocs(collection(guest, 'invitation/main/photos')))
    for (const db of [guest, stranger]) {
      await assertFails(setDoc(doc(db, 'invitation/main'), { rsvpOpen: true }))
      await assertFails(setDoc(doc(db, `invitation/main/photos/${ID}`), photo()))
      await assertFails(setDoc(doc(db, `invitation/main/files/${ID}`), file()))
    }
    await assertSucceeds(setDoc(doc(couple, 'invitation/main'), { rsvpOpen: true }))
    await assertSucceeds(setDoc(doc(couple, `invitation/main/files/${ID}`), file()))
    await assertFails(setDoc(doc(couple, 'other/doc'), {}))
  })
  it('답장은 보내고 고칠 수 있지만 하객은 읽거나 지울 수 없다', async () => {
    const mine = doc(guest, `replies/${ID}`)
    await assertSucceeds(setDoc(mine, reply()))
    await assertSucceeds(setDoc(mine, reply({ attending: false, count: 0, meal: 'no' })))
    for (const db of [guest, stranger]) {
      await assertFails(getDoc(doc(db, `replies/${ID}`)))
      await assertFails(getDocs(collection(db, 'replies')))
      await assertFails(deleteDoc(doc(db, `replies/${ID}`)))
    }
    await assertSucceeds(getDocs(collection(couple, 'replies')))
    await assertSucceeds(deleteDoc(doc(couple, `replies/${ID}`)))
  })
  it('모양이 다른 답장은 막는다', async () => {
    const bad = [{ side: 'x' }, { name: '' }, { name: '가'.repeat(31) }, { count: 0 }, { count: 11 }, { count: 1.5 }, { attending: false }, { attending: 'yes' },
      { meal: 'x' }, { message: '가'.repeat(301) }, { extra: 1 }, { at: new Date(0) }]
    for (const v of bad) await assertFails(setDoc(doc(guest, `replies/${ID}`), reply(v)))
    await assertFails(setDoc(doc(guest, 'replies/1'), reply()))
  })
  it('참석 받기를 끄면 답장을 보낼 수 없다', async () => {
    await seed((db) => setDoc(doc(db, 'invitation/main'), { rsvpOpen: false }))
    await assertFails(setDoc(doc(guest, `replies/${ID}`), reply()))
  })
  it('사진첩은 열쇠를 아는 사람만 본다', async () => {
    await assertSucceeds(getDoc(doc(guest, `albums/${KEY}`)))
    await assertSucceeds(getDocs(collection(guest, `albums/${KEY}/photos`)))
    await assertFails(getDocs(collection(guest, 'albums')))
    await assertFails(getDocs(collectionGroup(guest, 'photos')))
    await assertFails(getDocs(collection(guest, `albums/${KEY}/files`)))
    await assertFails(setDoc(doc(guest, 'albums/zzzzzzzzzzzzzzzz'), { open: true }))
    await assertFails(updateDoc(doc(guest, `albums/${KEY}`), { open: false }))
    await assertSucceeds(getDocs(collection(couple, 'albums')))
  })
  it('하객은 사진을 더할 수만 있다', async () => {
    await assertSucceeds(add(guest))
    await assertSucceeds(getDoc(doc(guest, `albums/${KEY}/files/${ID}`)))
    await assertFails(add(guest)) // 같은 id로 덮어쓰기
    await assertFails(deleteDoc(doc(guest, `albums/${KEY}/photos/${ID}`)))
    await assertFails(deleteDoc(doc(stranger, `albums/${KEY}/files/${ID}`)))
    await assertSucceeds(deleteDoc(doc(couple, `albums/${KEY}/photos/${ID}`)))
  })
  it('짝이 없거나 너무 크거나 모양이 다른 사진은 막는다', async () => {
    await assertFails(add(guest, ID, photo(), null))
    await assertFails(add(guest, ID, null, file()))
    await assertFails(add(guest, ID, photo(), file(800_001)))
    await assertFails(add(guest, ID, photo({ thumb: Bytes.fromUint8Array(new Uint8Array(100_001)) })))
    await assertFails(add(guest, ID, photo({ thumb: 'x' })))
    await assertFails(add(guest, ID, photo({ by: '가'.repeat(21) })))
    await assertFails(add(guest, ID, photo({ at: new Date(0) })))
    await assertFails(add(guest, 'short'))
    await assertSucceeds(add(guest, ID, photo(), file(800_000)))
  })
  it('사진 받기를 멈추거나 없는 사진첩이면 올릴 수 없다', async () => {
    await seed((db) => setDoc(doc(db, `albums/${KEY}`), { open: false }))
    await assertFails(add(guest))
    await seed((db) => deleteDoc(doc(db, `albums/${KEY}`)))
    await assertFails(add(guest))
  })
})
