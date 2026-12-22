import { EntitySheet } from './EntitySheet'
import { DateInput, MoneyInput, MonthSelect, SelectBox, TextInput } from './form'
import { PayerPicker } from './PayerPicker'
import { KindPicker } from './TaskSheet'
import { blankPayment } from '../lib/budgetMigrate'
import { MONTHS, TASK_CATEGORIES } from '../lib/defaults'
import { uid } from '../lib/format'
import { HOME_CATEGORY } from '../lib/home'
import { fmtWon, isBlank, won } from '../lib/money'
import { monthOf, monthText, todayStr } from '../lib/months'
import { checkText } from '../lib/validate'
import type { Payer, PaymentKind, PlannerData, WonOrBlank } from '../lib/types'

export type AddKind = '쓸 돈' | '정할 일' | '할 일'
interface Draft { kind: AddKind; name: string; month: string; category: string; categoryId: string; itemId: string; payKind: PaymentKind; amount: WonOrBlank; date: string; payer: Payer }

const NEW_ITEM = '__new__'

/** 대시보드 '+ 추가': 쓸 돈(대분류의 결제 일정) / 정할 일 / 할 일(체크리스트) */
export function AddPlanSheet({ data, month, open, onOpenChange, update, toast, initialKind = '할 일', initialCategory, kinds = ['쓸 돈', '정할 일', '할 일'] }: {
  data: PlannerData; month: string; open: boolean; onOpenChange: (o: boolean) => void; initialKind?: AddKind
  /** 영역 화면에서 열면 그 영역 분류로 미리 선택 */
  initialCategory?: string
  kinds?: AddKind[]
  update: (fn: (d: PlannerData) => void) => void; toast: (s: string) => void
}) {
  const today = todayStr()
  const cats = data.budget.categories.filter((c) => c.id !== HOME_CATEGORY).sort((a, b) => a.order - b.order)
  const start: Draft = {
    kind: initialKind, name: '', month, category: initialCategory ?? TASK_CATEGORIES[0], categoryId: cats[0]?.id ?? '', itemId: NEW_ITEM, payKind: '계약금', amount: '',
    date: month === monthOf(today) ? today : `${month}-01`, payer: 'both',
  }
  const itemsOf = (cid: string) => data.budget.items.filter((i) => i.categoryId === cid)
  return (
    <EntitySheet<Draft> asDialog open={open} onOpenChange={onOpenChange} value={start} startInEdit view={null} title="추가하기"
      description={`${monthText(month)}에 ${kinds.join(' · ')}을 적어요`}
      validate={(d) => [
        (d.kind !== '쓸 돈' || d.itemId === NEW_ITEM) ? checkText(d.name, { required: true, max: 80, label: '이름' }).error : undefined,
        d.kind === '쓸 돈' && (isBlank(d.amount) || won(d.amount) === 0) ? '금액을 넣어 주세요' : undefined,
        d.kind === '쓸 돈' && !d.date ? '낼 날을 골라 주세요' : undefined,
      ].filter((x): x is string => !!x)}
      edit={(d, set, valid) => <>
        <KindPicker<AddKind> options={kinds} value={d.kind} onChange={(k) => set((x) => ({ ...x, kind: k }))} />
        {d.kind === '쓸 돈' ? <>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectBox label="대분류" value={d.categoryId} onChange={(v) => set((x) => ({ ...x, categoryId: v, itemId: NEW_ITEM }))} options={cats.map((c) => ({ value: c.id, label: c.name }))} />
            <SelectBox label="항목" value={d.itemId} onChange={(v) => set((x) => ({ ...x, itemId: v, payKind: v !== NEW_ITEM && data.budget.items.find((i) => i.id === v)?.payments.length ? '잔금' : '계약금' }))}
              options={[...itemsOf(d.categoryId).map((i) => ({ value: i.id, label: i.name })), { value: NEW_ITEM, label: '+ 새 항목' }]} />
          </div>
          {d.itemId === NEW_ITEM && <TextInput label="새 항목 이름" required max={80} placeholder="예: 본식 꽃 장식" value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyInput label="금액" value={d.amount} onChange={(v) => set((x) => ({ ...x, amount: v }))} onValidity={valid('a')} />
            <DateInput label="낼 날" value={d.date} onChange={(v) => set((x) => ({ ...x, date: v }))} />
            <SelectBox label="결제 구분" value={d.payKind} onChange={(v) => set((x) => ({ ...x, payKind: v as PaymentKind }))} options={['계약금', '중도금', '잔금', '기타']} />
          </div>
          <PayerPicker label="낼 사람" value={d.payer} onChange={(v) => set((x) => ({ ...x, payer: v }))} />
        </> : <>
          <TextInput label={d.kind} required max={80} placeholder={d.kind === '정할 일' ? '예: 본식 스냅 업체 고르기' : '예: 청첩장 문구 정리'} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <MonthSelect label="달" value={d.month} onChange={(v) => set((x) => ({ ...x, month: v }))} months={MONTHS} />
            <SelectBox label="분류" value={d.category} onChange={(v) => set((x) => ({ ...x, category: v }))} options={TASK_CATEGORIES} />
          </div>
        </>}
      </>}
      onSave={(d) => {
        const name = checkText(d.name, { max: 80 }).value
        if (d.kind === '쓸 돈') {
          const pay = blankPayment({ id: uid('p'), kind: d.payKind, amount: won(d.amount), dueDate: d.date, paidBy: d.payer })
          update((x) => {
            const it = d.itemId !== NEW_ITEM ? x.budget.items.find((i) => i.id === d.itemId) : undefined
            if (it) it.payments.push(pay)
            else x.budget.items.push({
              id: uid('i'), categoryId: d.categoryId, name, order: Math.max(0, ...x.budget.items.map((i) => i.order)) + 1, target: won(d.amount), estimate: '', contract: '',
              confirmed: false, undecided: false, coveredByVenue: false, vendorId: '', payments: [pay], status: '미확인', notes: '',
            })
          })
          toast(`${monthText(monthOf(d.date))} 쓸 돈 ${fmtWon(d.amount)}을 결제 일정에 넣었어요`)
        } else {
          update((x) => { x.tasks.push({ id: uid('t'), month: d.month, category: d.category, name, priority: '보통', status: '미확인', due: '', notes: '', kind: d.kind as '할 일' | '정할 일' }) })
          toast(`${monthText(d.month)} ${d.kind}을 추가했어요`)
        }
      }} />
  )
}
