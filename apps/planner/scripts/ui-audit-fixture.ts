/**
 * UI 점검용 데이터 바꿔치기 — Firebase 에뮬레이터 전용 (운영 접속 차단).
 * 현재 문서를 파일로 저장 → 긴 글자·큰 금액(long) 또는 빈 상태(empty) 데이터로 바꿈 → 점검 후 원래 문서로 되돌림.
 *
 *   npx vite-node scripts/ui-audit-fixture.ts -- save <파일> | long | empty | restore <파일>
 *   (환경변수 AUDIT_EMAIL, AUDIT_PASSWORD, AUDIT_PROJECT — 기본값은 에뮬레이터 미리보기 계정)
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc, Timestamp } from 'firebase/firestore'
import { createDefaults } from '../src/lib/defaults'
import { migrate, toPlain } from '../src/lib/migrate'
import type { PlannerData } from '../src/lib/types'

const PROJECT = process.env.AUDIT_PROJECT ?? 'demo-wedding'
if (!PROJECT.startsWith('demo-')) throw new Error('에뮬레이터 전용(demo-* 프로젝트)에서만 실행합니다')
const app = initializeApp({ apiKey: 'demo', projectId: PROJECT, appId: 'demo', authDomain: `${PROJECT}.firebaseapp.com` })
const auth = getAuth(app); connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const db = getFirestore(app); connectFirestoreEmulator(db, '127.0.0.1', 8080)
await signInWithEmailAndPassword(auth, process.env.AUDIT_EMAIL ?? 'preview@example.com', process.env.AUDIT_PASSWORD ?? 'wedding1234')
const ref = doc(db, 'planner', 'main')

const args = process.argv.slice(2).filter((a) => a !== '--')
const [cmd, file] = args
const LONG = '아주아주 긴 이름을 넣어 화면이 깨지는지 확인하는 항목입니다 ' // 32자 안팎
const BIG = 9_999_999_999
const long = (n: number) => (LONG.repeat(10)).slice(0, n)

async function current(): Promise<PlannerData> { return migrate((await getDoc(ref)).data()?.data) }

if (cmd === 'save') {
  const snap = await getDoc(ref)
  const raw = snap.data()
  writeFileSync(file, JSON.stringify({ data: raw?.data, updatedAt: raw?.updatedAt ? { s: raw.updatedAt.seconds, ns: raw.updatedAt.nanoseconds } : null }))
  console.log('saved', file)
} else if (cmd === 'restore') {
  const saved = JSON.parse(readFileSync(file, 'utf8'))
  await setDoc(ref, { data: saved.data, updatedAt: saved.updatedAt ? new Timestamp(saved.updatedAt.s, saved.updatedAt.ns) : null })
  console.log('restored', file)
} else if (cmd === 'long') {
  const d = await current()
  d.budget.targetTotal = BIG
  const it = d.budget.items.find((i) => i.id === 'i-trip')!
  d.budget.items.push({ ...structuredClone(it), id: 'i-audit-long', name: long(40), contract: BIG, notes: long(200), payments: [{ id: 'pay-audit', kind: '잔금', amount: BIG, dueDate: '2027-09-03', paidDate: '', paid: false, method: '카드', plan: '할부', months: 36, firstMonth: '2027-09', notes: long(200) }] })
  d.tasks.push({ id: 't-audit-long', month: '2027-09', category: '웨딩', name: long(80), priority: '최우선', status: '진행 중', due: '2027-09-03', notes: long(200) })
  d.vendors.push({ id: 'd-audit-long', category: '기타', name: long(40), contact: 'https://example.com/' + 'a'.repeat(150), quote: BIG, deposit: BIG, balance: BIG, due: '2027-09-03', status: '가계약/계약 확인', notes: long(200) })
  d.tasks.push({ id: 'trip-audit-long', category: '신혼여행', name: long(80), notes: long(200), month: '', due: '', priority: '보통', status: '미확인' })
  d.trip.candidates.push({ id: 'tc-audit-long', name: long(40), notes: long(200), cost: BIG, pros: long(80) })
  d.trip.chosenId = 'tc-audit-long'
  d.finance.startCash = BIG
  await setDoc(ref, { data: toPlain(d), updatedAt: Timestamp.now() })
  console.log('long fixture written')
} else if (cmd === 'trip') {
  // 여행지 후보·확정·기간 화면 확인용 예시 (점검 뒤 restore로 원래대로)
  const d = await current()
  d.trip = {
    candidates: [
      { id: 'tc-1', name: '발리', notes: '리조트 위주', cost: 6_000_000, pros: '직항 · 9월 건기' },
      { id: 'tc-2', name: '하와이', notes: '', cost: 8_000_000, pros: '렌터카 여행 · 비용 높음' },
      { id: 'tc-3', name: '스위스', notes: '기차 패스', cost: 9_500_000, pros: '이동 많음' },
    ],
    chosenId: 'tc-1', departDate: '2027-09-13', returnDate: '2027-09-20',
  }
  await setDoc(ref, { data: toPlain(d), updatedAt: Timestamp.now() })
  console.log('trip fixture written')
} else if (cmd === 'empty') {
  const d = createDefaults()
  d.vendors = []; d.venue = []; d.home = []
  await setDoc(ref, { data: toPlain(d), updatedAt: Timestamp.now() })
  console.log('empty fixture written')
} else {
  console.log('usage: save <file> | long | trip | empty | restore <file>')
}
process.exit(0)
