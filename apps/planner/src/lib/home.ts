import { blankPayment } from './budgetMigrate'
import { isBlank, won } from './money'
import type { BudgetItem, HomeCheck, HomeCheckGroup, HomeFund, HomeTopic, Payer, PlannerData } from './types'

/**
 * 신혼집 전세 자기부담금을 예산에 결제 일정으로 넣는다(오너 결정 2026-12-11).
 * - 보증금 = 자기부담 + 대출. 대출은 총 필요한 돈에 넣지 않는다.
 * - 대출 승인 금액이 모자라면(보증금 − 대출 − 자기부담 > 0) 그 부족분도 집 항목에 더한다.
 * - 계약금은 자기 돈에서 먼저, 나머지는 잔금에서 낸다고 본다.
 */
export const HOME_CATEGORY = 'c-home'
export const HOME_ITEM = 'i-home-own'
export const PAY_CONTRACT = 'pay-home-contract'
export const PAY_BALANCE = 'pay-home-balance'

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

// ── 신혼집에 비용: 신혼집 화면에서 직접 추가하는 예산 항목 (예산의 신혼집 대분류 세부 항목) ──
/** 신혼집에 비용이 들어가는 예산 대분류 */
export const HOME_COST_CATEGORY = 'c-move'
export const HOME_COST_PAYMENT = 'pay-home-cost'

export interface HomeCostDraft { name: string; amount: number; payer?: Payer; date?: string }

/** 항목 하나 추가: 목표 금액 = 예상 금액, 결제일이 있으면 아직 안 낸 결제 일정 하나(대시보드·체크리스트 쓸 돈에 나옴) */
export function addHomeCost(d: PlannerData, x: HomeCostDraft, id: string): BudgetItem {
  const item: BudgetItem = {
    id, categoryId: HOME_COST_CATEGORY, name: x.name, order: Math.max(0, ...d.budget.items.map((i) => i.order)) + 1,
    target: x.amount, estimate: '', contract: '', confirmed: false, undecided: false, coveredByVenue: false, vendorId: '',
    payments: [], status: '미확인', notes: '', homeCost: true,
  }
  setHomeCostPayment(item, x)
  d.budget.items.push(item)
  return item
}

/** 이름·금액·낸 사람·결제일 고치기 (이미 낸 결제는 완료 여부를 그대로 둔다) */
export function updateHomeCost(d: PlannerData, id: string, x: HomeCostDraft) {
  const item = d.budget.items.find((i) => i.id === id)
  if (!item) return
  item.name = x.name
  item.target = x.amount
  setHomeCostPayment(item, x)
}

function setHomeCostPayment(item: BudgetItem, x: HomeCostDraft) {
  const old = item.payments.find((p) => p.id === HOME_COST_PAYMENT)
  const rest = item.payments.filter((p) => p.id !== HOME_COST_PAYMENT)
  // 결제일이 없어도 낸 사람·금액을 가진 '날짜 미정' 결제로 둔다(낸 사람이 사라지지 않게)
  item.payments = [blankPayment({ ...old, id: HOME_COST_PAYMENT, kind: old?.kind ?? '기타', amount: x.amount, dueDate: x.date ?? (old?.paid ? old.dueDate : ''), paidBy: x.payer ?? old?.paidBy }), ...rest]
}

/** 지우기: 되돌리기용으로 지운 항목과 자리를 돌려준다 */
export function removeHomeCost(d: PlannerData, id: string): { item: BudgetItem; index: number } | null {
  const index = d.budget.items.findIndex((i) => i.id === id)
  if (index < 0) return null
  const [item] = d.budget.items.splice(index, 1)
  return { item, index }
}

// ── 신혼집 체크리스트 묶음 ──
export const DEFAULT_CHECK_GROUPS: HomeCheckGroup[] = [
  { id: 'contract', name: '계약서 쓸 때', builtin: true },
  { id: 'balance', name: '잔금 치를 때', builtin: true },
  { id: 'loan', name: '전세대출', builtin: true },
]
/** 묶음 목록(새 필드가 없으면 기본 3개) */
export const homeCheckGroups = (d: Pick<PlannerData, 'homeCheckGroups'>): HomeCheckGroup[] => d.homeCheckGroups?.length ? d.homeCheckGroups : DEFAULT_CHECK_GROUPS

/** 묶음 추가: 빈 체크리스트 */
export function addCheckGroup(d: PlannerData, name: string, id: string, homeTopic?: HomeTopic) {
  d.homeCheckGroups = [...homeCheckGroups(d).map((g) => ({ ...g })), { id, name, ...(homeTopic ? { homeTopic } : {}) }]
}
/** 묶음 이름 고치기 (기본 묶음도 이름은 고칠 수 있음) */
export function renameCheckGroup(d: PlannerData, id: string, name: string) {
  d.homeCheckGroups = homeCheckGroups(d).map((g) => (g.id === id ? { ...g, name } : { ...g }))
}
/** 직접 만든 묶음만 지우기(그 묶음의 항목도 함께). 되돌리기용으로 지운 것을 돌려준다 */
export function removeCheckGroup(d: PlannerData, id: string): { group: HomeCheckGroup; index: number; checks: HomeCheck[] } | null {
  const groups = homeCheckGroups(d)
  const index = groups.findIndex((g) => g.id === id)
  if (index < 0 || groups[index].builtin) return null
  const checks = d.homeChecks.filter((c) => c.stage === id)
  d.homeCheckGroups = groups.filter((g) => g.id !== id).map((g) => ({ ...g }))
  d.homeChecks = d.homeChecks.filter((c) => c.stage !== id)
  return { group: groups[index], index, checks }
}
