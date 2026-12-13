/**
 * 새 필드(budget·finance·homeFund) 생성과 하위 호환 보정.
 * 원칙: 기존 필드(wedding·venue·home·vendors·target)는 읽기만 하고 절대 바꾸지 않는다.
 */
import { LEGACY_HOME_MAP, LEGACY_WEDDING_MAP, LEGACY_WEDDING_SEPARATE, structureCategories, structureItems } from './budgetStructure'
import { MISC_CATEGORY_ID } from './finance/budget'
import { isBlank } from './money'
import type { TripCandidate, TripPlan, BudgetCategory, BudgetData, BudgetItem, FinanceData, HomeFund, HomeItem, Loan, MigrationRecord, MoneyEvent, Payment, WeddingItem } from './types'

const hasNum = (v: unknown) => !isBlank(v) && Number.isFinite(Number(v))

export function blankPayment(p: Partial<Payment> & { id: string }): Payment {
  return { kind: '기타', amount: '', dueDate: '', paidDate: '', paid: false, method: '', plan: '일시불', months: '', firstMonth: '', notes: '', ...p }
}

/** 기존 wedding 항목의 계약금·잔금 → 결제 일정 (완료 여부는 모르므로 확인 필요 표시) */
function legacyPayments(w: WeddingItem): Payment[] {
  const out: Payment[] = []
  if (hasNum(w.deposit) && Number(w.deposit) > 0)
    out.push(blankPayment({ id: `pay-${w.id}-deposit`, kind: '계약금', amount: Number(w.deposit), needsCheck: true, notes: '기존 예산표의 계약금' }))
  if (hasNum(w.balance) && Number(w.balance) > 0)
    out.push(blankPayment({ id: `pay-${w.id}-balance`, kind: '잔금', amount: Number(w.balance), dueDate: w.due || '', needsCheck: true, notes: '기존 예산표의 잔금' }))
  return out
}

const appendNote = (a: string, b: string) => (!b || a.includes(b) ? a : a ? `${a} · ${b}` : b)

/**
 * 새 예산 구조를 만든다. 구조(대분류·항목명)는 코드에서, 견적·계약금·잔금·메모는 기존 데이터에서 복사.
 * 기존 예산(budget) 숫자는 오너의 새 예산표로 대체되므로 매핑된 항목에는 복사하지 않는다.
 * id가 고정이라 같은 입력이면 항상 같은 결과(두 기기에서 동시에 실행돼도 안전).
 */
export function buildBudget(wedding: WeddingItem[] = [], home: HomeItem[] = []): BudgetData {
  const categories = structureCategories()
  const items = structureItems()
  const byId = new Map(items.map((i) => [i.id, i]))
  const migratedFrom: MigrationRecord[] = []
  let order = items.length

  for (const w of wedding) {
    const carried: string[] = []
    const targetId = LEGACY_WEDDING_MAP[w.name]
    const payments = legacyPayments(w)
    if (targetId && byId.has(targetId)) {
      const it = byId.get(targetId)!
      if (hasNum(w.quote)) { it.estimate = Number(w.quote); carried.push('견적') }
      if (payments.length) { it.payments.push(...payments); carried.push(...payments.map((p) => p.kind)) }
      if (w.notes) { it.notes = appendNote(it.notes, w.notes); carried.push('메모') }
      if (carried.some((c) => c !== '메모')) { it.legacyId = w.id; it.needsCheck = true; if (w.status) it.status = w.status }
      migratedFrom.push({ source: 'wedding', legacyId: w.id, legacyName: w.name, itemId: it.id, carried })
      continue
    }
    const sepCat = LEGACY_WEDDING_SEPARATE[w.name]
    const hasData = hasNum(w.quote) || payments.length > 0
    if (sepCat && !hasData) {
      migratedFrom.push({ source: 'wedding', legacyId: w.id, legacyName: w.name, itemId: null, carried: [] })
      continue
    }
    // 매핑되지 않은(사용자가 추가·이름 변경한) 항목: 데이터째 옮기고 확인 필요
    const id = `i-legacy-${w.id}`
    const it: BudgetItem = {
      id, categoryId: sepCat ?? MISC_CATEGORY_ID, name: sepCat ? `기존: ${w.name}` : w.name, order: order++,
      target: sepCat ? '' : (hasNum(w.budget) ? Number(w.budget) : ''), estimate: hasNum(w.quote) ? Number(w.quote) : '', contract: '',
      confirmed: false, undecided: false, coveredByVenue: false, vendorId: '', payments, status: w.status || '미확인', notes: w.notes || '',
      legacyId: w.id, needsCheck: true,
    }
    items.push(it)
    byId.set(id, it)
    migratedFrom.push({ source: 'wedding', legacyId: w.id, legacyName: w.name, itemId: id, carried: ['항목 전체'] })
  }

  for (const h of home) {
    const targetId = LEGACY_HOME_MAP[h.name]
    if (!targetId || !byId.has(targetId)) continue
    const it = byId.get(targetId)!
    const carried: string[] = []
    const v = hasNum(h.actual) ? Number(h.actual) : hasNum(h.budget) ? Number(h.budget) : ''
    if (v !== '' && isBlank(it.estimate)) {
      it.estimate = v
      carried.push(hasNum(h.actual) ? '실제 금액→예상' : '예산→예상')
      it.needsCheck = true
      it.notes = appendNote(it.notes, `전세·이사 표에서 옮김(${h.name})`)
    }
    migratedFrom.push({ source: 'home', legacyId: h.id, legacyName: h.name, itemId: it.id, carried })
  }

  return { version: 1, targetTotal: '', benchmarks: [], categories, items, migratedFrom, migratedAt: '' }
}

