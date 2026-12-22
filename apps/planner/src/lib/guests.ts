import { giftSummary } from './finance/funds'
import { isBlank, won } from './money'
import type { PlannerData } from './types'

/**
 * 하객 추가분(오너 결정 2026-12-11): 예식장 계약서는 계약 인원(150명) 그대로 두고,
 * 하객 수(축의금 예상 인원)가 더 많으면 그 차이를 '하객 추가분(계약 외, 예상)' 항목으로 따로 계산한다.
 * - 1인당 항목: 계약서에서 수량 = 계약 인원인 줄(뷔페·접이식 의자) → 단가 × (하객 수 − 계약 인원)
 * - 테이블: 이름에 '테이블'이 있고 수량이 있는 줄 → 단가 × (올림(하객 수 ÷ 8) − 계약 수량)
 */
export const GUEST_ITEM = 'i-guest-extra'
export const GUEST_CATEGORY = 'c-ceremony'
export const PER_TABLE = 8

export interface GuestLine { name: string; unit: number; qty: number; amount: number }

export function guestExtra(d: Pick<PlannerData, 'venue' | 'budget' | 'finance'>): { guests: number; contract: number; extra: number; lines: GuestLine[]; total: number } {
  const guests = Number(d.finance.gift.guests) || 0
  const contract = Number(d.budget.venueGuests) || 0
  const lines: GuestLine[] = []
  if (guests > contract && contract > 0) {
    for (const v of d.venue) {
      if (isBlank(v.unit) || isBlank(v.qty) || isBlank(v.amount)) continue
      const unit = won(v.unit as number), q = Number(v.qty)
      let qty = 0
      if (q === contract) qty = guests - contract
      else if (v.name.includes('테이블')) qty = Math.max(0, Math.ceil(guests / PER_TABLE) - q)
      if (qty > 0) lines.push({ name: v.name, unit, qty, amount: unit * qty })
    }
  }
  return { guests, contract, extra: Math.max(0, guests - contract), lines, total: lines.reduce((s, x) => s + x.amount, 0) }
}

/** 계약 인원 기본값(새 필드가 없을 때): 계약서의 뷔페 수량 */
export function defaultVenueGuests(d: Pick<PlannerData, 'venue'>): number | '' {
  const b = d.venue.find((v) => v.name.includes('뷔페') && !isBlank(v.qty))
  return b ? Number(b.qty) : ''
}

/** 하객 추가분 항목을 하객 수·계약 인원에 맞춘다. 0 이하면(결제가 없을 때) 항목을 뺀다. 바뀐 전·후 금액을 돌려준다 */
export function syncGuestItem(d: PlannerData): { before: number; after: number } {
  const g = guestExtra(d)
  const i = d.budget.items.findIndex((x) => x.linked === 'guestExtra')
  const cur = i >= 0 ? d.budget.items[i] : undefined
  const before = cur ? won(cur.target) : 0
  if (g.total <= 0) {
    if (cur && cur.payments.length === 0) d.budget.items.splice(i, 1)
    return { before, after: 0 }
  }
  const notes = `하객 ${g.guests}명 − 계약 ${g.contract}명 = ${g.extra}명분 · 계약 전 예상, 예식장과 확정 필요`
  if (cur) { cur.target = g.total; cur.notes = notes }
  else d.budget.items.push({
    id: GUEST_ITEM, categoryId: GUEST_CATEGORY, name: '하객 추가분(계약 외, 예상)', order: 1, target: g.total, estimate: '', contract: '', confirmed: false,
    undecided: false, coveredByVenue: false, vendorId: '', payments: [], status: '미확인', notes, linked: 'guestExtra',
  })
  return { before, after: g.total }
}

/** 계약 인원 대비 예상 차이만 표시한다. 비용과 축의금 합계에는 다시 더하지 않는다. */
export function guestImpact(d: Pick<PlannerData, 'venue' | 'budget' | 'finance'>) {
  const { guests, contract, extra, total } = guestExtra(d)
  if (!contract || !extra) return null
  const f = d.finance
  const baseline = giftSummary({ ...f, gift: { ...f.gift, guests: contract } })
  const addedGift = giftSummary(f).expected - baseline.expected
  return { guests, contract, extra, cost: total, addedGift, net: total - addedGift }
}
