/**
 * 입력 검증 (순수 함수). UI는 결과만 보여 준다.
 * - error: 저장을 막는다 (필수 값 누락, 형식 오류)
 * - warning: 저장은 되지만 알려 준다 (범위·맥락)
 * 기존에 저장된 값이 규칙에 안 맞아도 값을 바꾸거나 지우지 않고 표시만 한다.
 */
import { monthOf } from './months'
import type { BudgetItem, Payment, WonOrBlank } from './types'

export interface Check<T> {
  value: T
  error?: string
  warning?: string
}

/** 이 금액을 넘으면 경고 (100억 원) */
export const MONEY_WARN_LIMIT = 10_000_000_000
/** 이 금액을 넘으면 오류 (1조 원) — 그 위로는 숫자 정밀도를 잃을 수 있어 저장하지 않는다 */
export const MONEY_MAX = 1_000_000_000_000

/** 쉼표가 들어간 숫자는 3자리마다 쉼표여야 한다 ('1,234' 가능, '1,2,3'·',100'·'12,34' 불가) */
export function hasBadCommas(text: string): boolean {
  const tokens = text.replace(/\s/g, '').match(/[\d,]*,[\d,]*/g) ?? []
  return tokens.some((tok) => !/^\d{1,3}(,\d{3})+$/.test(tok))
}
export const MONEY_HELP = '숫자와 만·억 단위로 입력해요 (예: 1500만, 2억 5천만)'

const NUM = String.raw`\d+(?:\.\d+)?`

/** "1천5백" · "1500" · "2.5" · "5천" → 숫자 (형식이 아니면 null) */
function parseSmall(s: string): number | null {
  if (s === '') return null
  const m = s.match(new RegExp(`^(?:(${NUM})천)?(?:(${NUM})백)?(${NUM})?$`))
  if (!m || !(m[1] || m[2] || m[3])) return null
  return Number(m[1] ?? 0) * 1000 + Number(m[2] ?? 0) * 100 + Number(m[3] ?? 0)
}

/**
 * 한국어 금액 → 원. 쉼표·공백·'원'·'₩'은 무시한다.
 * "1,500만" → 15,000,000 · "2억 5천만" → 250,000,000 · "2억5천" → 250,000,000(억 뒤 천은 천만) · "5만 5천" → 55,000
 * 형식이 아니면 null.
 */
export function parseKoreanWon(raw: string): number | null {
  let s = raw.replace(/[,\s원₩]/g, '')
  if (s === '') return null
  let eok = 0, man = 0
  let hadEok = false
  const e = s.match(/^(.*?)억(.*)$/)
  if (e) {
    const v = parseSmall(e[1])
    if (v === null) return null
    eok = v; hadEok = true; s = e[2]
  }
  const m = s.match(/^(.*?)만(.*)$/)
  if (m) {
    const v = parseSmall(m[1])
    if (v === null) return null
    man = v; s = m[2]
  } else if (hadEok && /[천백]/.test(s)) {
    // "2억5천" → 2억 5천만
    const v = parseSmall(s)
    if (v === null) return null
    man = v; s = ''
  }
  let rest = 0
  if (s !== '') {
    const v = parseSmall(s)
    if (v === null) return null
    rest = v
  }
  return eok * 1e8 + man * 1e4 + rest
}

