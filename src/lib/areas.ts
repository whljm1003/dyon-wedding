import { blankPayment } from './budgetMigrate'
import { itemMoney, total } from './finance/people'
import { HOME_CATEGORY, HOME_COST_CATEGORY, HOME_COST_PAYMENT, homeItem, homePlan } from './home'
import { monthOf } from './months'
import { isClosedTask, isOverdueTask } from './tasks'
import type { BudgetCategory, BudgetItem, Payer, PaymentKind, PlannerData, Task } from './types'

/**
 * 영역 세 개(오너 결정 2026-12-14 메뉴 4개 개편): 결혼식 준비 / 신혼여행 준비 / 신혼집 준비.
 * 저장 데이터는 그대로 두고, 할 일 분류와 예산 대분류로 어느 영역인지 읽는다.
 * - 할 일: 웨딩 → 결혼식, 신혼여행 → 신혼여행, 이사 → 신혼집, 자금 → 대시보드(영역 없음)
 * - 드는 돈: 신혼여행 대분류 → 신혼여행, 신혼집 전세(자기부담)·이사 및 입주·신혼 가구·가전·전세대출 비용 → 신혼집, 그 밖은 결혼식
 */
export type Area = 'wedding' | 'trip' | 'home'
export const AREAS: Area[] = ['wedding', 'trip', 'home']
export const AREA_LABEL: Record<Area, string> = { wedding: '결혼식', trip: '신혼여행', home: '신혼집' }
/** 할 일 분류(저장 값) ↔ 영역 */
export const AREA_TASK_CATEGORY: Record<Area, string> = { wedding: '웨딩', trip: '신혼여행', home: '이사' }
export const MONEY_TASK_CATEGORY = '자금'

export const TRIP_CATEGORY = 'c-trip'
const HOME_CATEGORIES = [HOME_CATEGORY, HOME_COST_CATEGORY, 'c-furnish']
/** 예비비 대분류에 있지만 신혼집에 드는 돈(예전 신혼집 화면에도 보이던 항목) */
const HOME_ITEMS = ['i-reserve-loan']

export function itemArea(i: Pick<BudgetItem, 'id' | 'categoryId' | 'linked' | 'homeCost'>): Area {
  if (i.categoryId === TRIP_CATEGORY) return 'trip'
  if (i.linked === 'homeOwnShare' || i.homeCost || HOME_CATEGORIES.includes(i.categoryId) || HOME_ITEMS.includes(i.id)) return 'home'
  return 'wedding'
}
export const categoryArea = (c: Pick<BudgetCategory, 'id'>): Area => itemArea({ id: '', categoryId: c.id })

/** 할 일의 영역. 자금(과 모르는 분류)은 null — 대시보드에 둔다 */
export function taskArea(t: Pick<Task, 'category'>): Area | null {
  const a = AREAS.find((k) => AREA_TASK_CATEGORY[k] === t.category)
  return a ?? null
}
/** 대시보드 꼬리표: 결혼식 / 신혼여행 / 신혼집 / 자금 */
export const taskTag = (t: Pick<Task, 'category'>) => { const a = taskArea(t); return a ? AREA_LABEL[a] : t.category }

export const areaItems = (d: Pick<PlannerData, 'budget'>, area: Area) => d.budget.items.filter((i) => itemArea(i) === area)
/** 이 영역에 '+ 추가'할 때 고를 수 있는 대분류 (신혼집 자기부담금 대분류는 신혼집 정보로만 바뀌어 뺌) */
export const areaCategories = (d: Pick<PlannerData, 'budget'>, area: Area) =>
  [...d.budget.categories].sort((a, b) => a.order - b.order).filter((c) => c.id !== HOME_CATEGORY && categoryArea(c) === area)

/** 영역의 할 일(분류가 맞는 것). 화면에서는 '해당 없음'을 뺀다 */
export const areaTasks = (tasks: Task[], area: Area | null) =>
  tasks.filter((t) => (area ? t.category === AREA_TASK_CATEGORY[area] : taskArea(t) === null))

