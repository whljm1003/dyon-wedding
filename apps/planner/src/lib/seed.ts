/**
 * 초기값 JSON 가져오기 — 비어 있는 칸만 채우고, 이미 입력된 값은 절대 바꾸지 않는다.
 * 초기값 파일은 개인 금액이 들어 있으므로 리포 밖에 둔다(.gitignore: *seed*.json).
 */
import { blankPayment } from './budgetMigrate'
import { homeItem, syncHomeItem } from './home'
import { defaultVenueGuests, syncGuestItem } from './guests'
import { isBlank } from './money'
import type { BudgetCategory, BudgetItem, FinanceData, HomeFund, Payment, PaymentKind, PlannerData } from './types'

export const SEED_KIND = 'wedding-planner-seed'

type Val = string | number
type SeedPayment = Partial<Pick<Payment, 'kind' | 'amount' | 'dueDate' | 'paidDate' | 'paid' | 'method' | 'plan' | 'months' | 'firstMonth' | 'notes' | 'paidBy'>>

export interface SeedFile {
  kind: typeof SEED_KIND
  version: 1
  budget?: {
    targetTotal?: number
    benchmarks?: { label: string; amount: number }[]
    categories?: Record<string, Partial<Pick<BudgetCategory, 'saving' | 'base' | 'adjusted' | 'notes'>>>
    items?: Record<string, Partial<Pick<BudgetItem, 'target' | 'estimate' | 'contract' | 'notes'>> & { payments?: SeedPayment[] }>
  }
  finance?: Partial<Pick<FinanceData, 'weddingDate' | 'startCash' | 'startMonth' | 'savingStart' | 'savingMonths'>> & {
    people?: Record<string, { monthlyTarget?: number }>
    gift?: Partial<Pick<FinanceData['gift'], 'guests' | 'perGuest' | 'ratioPct' | 'expectedDate'>>
    credit?: { limit?: number }
    repayment?: Partial<FinanceData['repayment']>
    /** 신랑·신부가 처음 가진 돈 (새 필드) */
    startCashByPerson?: { groom?: number; bride?: number }
  }
  homeFund?: Partial<Omit<HomeFund, 'movedRows'>>
}

export interface SeedReport {
  /** 채운 칸 */
  filled: string[]
  /** 이미 값이 있어 그대로 둔 칸 (초기값과 다른 경우만) */
  kept: string[]
  /** 대상이 없어 건너뛴 id */
  unknown: string[]
}

export function parseSeed(text: string): SeedFile {
  const x = JSON.parse(text)
  if (!x || x.kind !== SEED_KIND || x.version !== 1) throw new Error('초기값 파일 형식이 아닙니다 (kind: wedding-planner-seed, version: 1)')
  return x as SeedFile
}