/** 금액 칸 검증 */
export function checkMoney(text: string, opt: { required?: boolean } = {}): Check<WonOrBlank> {
  const t = text.trim()
  if (t === '') return opt.required ? { value: '', error: '금액을 입력해 주세요' } : { value: '' }
  if (/^[-−]/.test(t) || /[-−]\d/.test(t)) return { value: '', error: '0원 이상만 입력할 수 있어요' }
  if (hasBadCommas(t)) return { value: '', error: '쉼표는 세 자리마다 넣어 주세요 (예: 1,234,000)' }
  const compact = t.replace(/[,\s원₩]/g, '')
  if (/^\d*\.\d+$/.test(compact)) return { value: '', error: '원 단위 정수로 입력해 주세요 (소수점 없이)' }
  const n = parseKoreanWon(t)
  if (n === null) return { value: '', error: MONEY_HELP }
  if (n > MONEY_MAX) return { value: '', error: '1조 원 이하로 입력해 주세요' }
  if (!Number.isInteger(Math.round(n * 1e6) / 1e6)) return { value: '', error: '1원 아래 단위는 입력할 수 없어요' }
  const value = Math.round(n)
  if (value > MONEY_WARN_LIMIT) return { value, warning: '100억 원이 넘어요. 금액을 다시 확인해 주세요' }
  return { value }
}

/** 정수 칸 검증 (하객 수·개월 수·비율). 범위를 벗어나면 경고만 */
export function checkInt(text: string, opt: { min?: number; max?: number; unit?: string; required?: boolean; label?: string } = {}): Check<number | ''> {
  if (hasBadCommas(text.trim())) return { value: '', error: '쉼표는 세 자리마다 넣어 주세요' }
  const t = text.trim().replace(/,/g, '')
  const unit = opt.unit ?? ''
  if (t === '') return opt.required ? { value: '', error: `${opt.label ?? '값'}을 입력해 주세요` } : { value: '' }
  if (/^[-−]/.test(t)) return { value: '', error: '0 이상만 입력할 수 있어요' }
  if (/^\d+\.\d*$/.test(t)) return { value: '', error: '정수로 입력해 주세요' }
  if (!/^\d+$/.test(t)) return { value: '', error: '숫자만 입력해 주세요' }
  const value = Number(t)
  if ((opt.min !== undefined && value < opt.min) || (opt.max !== undefined && value > opt.max)) {
    return { value, warning: `보통 ${opt.min ?? 0}~${opt.max ?? '∞'}${unit} 사이예요. 맞는지 확인해 주세요` }
  }
  return { value }
}

/** 소수 허용 숫자 (연이율 등, 소수 둘째 자리까지) */
export function checkDecimal(text: string, opt: { min?: number; max?: number; unit?: string } = {}): Check<number | ''> {
  const t = text.trim()
  if (t === '') return { value: '' }
  if (/^[-−]/.test(t)) return { value: '', error: '0 이상만 입력할 수 있어요' }
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return { value: '', error: '숫자로 입력해 주세요 (소수 둘째 자리까지)' }
  const value = Number(t)
  if ((opt.min !== undefined && value < opt.min) || (opt.max !== undefined && value > opt.max)) {
    return { value, warning: `보통 ${opt.min ?? 0}~${opt.max ?? '∞'}${opt.unit ?? ''} 사이예요. 맞는지 확인해 주세요` }
  }
  return { value }
}

export const RANGES = {
  installmentMonths: { min: 2, max: 36, unit: '개월' },
  savingMonths: { min: 1, max: 60, unit: '개월' },
  guests: { min: 1, max: 2000, unit: '명' },
  percent: { min: 0, max: 100, unit: '%' },
} as const

const isRealDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/** 날짜(YYYY-MM-DD) 형식 검증 + 이상한 연도 경고 */
export function checkDate(text: string, opt: { required?: boolean } = {}): Check<string> {
  const t = text.trim()
  if (t === '') return opt.required ? { value: '', error: '날짜를 입력해 주세요' } : { value: '' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || !isRealDate(t)) return { value: '', error: '날짜 형식이 올바르지 않아요 (예: 2027-09-11)' }
  const y = Number(t.slice(0, 4))
  if (y < 2020 || y > 2035) return { value: t, warning: '연도를 확인해 주세요' }
  return { value: t }
}

/** 월(YYYY-MM) 형식 검증 */
export function checkMonth(text: string): Check<string> {
  const t = text.trim()
  if (t === '') return { value: '' }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(t)) return { value: '', error: '월 형식이 올바르지 않아요 (예: 2027-01)' }
  return { value: t }
}

