/** 테스트 전용 데이터 빌더 (앱 코드에서 쓰지 않음). 금액은 오너 실제 수치가 아닌 임의 값 */
import type { BudgetCategory, BudgetData, BudgetItem, FinanceData, Payment } from '../types'

export const cat = (id: string, p: Partial<BudgetCategory> = {}): BudgetCategory => ({
  id, name: id, order: 0, saving: '', base: '', adjusted: '', policy: '', detailLater: false, notes: '', ...p,
})

export const item = (id: string, p: Partial<BudgetItem> = {}): BudgetItem => ({
  id, categoryId: 'c1', name: id, order: 0, target: '', estimate: '', contract: '',
  confirmed: false, undecided: false, coveredByVenue: false, vendorId: '', payments: [], status: '', notes: '', ...p,
})

export const pay = (p: Partial<Payment> = {}): Payment => ({
  id: 'p' + Math.random().toString(36).slice(2, 7), kind: '기타', amount: '', dueDate: '', paidDate: '', paid: false,
  method: '', plan: '일시불', months: '', firstMonth: '', notes: '', ...p,
})

export const budget = (items: BudgetItem[], categories: BudgetCategory[] = [cat('c1')], p: Partial<BudgetData> = {}): BudgetData => ({
  version: 1, targetTotal: '', benchmarks: [], categories, items, migratedFrom: [], migratedAt: '', ...p,
})

/** 예시 자금 계획: 보유 300만, 저축 60만+90만 × 6개월(2030-03~08), 하객 120 × 5만 × 80%, 한도 300만, 상환 2030-11부터 1인 75만 */
export const finance = (p: Partial<FinanceData> = {}): FinanceData => ({
  weddingDate: '2030-10-03',
  startCash: 3_000_000,
  startMonth: '2030-02',
  savingStart: '2030-03',
  savingMonths: 6,
  people: [
    { id: 'groom', label: '신랑', monthlyTarget: 600_000 },
    { id: 'bride', label: '신부', monthlyTarget: 900_000 },
  ],
  savings: [],
  gift: { guests: 120, perGuest: 50_000, ratioPct: 80, expectedDate: '2030-10-03', received: [] },
  credit: { limit: 3_000_000, loans: [] },
  repayment: { startMonth: '2030-11', goalMonth: '2031-03', monthlyByPerson: 750_000 },
  ...p,
})
