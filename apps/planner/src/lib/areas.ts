import { paymentRows } from './paymentList'
import { blankPayment } from './budgetMigrate'
import { itemMoney, total } from './finance/people'
import { HOME_CATEGORY, HOME_COST_CATEGORY, HOME_COST_PAYMENT, homeCheckGroups, homeItem, homePlan } from './home'
import { addMonths, monthOf } from './months'
import { isClosedTask } from './tasks'
import type { BudgetCategory, BudgetItem, HomeCheckGroup, HomeTopic, Payer, Payment, PaymentKind, PlannerData, Task } from './types'

/**
 * 영역 세 개(오너 결정 2026-12-14 메뉴 4개 개편): 결혼식 준비 / 신혼여행 준비 / 신혼집 준비.
 * 저장 데이터는 그대로 두고, 할 일 분류와 예산 대분류로 어느 영역인지 읽는다.
 * - 할 일: 웨딩 → 결혼식, 신혼여행 → 신혼여행, 이사 → 신혼집, 자금 → 대시보드(영역 없음)
 * - 비용: 신혼여행 대분류 → 신혼여행, 신혼집 전세(자기부담)·이사 및 입주·신혼 가구·가전·전세대출 비용 → 신혼집, 그 밖은 결혼식
 */
export type Area = 'wedding' | 'trip' | 'home'
export const AREAS: Area[] = ['wedding', 'trip', 'home']
export const AREA_LABEL: Record<Area, string> = { wedding: '결혼식', trip: '신혼여행', home: '신혼집' }
/** 할 일 분류(저장 값) ↔ 영역 */
export const AREA_TASK_CATEGORY: Record<Area, string> = { wedding: '웨딩', trip: '신혼여행', home: '이사' }
export const MONEY_TASK_CATEGORY = '자금'

export const TRIP_CATEGORY = 'c-trip'
const HOME_CATEGORIES = [HOME_CATEGORY, HOME_COST_CATEGORY, 'c-furnish']
/** 예비비 대분류에 있지만 신혼집에 비용(예전 신혼집 화면에도 보이던 항목) */
const HOME_ITEMS = ['i-reserve-loan']

export function itemArea(i: Pick<BudgetItem, 'id' | 'categoryId' | 'linked' | 'homeCost'>): Area {
  if (i.categoryId === TRIP_CATEGORY) return 'trip'
  if (i.linked === 'homeOwnShare' || i.homeCost || HOME_CATEGORIES.includes(i.categoryId) || HOME_ITEMS.includes(i.id)) return 'home'
  return 'wedding'
}
export const categoryArea = (c: Pick<BudgetCategory, 'id'>): Area => itemArea({ id: '', categoryId: c.id })

/** 자금 분류지만 신혼집 준비로 옮겨 보는 할 일(전세 계약금·이사비 확보, 이사 지출 결산 등) */
const HOME_MONEY_TASK = /전세|이사비|이사 지출/

/** 할 일의 영역. 자금(과 모르는 분류)은 null — 자금 현황에 둔다. 신혼집 주제가 있거나 전세·이사비 관련 자금 할 일은 신혼집 */
export function taskArea(t: Pick<Task, 'category'> & Partial<Pick<Task, 'name' | 'homeTopic'>>): Area | null {
  if (t.homeTopic) return 'home'
  if (t.category === MONEY_TASK_CATEGORY && HOME_MONEY_TASK.test(t.name ?? '')) return 'home'
  const a = AREAS.find((k) => AREA_TASK_CATEGORY[k] === t.category)
  return a ?? null
}
/** 대시보드 꼬리표: 결혼식 / 신혼여행 / 신혼집 / 자금 */
export const taskTag = (t: Pick<Task, 'category'>) => { const a = taskArea(t); return a ? AREA_LABEL[a] : t.category }

export const areaItems = (d: Pick<PlannerData, 'budget'>, area: Area) => d.budget.items.filter((i) => itemArea(i) === area)
/** 이 영역에 '+ 추가'할 때 고를 수 있는 대분류 (신혼집 자기부담금 대분류는 신혼집 정보로만 바뀌어 뺌) */
export const areaCategories = (d: Pick<PlannerData, 'budget'>, area: Area) =>
  [...d.budget.categories].sort((a, b) => a.order - b.order).filter((c) => c.id !== HOME_CATEGORY && categoryArea(c) === area)

/** 영역의 할 일. 화면에서는 '해당 없음'을 뺀다 (한 할 일은 한 영역에만) */
export const areaTasks = (tasks: Task[], area: Area | null) => tasks.filter((t) => taskArea(t) === area)