export interface AreaSummary {
  area: Area
  /** 할 일 진행: 분류가 맞는 할 일(안 해도 됨 제외) + 그 영역 체크리스트(여행 준비할 것·신혼집 체크리스트) */
  done: number
  total: number
  /** 이번 달보다 앞선 달의 안 끝난 할 일 */
  overdue: number
  /** 드는 돈 = 그 영역 항목의 쓴 돈 + 앞으로 쓸 돈 (세 영역 합 = 총 필요한 돈) */
  need: number
  /** 낸 돈 = 그 영역의 지금까지 쓴 돈 */
  paid: number
  /** 남은 돈 = 앞으로 쓸 돈 */
  left: number
}

export function areaSummary(d: Pick<PlannerData, 'budget' | 'homeFund' | 'tasks' | 'tripTasks' | 'homeChecks'>, area: Area, today: string): AreaSummary {
  const tm = monthOf(today)
  const house = homeItem(d)
  const holder = homePlan(d.homeFund).holder
  let paid = 0, left = 0
  for (const it of areaItems(d, area)) {
    const m = itemMoney(it, it === house ? holder : undefined, tm)
    paid += total(m.spent)
    left += total(m.future)
  }
  const tasks = areaTasks(d.tasks, area).filter((t) => t.status !== '해당 없음')
  const checks: { done: boolean }[] = area === 'trip' ? d.tripTasks : area === 'home' ? d.homeChecks : []
  return {
    area,
    done: tasks.filter((t) => t.status === '완료').length + checks.filter((c) => c.done).length,
    total: tasks.length + checks.length,
    overdue: tasks.filter((t) => isOverdueTask(t, tm)).length,
    need: paid + left, paid, left,
  }
}

/** 할 일 묶기: 밀린 일(이번 달 전, 안 끝남) → 이번 달(끝난 것 포함) → 나중(달별) */
export function groupTasks(tasks: Task[], today: string) {
  const tm = monthOf(today)
  const live = tasks.filter((t) => t.status !== '해당 없음')
  const overdue = live.filter((t) => isOverdueTask(t, tm)).sort((a, b) => a.month.localeCompare(b.month))
  const thisMonth = live.filter((t) => t.month === tm || (!t.month && !isClosedTask(t)))
  const later = new Map<string, Task[]>()
  for (const t of live.filter((x) => x.month > tm).sort((a, b) => a.month.localeCompare(b.month))) {
    if (!later.has(t.month)) later.set(t.month, [])
    later.get(t.month)!.push(t)
  }
  return { overdue, thisMonth, later: [...later.entries()].map(([month, list]) => ({ month, list })) }
}

/** '드는 돈 + 추가': 기존 항목에 결제 하나를 더하거나 새 항목을 만든다 */
export interface AddMoneyDraft {
  area: Area
  categoryId: string
  /** 기존 항목 id, 없으면 새 항목 */
  itemId?: string
  name: string
  amount: number
  payKind: PaymentKind
  /** 결제일(선택). 비면 날짜 미정 결제, 이미 냈으면 오늘 */
  date: string
  payer: Payer
  /** 이미 냈어요 */
  paid: boolean
}

export function addAreaMoney(d: PlannerData, x: AddMoneyDraft, ids: { item: string; payment: string }, today: string): BudgetItem {
  // 결제일이 없어도 금액·구분·낸 사람을 가진 '날짜 미정' 결제로 남긴다. 이미 냈는데 날짜가 없으면 오늘
  const date = x.date || (x.paid ? today : '')
  const old = x.itemId ? d.budget.items.find((i) => i.id === x.itemId) : undefined
  const homeCost = !old && x.area === 'home' && x.categoryId === HOME_COST_CATEGORY
  // 신혼집 화면에서 추가하던 항목과 같은 모양(결제 id 고정)으로 만든다
  const pay = blankPayment({ id: homeCost ? HOME_COST_PAYMENT : ids.payment, kind: x.payKind, amount: x.amount, dueDate: date, paidBy: x.payer, paid: x.paid, paidDate: x.paid ? date : '' })
  if (old) {
    old.payments.push(pay)
    return old
  }
  const item: BudgetItem = {
    id: ids.item, categoryId: x.categoryId, name: x.name, order: Math.max(0, ...d.budget.items.map((i) => i.order)) + 1,
    target: x.amount, estimate: '', contract: '', confirmed: false, undecided: false, coveredByVenue: false, vendorId: '',
    payments: [pay], status: '미확인', notes: '',
    ...(homeCost ? { homeCost: true } : {}),
  }
  d.budget.items.push(item)
  return item
}
