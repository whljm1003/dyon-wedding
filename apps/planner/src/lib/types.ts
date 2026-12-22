export type Num = number | ''

/** 할 일 종류: 할 일 / 정할 일(결정 사항). 없으면 '할 일' */
export type TaskKind = '할 일' | '정할 일'
export interface Task {
  id: string; month: string; category: string; name: string; priority: string; status: string; due: string; notes: string
  /** 새 필드(2026-12-11): 없으면 '할 일' */
  kind?: TaskKind
  /** 정할 일을 '정했어요' 할 때 정한 내용 한 줄 */
  decision?: string
  /** 새 필드(2026-12-14): 신혼집 준비의 주제 탭. 없으면 분류·제목으로 정한다(areas.homeTopicOfTask) */
  homeTopic?: HomeTopic
}
/** 신혼집 준비 주제 탭: 계약 / 대출 / 가구·가전 / 이사·입주 */
export type HomeTopic = 'contract' | 'loan' | 'furniture' | 'move'
export interface WeddingItem { id: string; name: string; budget: Num; quote: Num; deposit: Num; balance: Num; due: string; status: string; notes: string }
export interface VenueItem { id: string; name: string; unit: Num; qty: Num; amount: Num; status: string; notes: string }
export interface HomeItem { id: string; name: string; budget: Num; actual: Num; due: string; status: string; notes: string }
/** 업체 계약 전 확인 한 항목(새 필드 2026-12-14) */
export interface VendorCheck { id: string; text: string; done: boolean }
export interface Vendor {
  id: string; category: string; name: string; contact: string; quote: Num; deposit: Num; balance: Num; due: string; status: string; notes: string
  /** 새 선택 필드(2026-12-14): 이 업체의 계약 전 확인. 없으면 틀(예전 '업체 계약 전 확인' 4개)을 미체크로 보여 주고, 처음 바꿀 때 저장 */
  checklist?: VendorCheck[]
}
export interface TripTask { id: string; name: string; notes: string; done: boolean }

// ── 예산·자금 (새 필드) ─────────────────────────────────────────
/** 원 단위 정수 */
export type Won = number
/** 원 단위 정수 또는 미입력('') */
export type WonOrBlank = Won | ''

export type CategoryPolicy = '확정' | '조정 가능' | '목표 확정' | ''

export interface BudgetCategory {
  id: string
  name: string
  order: number
  /** 절약형 예산 */
  saving: WonOrBlank
  /** 기존 예산 */
  base: WonOrBlank
  /** 조정(운영) 예산 — 사용자가 직접 수정 */
  adjusted: WonOrBlank
  policy: CategoryPolicy
  /** 세부 항목은 추후 결정 */
  detailLater: boolean
  notes: string
}

export type PaymentKind = '계약금' | '중도금' | '잔금' | '기타'
export type PaymentMethod = '계좌이체' | '카드' | '현금' | '기타' | ''
export type PaymentPlan = '일시불' | '할부'

export interface Payment {
  /** 항목 안에서 구분하는 결제명 (예: 항공권) */
  label?: string
  id: string
  kind: PaymentKind
  /** 결제 총액 (할부여도 총액) */
  amount: WonOrBlank
  /** 결제 예정일 YYYY-MM-DD ('' = 미정) */
  dueDate: string
  /** 실제 결제일 */
  paidDate: string
  paid: boolean
  method: PaymentMethod
  plan: PaymentPlan
  /** 할부 개월 수 */
  months: number | ''
  /** 첫 할부 납부월 YYYY-MM ('' = 결제월) */
  firstMonth: string
  /** 기존 데이터에서 옮겨 와서 완료 여부를 아직 확인하지 않음 */
  needsCheck?: boolean
  /** 새 필드(2026-12-11): 낸 사람. 없으면 '같이'(반반) */
  paidBy?: Payer
  notes: string
}

/** 낸 사람: 신랑 / 신부 / 같이(반반) */
export type Payer = 'groom' | 'bride' | 'both'

export interface BudgetItem {
  id: string
  categoryId: string
  name: string
  order: number
  /** 목표 금액 */
  target: WonOrBlank
  /** 예상 비용·견적 */
  estimate: WonOrBlank
  /** 실제 계약 금액 — 자동 처리로 덮어쓰지 않음 */
  contract: WonOrBlank
  confirmed: boolean
  /** 미정 (생략 확정 아님) */
  undecided: boolean
  /** 본식 계약에 포함 → 합계에서 제외 */
  coveredByVenue: boolean
  vendorId: string
  payments: Payment[]
  status: string
  notes: string
  /** 기존 wedding/home 항목에서 옮겨 온 원본 id */
  legacyId?: string
  /** 옮겨 온 값이라 확인이 필요함 */
  needsCheck?: boolean
  /** 새 필드(2026-12-11): 다른 화면이 관리하는 항목 — 'homeOwnShare' = 신혼집 전세 자기부담금 */
  linked?: 'homeOwnShare' | 'guestExtra'
  /** 새 필드(2026-12-13): 신혼집 화면에서 직접 추가한 '신혼집에 비용' 항목 */
  homeCost?: boolean
  /** 새 필드(2026-12-14): 신혼집 준비 주제 탭. 없으면 대분류·항목으로 정한다 */
  homeTopic?: HomeTopic
}

export interface MigrationRecord { source: 'wedding' | 'home'; legacyId: string; legacyName: string; itemId: string | null; carried: string[] }

