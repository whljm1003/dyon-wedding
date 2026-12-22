import { isBlank, won } from '../money'
import type { BudgetCategory, BudgetData, BudgetItem, Payment } from '../types'

export const MISC_CATEGORY_ID = 'c-misc'

export type ItemBucket = 'confirmed' | 'unconfirmed' | 'undecided' | 'excluded'

export interface ItemAmounts {
  /** 계약 → 견적 → 목표 순서로 먼저 입력된 금액 */
  base: number
  /** 합계에 들어가는 금액 (본식 포함 항목은 0) */
  effective: number
  /** 결제 완료 금액 (할부도 총액) */
  paid: number
  /** 결제 일정에 잡힌 총액 (완료 + 예정) */
  scheduled: number
  /** 남은 결제 금액 = base − 완료 결제 */
  remaining: number
  contract: number
  confirmed: boolean
  excluded: boolean
  bucket: ItemBucket
}

export const paymentAmount = (p: Payment) => won(p.amount)

export function itemAmounts(item: BudgetItem): ItemAmounts {
  const excluded = !!item.coveredByVenue
  const base = !isBlank(item.contract) ? won(item.contract) : !isBlank(item.estimate) ? won(item.estimate) : won(item.target)
  const payments = item.payments ?? []
  const paid = payments.filter((p) => p.paid).reduce((s, p) => s + paymentAmount(p), 0)
  const scheduled = payments.reduce((s, p) => s + paymentAmount(p), 0)
  const confirmed = !isBlank(item.contract) || !!item.confirmed
  const bucket: ItemBucket = excluded ? 'excluded' : item.undecided && base === 0 ? 'undecided' : confirmed ? 'confirmed' : 'unconfirmed'
  return {
    base,
    effective: excluded ? 0 : base,
    paid,
    scheduled,
    remaining: excluded ? 0 : Math.max(0, base - paid),
    contract: excluded ? 0 : won(item.contract),
    confirmed,
    excluded,
    bucket,
  }
}

export interface CategorySummary {
  category: BudgetCategory
  items: BudgetItem[]
  saving: number
  base: number
  adjusted: number
  hasAdjusted: boolean
  /** 예상 합계 (항목 effective 합) */
  expected: number
  contract: number
  paid: number
  remaining: number
  confirmedSum: number
  unconfirmedSum: number
  undecidedCount: number
  excludedCount: number
  /** 예상 − 조정 예산 (조정 예산 미입력이면 0) */
  over: number
}

export function summarizeCategory(category: BudgetCategory, items: BudgetItem[]): CategorySummary {
  let expected = 0, contract = 0, paid = 0, remaining = 0, confirmedSum = 0, unconfirmedSum = 0, undecidedCount = 0, excludedCount = 0
  for (const it of items) {
    const a = itemAmounts(it)
    expected += a.effective
    contract += a.contract
    paid += a.paid
    remaining += a.remaining
    if (a.bucket === 'confirmed') confirmedSum += a.effective
    if (a.bucket === 'unconfirmed') unconfirmedSum += a.effective
    if (a.bucket === 'undecided') undecidedCount++
    if (a.bucket === 'excluded') excludedCount++
  }
  const hasAdjusted = !isBlank(category.adjusted)
  const adjusted = won(category.adjusted)
  return {
    category, items,
    saving: won(category.saving), base: won(category.base), adjusted, hasAdjusted,
    expected, contract, paid, remaining, confirmedSum, unconfirmedSum, undecidedCount, excludedCount,
    over: hasAdjusted ? expected - adjusted : 0,
  }
}

/** 항목을 대분류별로 묶음. 없는 대분류를 가리키는 항목은 미분류로 */
export function groupItems(budget: BudgetData): Map<string, BudgetItem[]> {
  const ids = new Set(budget.categories.map((c) => c.id))
  const map = new Map<string, BudgetItem[]>()
  for (const c of budget.categories) map.set(c.id, [])
  for (const it of [...budget.items].sort((a, b) => a.order - b.order)) {
    const key = ids.has(it.categoryId) ? it.categoryId : MISC_CATEGORY_ID
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(it)
  }
  return map
}

export interface BudgetTotals {
  categories: CategorySummary[]
  saving: number
  base: number
  adjusted: number
  expected: number
  contract: number
  paid: number
  remaining: number
  confirmedSum: number
  unconfirmedSum: number
  undecidedCount: number
  targetTotal: number
  hasTarget: boolean
  /** 목표 예산 − 조정 예산 합계 (미배분 여유) */
  unallocated: number
  /** 대분류별 예상 비중 (%) */
  shares: { id: string; name: string; amount: number; pct: number }[]
}

export function expenseBudget(budget: BudgetData): BudgetData {
  if (!budget.separateDeposit) return budget
  return { ...budget, items: budget.items.filter(i => i.linked !== 'homeOwnShare') }
}

export function budgetTotals(source: BudgetData): BudgetTotals {
  const budget = expenseBudget(source)
  const groups = groupItems(budget)
  const cats = [...budget.categories].sort((a, b) => a.order - b.order)
  const known = new Set(cats.map((c) => c.id))
  if (!known.has(MISC_CATEGORY_ID) && (groups.get(MISC_CATEGORY_ID)?.length ?? 0) > 0)
    cats.push({ id: MISC_CATEGORY_ID, name: '미분류', order: 999, saving: '', base: '', adjusted: '', policy: '', detailLater: false, notes: '' })
  const categories = cats.map((c) => summarizeCategory(c, groups.get(c.id) ?? []))
  const t = (k: keyof CategorySummary) => categories.reduce((s, c) => s + (c[k] as number), 0)
  const expected = t('expected')
  const adjusted = t('adjusted')
  const hasTarget = !isBlank(budget.targetTotal)
  const targetTotal = won(budget.targetTotal)
  return {
    categories,
    saving: t('saving'), base: t('base'), adjusted, expected,
    contract: t('contract'), paid: t('paid'), remaining: t('remaining'),
    confirmedSum: t('confirmedSum'), unconfirmedSum: t('unconfirmedSum'), undecidedCount: t('undecidedCount'),
    targetTotal, hasTarget,
    unallocated: hasTarget ? targetTotal - adjusted : 0,
    shares: categories.filter((c) => c.expected > 0).map((c) => ({
      id: c.category.id, name: c.category.name, amount: c.expected,
      pct: expected ? Math.round((c.expected / expected) * 1000) / 10 : 0,
    })),
  }
}