// ── 신혼집 주제 탭 ──
export const HOME_TOPICS: HomeTopic[] = ['contract', 'loan', 'furniture', 'move']
export const HOME_TOPIC_LABEL: Record<HomeTopic, string> = { contract: '계약', loan: '대출', furniture: '가구·가전', move: '이사·입주' }
/** 할 일의 주제: 저장 값 → 제목(전세 → 계약, 대출·보증 → 대출, 가구·가전 → 가구·가전, 나머지 이사·입주) */
export function homeTopicOfTask(t: Pick<Task, 'name'> & Partial<Pick<Task, 'homeTopic'>>): HomeTopic {
  if (t.homeTopic) return t.homeTopic
  if (/전세/.test(t.name)) return 'contract'
  if (/대출|보증/.test(t.name)) return 'loan'
  if (/가구|가전/.test(t.name)) return 'furniture'
  return 'move'
}
/** 비용 항목의 주제: 저장 값 → 전세 자기부담·중개수수료 계약, 대출 비용 대출, 가구·가전 대분류, 나머지 이사·입주 */
export function homeTopicOfItem(i: Pick<BudgetItem, 'id' | 'categoryId' | 'linked' | 'name'> & Partial<Pick<BudgetItem, 'homeTopic'>>): HomeTopic {
  if (i.homeTopic) return i.homeTopic
  if (i.linked === 'homeOwnShare' || i.id === 'i-broker' || /중개/.test(i.name)) return 'contract'
  if (i.id === 'i-reserve-loan' || /대출|보증/.test(i.name)) return 'loan'
  if (i.categoryId === 'c-furnish') return 'furniture'
  return 'move'
}
// 주제별 결제 대상은 예산 대분류와 다르다. 대출 비용은 예비비에 있고 전세 자기부담은 전세 정보에서 관리한다.
export function homePaymentItems(d: Pick<PlannerData, 'budget'>, topic: HomeTopic) {
  return areaItems(d, 'home').filter(i => !i.linked && !i.coveredByVenue && homeTopicOfItem(i) === topic)
}

/** 체크리스트 묶음의 주제: 저장 값 → 기본 묶음(계약서 쓸 때·잔금 치를 때 = 계약, 전세대출 = 대출), 직접 만든 묶음은 계약 */
export const homeTopicOfGroup = (g: Pick<HomeCheckGroup, 'id'> & Partial<Pick<HomeCheckGroup, 'homeTopic'>>): HomeTopic =>
  g.homeTopic ?? (g.id === 'loan' ? 'loan' : 'contract')

// ── 일정: 할 일의 날짜(마감일) 또는 달 ──
/** 일정의 달: 날짜가 있으면 그 달, 없으면 저장된 달 */
export const scheduleMonth = (t: Pick<Task, 'due' | 'month'>) => (t.due ? monthOf(t.due) : t.month)
/** 정렬 열쇠: 날짜, 달만 있으면 그 달 끝 */
export const scheduleKey = (t: Pick<Task, 'due' | 'month'>) => t.due || (t.month ? `${t.month}-32` : '9999')
/** 지난 일정인데 안 끝남 */
export const isLate = (t: Pick<Task, 'due' | 'month' | 'status'>, today: string) =>
  !isClosedTask(t as Task) && (t.due ? t.due < today : !!t.month && t.month < monthOf(today))
/** 일정 글씨(모든 화면 공통): 올해면 연도 없이 "10월"·"12월 20일", 다른 해면 "2027년 2월"·"2027년 3월 5일" */
export function scheduleText(t: Pick<Task, 'due' | 'month'>, today: string): string {
  const y = today.slice(0, 4)
  if (t.due) {
    const [yy, mm, dd] = t.due.split('-')
    return `${yy !== y ? `${yy}년 ` : ''}${Number(mm)}월 ${Number(dd)}일`
  }
  if (!t.month) return ''
  const [yy, mm] = t.month.split('-')
  return `${yy !== y ? `${yy}년 ` : ''}${Number(mm)}월`
}

/** 한 목록: 안 끝난 것 일정순 → 끝난 것(맨 아래). 안 해도 됨은 뺀다 */
export function sortTasks(tasks: Task[]): Task[] {
  const live = tasks.filter((t) => t.status !== '해당 없음')
  const by = (a: Task, b: Task) => scheduleKey(a).localeCompare(scheduleKey(b))
  return [...live.filter((t) => t.status !== '완료').sort(by), ...live.filter((t) => t.status === '완료').sort(by)]
}

export interface AreaSummary {
  area: Area
  /** 일반 할 일 + 완료한 체크리스트 묶음 + 결제 완료 건 */
  done: number
  total: number
  /** 이번 달보다 앞선 달의 안 끝난 할 일 */
  overdue: number
  /** 예상 비용 = 그 영역 항목의 쓴 돈 + 앞으로 쓸 돈 (세 영역 합 = 총 필요한 돈) */
  need: number
  /** 낸 돈 = 그 영역의 지금까지 쓴 돈 */
  paid: number
  /** 남은 결제 = 예상 비용 − 낸 돈 (앞으로 쓸 돈) */
  left: number
}