export interface BudgetData {
  /** 전세 납부 일정은 유지하고 결혼 비용·현금에서 제외 */
  separateDeposit?: boolean
  version: 1
  /** 전체 목표 예산 */
  targetTotal: WonOrBlank
  /** 예산 운영 기준선 */
  benchmarks: { label: string; amount: Won }[]
  categories: BudgetCategory[]
  items: BudgetItem[]
  /** 새 필드(2026-12-11): 예식장 계약 인원. 하객 수(축의금 예상 인원)와의 차이만큼 '하객 추가분' 항목을 따로 계산 */
  venueGuests?: number | ''
  migratedFrom: MigrationRecord[]
  migratedAt: string
}

export interface Person { id: 'groom' | 'bride'; label: string; monthlyTarget: WonOrBlank }
export interface SavingRecord { month: string; personId: string; target?: WonOrBlank; actual: WonOrBlank }
export interface MoneyEvent { id: string; date: string; amount: WonOrBlank; notes: string }
export interface Loan { id: string; name: string; principal: WonOrBlank; ratePct: number | ''; executedDate: string; repayments: MoneyEvent[]; notes: string }

export interface FinanceData {
  weddingDate: string
  /** 현재 부부 합산 보유 자금 (기준월 말 잔액) */
  startCash: WonOrBlank
  startMonth: string
  savingStart: string
  savingMonths: number | ''
  people: Person[]
  savings: SavingRecord[]
  gift: { guests: number | ''; perGuest: WonOrBlank; ratioPct: number | ''; expectedDate: string; received: MoneyEvent[] }
  credit: { limit: WonOrBlank; loans: Loan[] }
  repayment: { startMonth: string; goalMonth: string; monthlyByPerson: WonOrBlank }
  /** 새 필드(2026-12-11): 신랑·신부가 처음 가진 돈. 둘 다 비면 startCash(합계)를 쓴다. 넣으면 startCash = 두 칸의 합 */
  startCashByPerson?: { groom: WonOrBlank; bride: WonOrBlank }
  /** 새 필드: 더 모을 돈을 나누는 신랑 몫(%) — 없으면 50 */
  groomSharePct?: number
}

export interface HomeFund {
  deposit: WonOrBlank
  ownShare: WonOrBlank
  loanExpected: WonOrBlank
  loanExecuted: WonOrBlank
  contractStatus: string
  loanStatus: string
  moveIn: string
  notes: string
  /** 예산으로 옮긴 기존 home 행 id → 예산 항목 id (원본 행은 그대로 둠) */
  movedRows: Record<string, string>
  /** 새 필드(2026-12-11): 주소, 계약금·잔금 금액과 날짜 (잔금 미입력 = 보증금 − 계약금) */
  address?: string
  contractAmount?: WonOrBlank
  contractDate?: string
  balanceAmount?: WonOrBlank
  balanceDate?: string
  /** 새 필드: 자기부담금을 누가 가졌는지, 이미 마련했는지(마련했으면 그 사람의 '신혼집용' 가진 돈) */
  ownShareHolder?: Payer
  ownShareReady?: boolean
}

/** 신혼집 체크리스트 한 줄 (계약서 쓸 때 / 잔금 치를 때) */
/** 신혼집 체크리스트 한 줄. stage = 묶음 id (기본 'contract' | 'balance' | 'loan', 직접 만든 묶음은 그 id) */
export interface HomeCheck { id: string; stage: string; name: string; done: boolean }
/** 신혼집 체크리스트 묶음 (새 필드 2026-12-13): 기본 3개는 이름만 고침, 직접 만든 묶음은 고치기·지우기 */
export interface HomeCheckGroup { id: string; name: string; builtin?: boolean; /** 새 필드(2026-12-14): 주제 탭 */ homeTopic?: HomeTopic }

/** 신혼여행 여행지 후보 */
export interface TripCandidate { id: string; name: string; notes: string; cost: WonOrBlank; pros: string }
/** 신혼여행 계획: 후보·확정지·기간 (예산은 예산의 '신혼여행' 대분류를 그대로 씀) */
export interface TripPlan {
  candidates: TripCandidate[]; chosenId: string; departDate: string; returnDate: string
  /** 새 필드(2026-12-11): 여행지를 언제까지 정할지 */
  decideBy?: string
}

export interface PlannerData {
  baseTasksInitialized?: boolean
  target: number
  tasks: Task[]
  wedding: WeddingItem[]
  venue: VenueItem[]
  home: HomeItem[]
  vendors: Vendor[]
  safety: string[]
  checks: string[]
  safeDone: (boolean | null)[]
  checkDone: (boolean | null)[]
  /** 이전 문서 호환용. 불러올 때 tasks로 옮기고 비운다. */
  tripTasks: TripTask[]
  budget: BudgetData
  finance: FinanceData
  homeFund: HomeFund
  trip: TripPlan
  /** 새 필드(2026-12-11): 신혼집 체크리스트 (없으면 기본 항목으로 만든다) */
  homeChecks: HomeCheck[]
  /** 새 필드(2026-12-13): 신혼집 체크리스트 묶음 이름·순서 (없으면 기본 3개) */
  homeCheckGroups?: HomeCheckGroup[]
}

/** 화면: 메뉴 4개(대시보드·결혼식 준비·신혼여행 준비·신혼집 준비) + 대시보드에서 여는 자금 현황 */
export type ViewKey = 'overview' | 'wedding' | 'honeymoon' | 'home' | 'money'