export const defaultFinance = (): FinanceData => ({
  weddingDate: '2027-09-11',
  startCash: '',
  startMonth: '2026-12',
  savingStart: '2027-01',
  savingMonths: 8,
  people: [
    { id: 'groom', label: '신랑', monthlyTarget: '' },
    { id: 'bride', label: '신부', monthlyTarget: '' },
  ],
  savings: [],
  gift: { guests: '', perGuest: '', ratioPct: '', expectedDate: '2027-09-11', received: [] },
  credit: { limit: '', loans: [] },
  repayment: { startMonth: '2027-10', goalMonth: '2027-12', monthlyByPerson: '' },
})

export function movedHomeRows(home: HomeItem[] = []): Record<string, string> {
  const out: Record<string, string> = {}
  for (const h of home) if (LEGACY_HOME_MAP[h.name]) out[h.id] = LEGACY_HOME_MAP[h.name]
  return out
}

export const defaultHomeFund = (home: HomeItem[] = []): HomeFund => ({
  deposit: '', ownShare: '', loanExpected: '', loanExecuted: '', contractStatus: '', loanStatus: '', moveIn: '', notes: '',
  movedRows: movedHomeRows(home),
})

// ── 하위 호환: 새 필드 안에서 빠진 값 채우기 (있는 값은 유지, 모르는 필드도 유지) ──
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

function normPayment(p: Partial<Payment>, i: number): Payment {
  return blankPayment({ ...p, id: p.id || `pay-${i}` })
}

function normItem(x: Partial<BudgetItem>, i: number): BudgetItem {
  return {
    categoryId: MISC_CATEGORY_ID, name: '', order: i, target: '', estimate: '', contract: '',
    confirmed: false, undecided: false, coveredByVenue: false, vendorId: '', status: '미확인', notes: '',
    ...x,
    id: x.id || `i-${i}`,
    payments: arr<Partial<Payment>>(x.payments).map(normPayment),
  }
}

function normCategory(c: Partial<BudgetCategory>, i: number): BudgetCategory {
  return { name: '', order: i, saving: '', base: '', adjusted: '', policy: '', detailLater: false, notes: '', ...c, id: c.id || `c-${i}` }
}

export function normalizeBudget(b: Partial<BudgetData>): BudgetData {
  const categories = arr<Partial<BudgetCategory>>(b.categories).map(normCategory)
  if (!categories.some((c) => c.id === MISC_CATEGORY_ID)) categories.push(structureCategories().find((c) => c.id === MISC_CATEGORY_ID)!)
  return {
    ...b,
    version: 1,
    targetTotal: b.targetTotal ?? '',
    benchmarks: arr(b.benchmarks),
    categories,
    items: arr<Partial<BudgetItem>>(b.items).map(normItem),
    migratedFrom: arr(b.migratedFrom),
    migratedAt: b.migratedAt ?? '',
  }
}

const normEvents = (v: unknown): MoneyEvent[] => arr<Partial<MoneyEvent>>(v).map((e, i) => ({ date: '', amount: '', notes: '', ...e, id: e.id || `e-${i}` }))

export function normalizeFinance(f: Partial<FinanceData> | undefined): FinanceData {
  const d = defaultFinance()
  if (!f) return d
  const people = arr<FinanceData['people'][number]>(f.people)
  return {
    ...d,
    ...f,
    people: d.people.map((p) => ({ ...p, ...(people.find((q) => q.id === p.id) ?? {}) })).concat(people.filter((q) => !d.people.some((p) => p.id === q.id))),
    savings: arr(f.savings),
    gift: { ...d.gift, ...(f.gift ?? {}), received: normEvents(f.gift?.received) },
    credit: {
      ...d.credit, ...(f.credit ?? {}),
      loans: arr<Partial<Loan>>(f.credit?.loans).map((l, i) => ({ name: '', principal: '', ratePct: '', executedDate: '', notes: '', ...l, id: l.id || `loan-${i}`, repayments: normEvents(l.repayments) })),
    },
    repayment: { ...d.repayment, ...(f.repayment ?? {}) },
  }
}

export function normalizeHomeFund(h: Partial<HomeFund> | undefined, home: HomeItem[]): HomeFund {
  const d = defaultHomeFund(home)
  if (!h) return d
  // movedRows는 처음 만들 때만 계산한다(나중에 같은 이름으로 추가한 행을 자동으로 숨기지 않도록)
  return { ...d, ...h, movedRows: h.movedRows ?? d.movedRows }
}

export const defaultTrip = (): TripPlan => ({ candidates: [], chosenId: '', departDate: '', returnDate: '' })

/** 신혼여행 계획 보정: 없으면 기본값, 있으면 빠진 값만 채움(모르는 필드 유지) */
export function normalizeTrip(t: Partial<TripPlan> | undefined): TripPlan {
  if (!t) return defaultTrip()
  return {
    ...defaultTrip(),
    ...t,
    candidates: arr<Partial<TripCandidate>>(t.candidates).map((c, i) => ({ name: '', notes: '', cost: '', pros: '', ...c, id: c.id || `trip-c-${i}` })),
    chosenId: t.chosenId ?? '',
    departDate: t.departDate ?? '',
    returnDate: t.returnDate ?? '',
  }
}