type GroupData = Pick<PlannerData, 'homeCheckGroups' | 'homeChecks' | 'homeFund' | 'checks' | 'checkDone'>
export function areaSummary(d: Pick<PlannerData, 'budget' | 'homeFund' | 'tasks'> & Partial<GroupData>, area: Area, today: string): AreaSummary {
  const tm = monthOf(today)
  const house = homeItem(d)
  const holder = homePlan(d.homeFund).holder
  let paid = 0, left = 0
  for (const it of areaItems(d, area)) {
    if (d.budget.separateDeposit && it.linked === 'homeOwnShare') continue
    const m = itemMoney(it, it === house ? holder : undefined, tm)
    paid += total(m.spent)
    left += total(m.future)
  }
  const tasks = areaTasks(d.tasks, area).filter((t) => t.status !== '해당 없음')
  const groups = areaCheckGroups(d, area)
  const payments = paymentRows(areaItems(d, area), today)
  return {
    area,
    done: tasks.filter((t) => t.status === '완료').length + groups.filter(groupDone).length + payments.filter(r => r.payment.paid).length,
    total: tasks.length + groups.length + payments.length,
    overdue: tasks.filter((t) => isLate(t, today)).length + payments.filter(r => r.status === '기한 지남').length,
    need: paid + left, paid, left,
  }
}

// ── 체크리스트 묶음 = 하위 체크가 있는 할 일 한 줄(오너 2026-12-14) ──
export interface CheckGroupRow {
  /** 'vendor-checks'(결혼식 업체 계약 전 확인) 또는 신혼집 묶음 id */
  id: string
  kind: 'vendor' | 'home'
  name: string
  done: number
  total: number
  /** 목록 순서·기간 필터에 쓰는 날짜: 계약서 쓸 때 = 계약금 날짜, 잔금 치를 때 = 잔금일, 모르면 '' (목록 끝, 기간 '전체'에서만) */
  date: string
  topic?: HomeTopic
  builtin?: boolean
}
export const VENDOR_GROUP = 'vendor-checks'
/** 하위가 하나 이상이고 다 체크되면 완료 */
export const groupDone = (g: Pick<CheckGroupRow, 'done' | 'total'>) => g.total > 0 && g.done === g.total
export function homeGroupRows(d: Partial<GroupData>): CheckGroupRow[] {
  const h = d.homeFund
  return homeCheckGroups({ homeCheckGroups: d.homeCheckGroups ?? [] }).map((g) => {
    const list = (d.homeChecks ?? []).filter((x) => x.stage === g.id)
    const date = g.id === 'contract' ? h?.contractDate ?? '' : g.id === 'balance' ? h?.balanceDate ?? '' : ''
    return { id: g.id, kind: 'home', name: g.name, done: list.filter((x) => x.done).length, total: list.length, date, topic: homeTopicOfGroup(g), builtin: !!g.builtin }
  })
}
export function vendorGroupRow(d: Partial<GroupData>): CheckGroupRow {
  const checks = d.checks ?? []
  return { id: VENDOR_GROUP, kind: 'vendor', name: '업체 계약 전 확인', done: checks.filter((_, i) => d.checkDone?.[i]).length, total: checks.length, date: '' }
}
/**
 * 영역의 체크리스트 묶음(완료한 일에 셈): 신혼집 = 묶음 전부. 결혼식 '업체 계약 전 확인'은 업체마다의 체크리스트로 바뀌어(오너 2026-12-14)
 * 화면에서 숨기고 세지 않는다(데이터는 그대로). 신혼여행 = 없음
 */
export function areaCheckGroups(d: Partial<GroupData>, area: Area): CheckGroupRow[] {
  return area === 'home' && d.homeFund ? homeGroupRows(d) : []
}

