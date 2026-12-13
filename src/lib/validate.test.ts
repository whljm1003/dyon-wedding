import { describe, expect, it } from 'vitest'
import { item, pay } from './finance/testkit'
import { checkDate, checkDecimal, checkInt, checkMoney, checkMonth, checkText, itemIssues, parseKoreanWon, paymentIssues, RANGES } from './validate'

describe('금액 입력 (숫자·한글 단위)', () => {
  it.each([
    ['1300만', 13_000_000],
    ['1,300만', 13_000_000],
    ['1,300만 원', 13_000_000],
    ['2억 5천만', 250_000_000],
    ['2억5천', 250_000_000],
    ['1억 2000만', 120_000_000],
    ['70만원', 700_000],
    ['5만 5천', 55_000],
    ['1.5억', 150_000_000],
    ['4천만', 40_000_000],
    ['₩12,345,678', 12_345_678],
    ['1,234', 1_234],
    ['0', 0],
  ])('%s → %d원', (t, v) => {
    expect(checkMoney(t)).toEqual({ value: v })
  })

  it.each([
    ['오십만', '숫자와 만·억'],
    ['abc', '숫자와 만·억'],
    ['15만원정도', '숫자와 만·억'],
    ['12.5', '소수점'],
    ['-5000', '0원 이상'],
    ['억', '숫자와 만·억'],
    ['1.23456만', '1원 아래'],
    ['1,2,3', '쉼표'],
    [',100', '쉼표'],
    ['12,34만', '쉼표'],
    ['1,0000', '쉼표'],
    ['10001억', '1조'],
    ['12345678901234567890', '1조'],
  ])('%s → 오류', (t, msg) => {
    const c = checkMoney(t)
    expect(c.value).toBe('')
    expect(c.error).toContain(msg)
  })

  it('빈 값은 필수일 때만 오류', () => {
    expect(checkMoney('')).toEqual({ value: '' })
    expect(checkMoney('  ', { required: true }).error).toBeTruthy()
  })

  it('100억 초과는 경고 (저장은 됨)', () => {
    const c = checkMoney('150억')
    expect(c.value).toBe(15_000_000_000)
    expect(c.error).toBeUndefined()
    expect(c.warning).toContain('100억')
  })

  it('1조 원까지는 저장 가능, 넘으면 오류', () => {
    expect(checkMoney('10000억')).toEqual({ value: 1_000_000_000_000, warning: '100억 원이 넘어요. 금액을 다시 확인해 주세요' })
    expect(checkMoney('1000000000001').error).toContain('1조')
  })

  it('parseKoreanWon은 형식이 아니면 null', () => {
    expect(parseKoreanWon('만')).toBeNull()
    expect(parseKoreanWon('1만2만')).toBeNull()
  })
})

describe('정수·날짜·텍스트', () => {
  it('정수: 숫자만, 범위 밖은 경고', () => {
    expect(checkInt('200', RANGES.guests)).toEqual({ value: 200 })
    expect(checkInt('1,200', RANGES.guests)).toEqual({ value: 1200 })
    expect(checkInt('1,2', RANGES.guests).error).toBeTruthy()
    expect(checkInt('2.5').error).toBe('정수로 입력해 주세요')
    expect(checkInt('이백').error).toBe('숫자만 입력해 주세요')
    expect(checkInt('-3').error).toBeTruthy()
    const r = checkInt('48', RANGES.installmentMonths)
    expect(r.value).toBe(48)
    expect(r.warning).toContain('2~36개월')
    expect(checkInt('120', RANGES.percent).warning).toContain('0~100%')
    expect(checkInt('0', RANGES.savingMonths).warning).toBeTruthy()
  })
  it('소수 허용 숫자(연이율)', () => {
    expect(checkDecimal('5.5', { min: 0, max: 30 })).toEqual({ value: 5.5 })
    expect(checkDecimal('5.555').error).toBeTruthy()
    expect(checkDecimal('오').error).toBeTruthy()
    expect(checkDecimal('45', { min: 0, max: 30, unit: '%' }).warning).toBeTruthy()
  })
  it('날짜 형식과 실제 날짜', () => {
    expect(checkDate('2027-09-11')).toEqual({ value: '2027-09-11' })
    expect(checkDate('2027-02-30').error).toBeTruthy()
    expect(checkDate('2027/09/11').error).toBeTruthy()
    expect(checkDate('2099-01-01').warning).toBeTruthy()
    expect(checkMonth('2027-13').error).toBeTruthy()
    expect(checkMonth('2027-01')).toEqual({ value: '2027-01' })
  })
  it('텍스트: 공백 정리, 필수, 길이', () => {
    expect(checkText('  웨딩   링 ')).toEqual({ value: '웨딩 링' })
    expect(checkText('   ', { required: true, label: '항목명' }).error).toBe('항목명을 입력해 주세요')
    expect(checkText('가'.repeat(41), { max: 40 }).error).toContain('40자')
  })
})

describe('결제·항목 맥락 검증', () => {
  const today = '2027-03-10'
  it('실제 결제일이 미래면 경고', () => {
    expect(paymentIssues(pay({ amount: 1, paid: true, paidDate: '2027-04-01' }), today).paidDate?.warning).toContain('오늘보다 뒤')
  })
  it('기한 지난 미결제는 경고', () => {
    expect(paymentIssues(pay({ amount: 1, dueDate: '2027-03-01' }), today).dueDate?.warning).toContain('지났어요')
  })
  it('할부: 개월 수 필수(오류), 범위 밖·첫 납부월이 결제일보다 앞서면 경고', () => {
    expect(paymentIssues(pay({ amount: 1, plan: '할부', months: '' }), today).months?.error).toBeTruthy()
    expect(paymentIssues(pay({ amount: 1, plan: '할부', months: 48 }), today).months?.warning).toBeTruthy()
    const o = paymentIssues(pay({ amount: 1, plan: '할부', months: 10, dueDate: '2027-05-01', firstMonth: '2027-04' }), today)
    expect(o.firstMonth?.warning).toContain('앞서요')
  })
  it('항목명 없으면 저장 막음, 결제 합계 초과는 경고', () => {
    const r = itemIssues(item('a', { name: ' ' }), today)
    expect(r.errors).toContain('항목명을 입력해 주세요')
    const w = itemIssues(item('b', { name: '웨딩링', contract: 100, payments: [pay({ amount: 150, paid: true })] }), today)
    expect(w.errors).toEqual([])
    expect(w.warnings).toContain('결제 완료 금액이 항목 금액보다 커요')
  })
})
