import { itemAmounts } from './finance/budget'
import { isInstallment, paymentDate } from './finance/payments'
import { won } from './money'
import type { BudgetItem, Payment } from './types'

export const paymentFilters = ['전체', '결제 예정', '기한 지남', '날짜 미정', '결제 완료'] as const
export type PaymentFilter = typeof paymentFilters[number]

export function paymentStatus(p: Payment, today: string) {
  if (p.paid) return '결제 완료'
  if (!p.dueDate) return '날짜 미정'
  return p.dueDate < today ? '기한 지남' : '결제 예정'
}

export function paymentRows(items: BudgetItem[], today: string) {
  return items.filter(i => !i.coveredByVenue).flatMap(item =>
    item.payments.filter(p => won(p.amount) > 0).map(payment => ({
      item, payment, date: paymentDate(payment), status: paymentStatus(payment, today),
      key: JSON.stringify([item.id, payment.id]),
    }))
  ).sort((a, b) => Number(a.payment.paid) - Number(b.payment.paid) ||
    (a.date || '9999').localeCompare(b.date || '9999'))
}

export type PaymentRow = ReturnType<typeof paymentRows>[number]

export function paymentTitle(item: BudgetItem, p: Payment) {
  const name = p.label?.trim() || item.name
  return p.kind === '기타' || name.endsWith(p.kind) ? name : name + ' ' + p.kind
}

export const paymentMethod = (p: Payment) => isInstallment(p)
  ? [p.method, p.months + '개월 할부'].filter(Boolean).join(' ')
  : p.method === '카드' ? '카드 일시불' : p.method || '수단 미정'

export function paymentTotals(items: BudgetItem[]) {
  let expected = 0, paid = 0, unscheduled = 0
  for (const item of items) {
    const a = itemAmounts(item)
    if (a.excluded) continue
    expected += Math.max(a.base, a.scheduled)
    paid += a.paid
    unscheduled += Math.max(0, a.base - a.scheduled)
  }
  return { expected, paid, left: expected - paid, unscheduled }
}