/** draft를 직접 채우고 결과를 돌려준다. 같은 파일을 두 번 넣어도 두 번째는 채울 칸이 없다(멱등) */
export function applySeed(d: PlannerData, seed: SeedFile): SeedReport {
  const r: SeedReport = { filled: [], kept: [], unknown: [] }
  const fill = <T extends object>(obj: T, key: keyof T, val: Val | undefined, path: string) => {
    if (val === undefined || isBlank(val)) return
    const cur = obj[key] as unknown
    if (isBlank(cur)) {
      ;(obj as Record<keyof T, unknown>)[key] = val
      r.filled.push(path)
    } else if (cur !== val) r.kept.push(path)
  }
  const fillNote = (obj: { notes: string }, val: string | undefined, path: string) => {
    if (!val) return
    if (!obj.notes) { obj.notes = val; r.filled.push(path) }
    else if (!obj.notes.includes(val)) r.kept.push(path)
  }

  // ── 예산 ──
  const b = seed.budget
  if (b) {
    fill(d.budget, 'targetTotal', b.targetTotal, 'budget.targetTotal')
    if (b.benchmarks?.length) {
      if (d.budget.benchmarks.length === 0) { d.budget.benchmarks = structuredClone(b.benchmarks); r.filled.push('budget.benchmarks') }
      else r.kept.push('budget.benchmarks')
    }
    for (const [id, v] of Object.entries(b.categories ?? {})) {
      const c = d.budget.categories.find((x) => x.id === id)
      if (!c) { r.unknown.push(id); continue }
      fill(c, 'saving', v.saving, `${c.name}.절약형`)
      fill(c, 'base', v.base, `${c.name}.기존`)
      fill(c, 'adjusted', v.adjusted, `${c.name}.조정`)
      fillNote(c, v.notes, `${c.name}.메모`)
    }
    for (const [id, v] of Object.entries(b.items ?? {})) {
      const it = d.budget.items.find((x) => x.id === id)
      if (!it) { r.unknown.push(id); continue }
      fill(it, 'target', v.target, `${it.name}.목표`)
      fill(it, 'estimate', v.estimate, `${it.name}.예상`)
      fill(it, 'contract', v.contract, `${it.name}.계약`)
      fillNote(it, v.notes, `${it.name}.메모`)
      v.payments?.forEach((sp, i) => seedPayment(it, sp, i, r))
    }
  }

  // ── 결혼 자금 ──
  const f = seed.finance
  if (f) {
    const F = d.finance
    fill(F, 'weddingDate', f.weddingDate, 'finance.결혼식일')
    fill(F, 'startCash', f.startCash, 'finance.보유 자금')
    fill(F, 'startMonth', f.startMonth, 'finance.보유 자금 기준월')
    fill(F, 'savingStart', f.savingStart, 'finance.저축 시작월')
    fill(F, 'savingMonths', f.savingMonths, 'finance.저축 기간')
    for (const [pid, v] of Object.entries(f.people ?? {})) {
      const p = F.people.find((x) => x.id === pid)
      if (!p) { r.unknown.push(pid); continue }
      fill(p, 'monthlyTarget', v.monthlyTarget, `${p.label}.월 저축 목표`)
    }
    if (f.gift) {
      fill(F.gift, 'guests', f.gift.guests, '축의금.하객 수')
      fill(F.gift, 'perGuest', f.gift.perGuest, '축의금.평균')
      fill(F.gift, 'ratioPct', f.gift.ratioPct, '축의금.수령 비율')
      fill(F.gift, 'expectedDate', f.gift.expectedDate, '축의금.수령 예정일')
    }
    fill(F.credit, 'limit', f.credit?.limit, '대출·할부 한도')
    if (f.repayment) {
      fill(F.repayment, 'startMonth', f.repayment.startMonth, '상환 시작월')
      fill(F.repayment, 'goalMonth', f.repayment.goalMonth, '상환 목표월')
      fill(F.repayment, 'monthlyByPerson', f.repayment.monthlyByPerson, '1인 월 상환액')
    }
    if (f.startCashByPerson) {
      F.startCashByPerson ??= { groom: '', bride: '' }
      fill(F.startCashByPerson, 'groom', f.startCashByPerson.groom, '신랑.처음 가진 돈')
      fill(F.startCashByPerson, 'bride', f.startCashByPerson.bride, '신부.처음 가진 돈')
    }
  }

  // ── 신혼집 자금 ──
  const h = seed.homeFund
  if (h) {
    const H = d.homeFund
    fill(H, 'deposit', h.deposit, '신혼집.전세보증금')
    fill(H, 'ownShare', h.ownShare, '신혼집.자기부담금')
    fill(H, 'loanExpected', h.loanExpected, '신혼집.예상 전세대출')
    fill(H, 'loanExecuted', h.loanExecuted, '신혼집.실행 전세대출')
    fill(H, 'contractStatus', h.contractStatus, '신혼집.전세 계약')
    fill(H, 'loanStatus', h.loanStatus, '신혼집.전세대출 상태')
    fill(H, 'moveIn', h.moveIn, '신혼집.입주일')
    if (h.notes) fillNote(H, h.notes, '신혼집.메모')
    if (h.ownShareHolder && !H.ownShareHolder) { H.ownShareHolder = h.ownShareHolder; r.filled.push('신혼집.자기부담금 가진 사람') }
    if (h.ownShareReady !== undefined && H.ownShareReady === undefined) { H.ownShareReady = h.ownShareReady; r.filled.push('신혼집.자기부담금 마련') }
  }
  // 신혼집 자기부담금을 예산에(아직 집 항목이 없을 때만)
  if (!homeItem(d)) syncHomeItem(d)
  if (d.budget.venueGuests === undefined || d.budget.venueGuests === '') d.budget.venueGuests = defaultVenueGuests(d)
  syncGuestItem(d)
  return r
}

/**
 * 결제 초기값: 같은 종류·금액의 결제가 있으면 빈 칸만 채운다.
 * 단, 기존 데이터에서 옮겨 와 '완료 여부 확인 필요'인 결제는 초기값의 완료 여부로 확정한다(빈 칸 채우기와 같은 취급).
 */
function seedPayment(it: BudgetItem, sp: SeedPayment, i: number, r: SeedReport) {
  const kind = (sp.kind ?? '기타') as PaymentKind
  const path = `${it.name}.${kind}`
  const same = it.payments.find((p) => p.kind === kind && (isBlank(p.amount) || isBlank(sp.amount) || Number(p.amount) === Number(sp.amount)))
  if (!same) {
    if (it.payments.some((p) => p.kind === kind)) { r.kept.push(path); return }
    it.payments.push(blankPayment({ id: `pay-seed-${it.id}-${i}`, ...sp, kind }))
    r.filled.push(path)
    return
  }
  let changed = false
  if (same.needsCheck && sp.paid !== undefined) { same.paid = sp.paid; delete same.needsCheck; changed = true }
  if (sp.paidBy && !same.paidBy) { same.paidBy = sp.paidBy; changed = true }
  for (const k of ['amount', 'dueDate', 'paidDate', 'method', 'months', 'firstMonth'] as const) {
    const v = sp[k]
    if (v !== undefined && !isBlank(v) && isBlank(same[k])) { (same as unknown as Record<string, unknown>)[k] = v; changed = true }
  }
  if (sp.plan && same.plan === '일시불' && sp.plan !== '일시불' && isBlank(same.months)) { same.plan = sp.plan; changed = true }
  if (changed) r.filled.push(path)
  else if (sp.paid !== undefined && sp.paid !== same.paid) r.kept.push(path)
}