// ── 할 일 기간 필터(오너 2026-12-14): 전체 / 지난 일 / 이번 달 / 앞으로 3달 / 직접 선택(시작일~끝일) ──
export type TaskRange = { kind: 'all' } | { kind: 'late' } | { kind: 'range'; from: string; to: string; preset?: 'month' | 'next3' }
const pad = (n: number) => String(n).padStart(2, '0')
/** 그 달 마지막 날 YYYY-MM-DD */
export const monthEnd = (m: string) => `${m}-${pad(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate())}`
/** 이번 달 = 1일~말일, 앞으로 3달 = 이번 달 1일 ~ 두 달 뒤 말일 */
export function presetRange(preset: 'month' | 'next3', today: string): TaskRange {
  const m = monthOf(today)
  return { kind: 'range', from: `${m}-01`, to: monthEnd(addMonths(m, preset === 'month' ? 0 : 2)), preset }
}
/** 날짜만 있는 할 일은 그 날이 범위 안, 달만 있는 할 일은 그 달이 범위와 겹치면, 일정 없음은 '전체'에서만 */
export function inTaskRange(t: { due?: string; month?: string; status?: string }, r: TaskRange, today: string): boolean {
  if (r.kind === 'all') return true
  const x = { due: t.due ?? '', month: t.month ?? '', status: t.status ?? '' }
  if (r.kind === 'late') return isLate(x, today)
  if (x.due) return x.due >= r.from && x.due <= r.to
  if (x.month) return `${x.month}-01` <= r.to && monthEnd(x.month) >= r.from
  return false
}
/** 날짜 글씨: 올해면 "12월 1일", 다른 해면 "2027년 2월 28일" (일정 글씨와 같은 규칙) */
export const dateText = (ymd: string, today: string) => scheduleText({ due: ymd, month: '' }, today)
/** 기간 버튼 글씨 */
export function rangeText(r: TaskRange, today: string): string {
  if (r.kind === 'all') return '전체'
  if (r.kind === 'late') return '지난 일'
  return r.from === r.to ? dateText(r.from, today) : `${dateText(r.from, today)} ~ ${dateText(r.to, today)}`
}
/** 정렬(오너 2026-12-14): 날짜순(기본) / 우선순위 높은 순 / 낮은 순. 같은 우선순위 안에서는 날짜순 */
export type TaskSort = 'date' | 'high' | 'low'
/** 우선순위 순위: 최우선 0 · 높음 1 · 보통(과 없음 — 하위 체크 묶음) 2 · 낮음 3 */
export const priorityRank = (p?: string) => (p === '최우선' ? 0 : p === '높음' ? 1 : p === '낮음' ? 3 : 2)
export function sortEntries<T extends { key: string; priority?: string }>(list: T[], sort: TaskSort): T[] {
  const r = (x: T) => (sort === 'high' ? priorityRank(x.priority) : sort === 'low' ? -priorityRank(x.priority) : 0)
  return [...list].sort((a, b) => r(a) - r(b) || a.key.localeCompare(b.key))
}
/** 중요: 최우선·높음 */
export const isImportant = (t: Partial<Pick<Task, 'priority'>>) => t.priority === '최우선' || t.priority === '높음'

/** '비용 + 추가': 기존 항목에 결제 하나를 더하거나 새 항목을 만든다 */
export interface AddMoneyDraft {
  area: Area
  categoryId: string
  /** 기존 항목 id, 없으면 새 항목 */
  itemId?: string
  name: string
  amount: number
  details?: Pick<Payment, 'method' | 'plan' | 'months' | 'firstMonth' | 'notes' | 'label' | 'paidDate'>
  payKind: PaymentKind
  /** 결제일(선택). 비면 날짜 미정 결제, 이미 냈으면 오늘 */
  date: string
  payer: Payer
  /** 이미 냈어요 */
  paid: boolean
  /** 신혼집 주제 탭에서 추가하면 그 주제 */
  homeTopic?: HomeTopic
}

export function addAreaMoney(d: PlannerData, x: AddMoneyDraft, ids: { item: string; payment: string }, today: string): BudgetItem {
  // 상세 입력에서는 기한과 실제 결제일을 구분한다. 기존 단일 날짜 입력도 지원한다.
  const paidDate = x.paid ? (x.details ? x.details.paidDate : x.date) || today : ''
  const old = x.itemId ? d.budget.items.find((i) => i.id === x.itemId) : undefined
  const homeCost = !old && x.area === 'home' && x.categoryId === HOME_COST_CATEGORY
  // 신혼집 화면에서 추가하던 항목과 같은 모양(결제 id 고정)으로 만든다
  const pay = blankPayment({ ...x.details, id: homeCost ? HOME_COST_PAYMENT : ids.payment, kind: x.payKind, amount: x.amount, dueDate: x.details ? x.date : x.date || paidDate, paidBy: x.payer, paid: x.paid, paidDate })
  if (old) {
    old.payments.push(pay)
    return old
  }
  const item: BudgetItem = {
    id: ids.item, categoryId: x.categoryId, name: x.name, order: Math.max(0, ...d.budget.items.map((i) => i.order)) + 1,
    target: x.amount, estimate: '', contract: '', confirmed: false, undecided: false, coveredByVenue: false, vendorId: '',
    payments: [pay], status: '미확인', notes: '',
    ...(homeCost ? { homeCost: true } : {}),
    ...(x.homeTopic ? { homeTopic: x.homeTopic } : {}),
  }
  d.budget.items.push(item)
  return item
}
