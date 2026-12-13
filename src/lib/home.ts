import { blankPayment } from './budgetMigrate'
import { isBlank, won } from './money'
import type { BudgetItem, HomeFund, Payer, PlannerData } from './types'

/**
 * 신혼집 전세 자기부담금을 예산에 결제 일정으로 넣는다(오너 결정 2026-12-11).
 * - 보증금 = 자기부담 + 대출. 대출은 총 필요한 돈에 넣지 않는다.
 * - 대출 승인 금액이 모자라면(보증금 − 대출 − 자기부담 > 0) 그 부족분도 집 항목에 더한다.
 * - 계약금은 자기 돈에서 먼저, 나머지는 잔금에서 낸다고 본다.
 */
export const HOME_CATEGORY = 'c-home'
export const HOME_ITEM = 'i-home-own'
const PAY_CONTRACT = 'pay-home-contract'
const PAY_BALANCE = 'pay-home-balance'

export const LOAN_STEPS = ['예상', '상담·심사 중', '승인', '실행'] as const
/** 예전 상태 값을 새 단계로 읽기 (저장 값은 사용자가 고를 때만 바뀜) */
export function loanStep(status: string): string {
  if (!status || status === '신청 예정') return '예상'
  if (status === '신청') return '상담·심사 중'
  if (status === '실행 완료') return '실행'
  return status
}

export function homePlan(h: HomeFund) {
  const deposit = won(h.deposit)
  const loan = !isBlank(h.loanExecuted) && won(h.loanExecuted) > 0 ? won(h.loanExecuted) : won(h.loanExpected)
  const own = won(h.ownShare)
  const short = Math.max(0, deposit - loan - own)
  const need = own + short
  const contract = isBlank(h.contractAmount) ? 0 : won(h.contractAmount)
  const balance = isBlank(h.balanceAmount) ? Math.max(0, deposit - contract) : won(h.balanceAmount)
  const contractSelf = Math.min(contract, need)
  return { deposit, loan, own, short, need, contract, balance, contractSelf, balanceSelf: need - contractSelf, holder: (h.ownShareHolder ?? 'groom') as Payer, ready: !!h.ownShareReady }
}

export const homeItem = (d: Pick<PlannerData, 'budget'>): BudgetItem | undefined => d.budget.items.find((i) => i.linked === 'homeOwnShare')

/** 신혼집 정보가 바뀌면 예산의 집 항목(대분류·항목·결제 일정)을 맞춘다. 낸 결제의 완료 여부·날짜는 그대로 둔다 */
export function syncHomeItem(d: PlannerData) {
  const p = homePlan(d.homeFund)
  let item = homeItem(d)
  if (!item && p.need <= 0) return
  if (!d.budget.categories.some((c) => c.id === HOME_CATEGORY)) {
    const order = Math.max(0, ...d.budget.categories.filter((c) => c.order < 900).map((c) => c.order)) + 1
    d.budget.categories.push({ id: HOME_CATEGORY, name: '신혼집 전세(자기부담)', order, saving: '', base: '', adjusted: '', policy: '', detailLater: false, notes: '전세보증금 중 대출이 아닌 부분. 신혼집 화면에서 관리해요.' })
  }
  if (!item) {
    item = {
      id: HOME_ITEM, categoryId: HOME_CATEGORY, name: '전세 자기부담금', order: 0, target: '', estimate: '', contract: '', confirmed: true,
      undecided: false, coveredByVenue: false, vendorId: '', payments: [], status: '', notes: '', linked: 'homeOwnShare',
    }
    d.budget.items.push(item)
  }
  item.target = p.need
  item.contract = p.need
  const keep = (id: string) => item!.payments.find((x) => x.id === id)
  const pays = []
  const h = d.homeFund
  if (p.contractSelf > 0 && (h.contractDate || !isBlank(h.contractAmount))) {
    const old = keep(PAY_CONTRACT)
    pays.push(blankPayment({ ...old, id: PAY_CONTRACT, kind: '계약금', amount: p.contractSelf, dueDate: h.contractDate ?? '', paidBy: old?.paidBy ?? p.holder }))
  }
  if (p.balanceSelf > 0 && (h.balanceDate || pays.length)) {
    const old = keep(PAY_BALANCE)
    pays.push(blankPayment({ ...old, id: PAY_BALANCE, kind: '잔금', amount: p.balanceSelf, dueDate: h.balanceDate ?? '', paidBy: old?.paidBy ?? p.holder }))
  }
  // 집 결제 외에 사용자가 직접 넣은 결제는 지우지 않는다
  item.payments = [...pays, ...item.payments.filter((x) => x.id !== PAY_CONTRACT && x.id !== PAY_BALANCE)]
}