/** 텍스트: 앞뒤 공백 정리, 필수, 길이 제한 */
export function checkText(text: string, opt: { required?: boolean; max?: number; label?: string } = {}): Check<string> {
  const value = text.replace(/\s+/g, ' ').trim()
  const max = opt.max ?? 60
  if (opt.required && value === '') return { value, error: `${opt.label ?? '이름'}을 입력해 주세요` }
  if (value.length > max) return { value, error: `${max}자 이내로 입력해 주세요 (지금 ${value.length}자)` }
  return { value }
}

export type Issues = Record<string, { error?: string; warning?: string }>

const put = (o: Issues, k: string, v: { error?: string; warning?: string }) => {
  o[k] = { ...o[k], ...v }
}

/** 결제 한 건의 맥락 검증 (날짜·할부) */
export function paymentIssues(p: Payment, today: string): Issues {
  const o: Issues = {}
  if (p.amount === '' || p.amount == null) put(o, 'amount', { warning: '금액이 비어 있어요' })
  for (const k of ['dueDate', 'paidDate'] as const) {
    const c = checkDate(p[k] ?? '')
    if (c.error) put(o, k, { error: c.error })
    else if (c.warning) put(o, k, { warning: c.warning })
  }
  if (p.paid && p.paidDate && p.paidDate > today && !o.paidDate) put(o, 'paidDate', { warning: '실제 결제일이 오늘보다 뒤예요' })
  if (!p.paid && p.dueDate && p.dueDate < today && !o.dueDate) put(o, 'dueDate', { warning: '예정일이 지났어요. 냈다면 결제 완료로 표시해 주세요' })
  if (p.plan === '할부') {
    if (p.months === '' || p.months == null) put(o, 'months', { error: '할부 개월 수를 입력해 주세요' })
    else {
      const c = checkInt(String(p.months), RANGES.installmentMonths)
      if (c.warning) put(o, 'months', { warning: c.warning })
    }
    const base = monthOf(p.paid ? p.paidDate || p.dueDate : p.dueDate)
    if (p.firstMonth) {
      const c = checkMonth(p.firstMonth)
      if (c.error) put(o, 'firstMonth', { error: c.error })
      else if (base && p.firstMonth < base) put(o, 'firstMonth', { warning: '첫 납부월이 결제일보다 앞서요' })
    }
  }
  return o
}

/** 예산 항목 저장 전 검증: 오류가 있으면 저장을 막는다 */
export function itemIssues(item: BudgetItem, today: string): { fields: Issues; payments: Record<string, Issues>; errors: string[]; warnings: string[] } {
  const fields: Issues = {}
  const name = checkText(item.name, { required: true, max: 40, label: '항목명' })
  if (name.error) put(fields, 'name', { error: name.error })
  const notes = checkText(item.notes ?? '', { max: 200, label: '메모' })
  if (notes.error) put(fields, 'notes', { error: notes.error })
  const payments: Record<string, Issues> = {}
  for (const p of item.payments) payments[p.id] = paymentIssues(p, today)
  const base = item.contract !== '' ? Number(item.contract) : item.estimate !== '' ? Number(item.estimate) : item.target !== '' ? Number(item.target) : 0
  const paid = item.payments.filter((p) => p.paid).reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const scheduled = item.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  if (base > 0 && paid > base) put(fields, 'contract', { warning: '결제 완료 금액이 항목 금액보다 커요' })
  else if (base > 0 && scheduled > base) put(fields, 'contract', { warning: '결제 일정 합계가 항목 금액보다 커요' })
  const all = [fields, ...Object.values(payments)].flatMap((o) => Object.values(o))
  return {
    fields, payments,
    errors: all.map((x) => x.error).filter((x): x is string => !!x),
    warnings: all.map((x) => x.warning).filter((x): x is string => !!x),
  }
}
