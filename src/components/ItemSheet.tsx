import { AlertCircle, Check, CheckCircle2, Plus, Trash2 } from 'lucide-react'
import { useContext, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { blankPayment } from '../lib/budgetMigrate'
import { formatKoDate, formatKoMonth } from '../lib/dates'
import { VENDOR_CATEGORIES } from '../lib/defaults'
import { itemAmounts } from '../lib/finance/budget'
import { installmentProgress, installmentSchedule, isInstallment, paymentDate } from '../lib/finance/payments'
import { uid } from '../lib/format'
import { fmtWon, isBlank, won } from '../lib/money'
import { monthOf, todayStr } from '../lib/months'
import { checkText, itemIssues, RANGES } from '../lib/validate'
import type { BudgetCategory, BudgetItem, Payment, PaymentKind, PaymentMethod, PaymentPlan, PlannerData, Vendor } from '../lib/types'
import { Callout, setPaymentPaid } from './common'
import { PayerPicker } from './PayerPicker'
import { DetailList, EntitySheet, ShowErrorsContext } from './EntitySheet'
import { DateInput, IntInput, MoneyInput, MonthSelect, SelectBox, TextInput } from './form'
import { Pill } from './status'

const KINDS: PaymentKind[] = ['계약금', '중도금', '잔금', '기타']
const NEW_VENDOR = '__new_vendor__'
const METHODS = ['계좌이체', '카드', '현금', '기타']

interface Props {
  item: BudgetItem
  isNew: boolean
  categories: BudgetCategory[]
  vendors: Vendor[]
  update: (fn: (d: PlannerData) => void) => void
  onSave: (item: BudgetItem) => void
  onDelete?: () => void
  onClose: () => void
  /** 열자마자 결제 모달을 띄움 (대시보드·체크리스트의 '날짜 넣기'): 날짜 없는 기존 결제가 있으면 그 결제를, 없으면 새 결제를 */
  startPayment?: { preset?: Partial<Payment>; paymentId?: string }
  /** 상세 아래에 붙이는 줄(예: 예식장 항목의 '계약서 세부 20개 ›') */
  extra?: React.ReactNode
}

/** 다음에 넣을 결제: 아직 없는 구분(계약금→중도금→잔금), 잔금이면 남은 금액을 미리 채움 */
function nextPayment(item: BudgetItem): Payment {
  const a = itemAmounts(item)
  const used = new Set(item.payments.map((p) => p.kind))
  const remain = Math.max(0, a.base - a.scheduled) || ''
  // 결제가 없으면 계약금, 계약금은 있고 잔금이 없으면 잔금 + 남은 금액(B2), 그 밖에는 아직 없는 구분
  if (item.payments.length === 0) return blankPayment({ id: uid('pay'), kind: '계약금', amount: '' })
  if (used.has('계약금') && !used.has('잔금')) return blankPayment({ id: uid('pay'), kind: '잔금', amount: remain })
  const kind = KINDS.find((k) => !used.has(k)) ?? '기타'
  return blankPayment({ id: uid('pay'), kind, amount: kind === '잔금' ? remain : '' })
}

/** 예산 항목: 상세(읽기 전용 + 결제 완료 빠른 체크) → 편집 */
export function ItemSheet({ item, isNew, categories, vendors, update, onSave, onDelete, onClose, startPayment, extra }: Props) {
  // 결제 하나를 보기 화면에서 바로 추가·수정하는 모달 (시트 위에 시트를 겹치지 않음)
  const [payEdit, setPayEdit] = useState<{ p: Payment; isNew: boolean } | null>(() => {
    if (!startPayment || isNew) return null
    const target = startPayment.paymentId && item.payments.find((p) => p.id === startPayment.paymentId)
    if (target) return { p: target, isNew: false }
    const undated = item.payments.find((p) => !p.paid && !p.dueDate)
    return undated ? { p: undated, isNew: false } : { p: { ...nextPayment(item), ...startPayment.preset }, isNew: true }
  })
  const savePayment = (p: Payment) => update((d) => {
    const it = d.budget.items.find((i) => i.id === item.id); if (!it) return
    const i = it.payments.findIndex((q) => q.id === p.id)
    if (i >= 0) it.payments[i] = p; else it.payments.push(p)
  })
  const removePayment = (id: string) => update((d) => { const it = d.budget.items.find((i) => i.id === item.id); if (it) it.payments = it.payments.filter((q) => q.id !== id) })
  const today = todayStr()
  const tm = monthOf(today)
  const a = itemAmounts(item)
  const vendor = vendors.find((v) => v.id === item.vendorId)
  const check = item.needsCheck || item.payments.some((p) => p.needsCheck)
  return (
    <>
    <EntitySheet<BudgetItem>
      open onOpenChange={(o) => !o && onClose()} value={item} startInEdit={isNew}
      title={isNew ? '비용 항목 추가' : item.name}
      badges={isNew ? undefined : <>
        {/* 쉬운 말 상태: 다 냄 / 계약함 / 알아보는 중 (저장된 상태 값은 그대로) */}
        {a.base > 0 && a.paid >= a.base ? <Pill tone="success">다 냄</Pill> : !isBlank(item.contract) || item.confirmed ? <Pill tone="success">계약함</Pill> : <Pill tone="neutral">알아보는 중</Pill>}
        {item.undecided && <Pill tone="neutral">할지 미정</Pill>}
        {item.coveredByVenue && <Pill tone="neutral">예식장 계약에 포함</Pill>}
        {check && <Pill tone="warning" icon={AlertCircle}>확인 필요</Pill>}
      </>}
      view={<>
        {check && (
          <Callout tone="warning" action={<Button size="sm" variant="outline" className="bg-card" onClick={() => update((d) => {
            const it = d.budget.items.find((i) => i.id === item.id); if (!it) return
            it.needsCheck = false; it.payments.forEach((p) => { p.needsCheck = false })
          })}><CheckCircle2 className="size-4" />확인 완료</Button>}>
            기존 데이터에서 옮겨 온 항목이에요. 금액과 결제 완료 여부를 확인해 주세요.
          </Callout>
        )}
        {/* 휴대폰은 세 줄(라벨 왼쪽 · 금액 오른쪽), 넓으면 세 칸: 큰 금액이 칸 밖으로 넘치지 않게 */}
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="flex items-center justify-between gap-3 rounded-md bg-muted/60 px-3 py-2 sm:block sm:p-3 sm:text-center"><div className="text-sm text-muted-foreground">예상 비용</div><b className="num text-base sm:text-lg">{fmtWon(a.effective)}</b></div>
          <div className="flex items-center justify-between gap-3 rounded-md bg-success-soft px-3 py-2 sm:block sm:p-3 sm:text-center"><div className="text-sm text-muted-foreground">낸 돈</div><b className="num text-base sm:text-lg text-success">{fmtWon(a.paid)}</b></div>
          <div className="flex items-center justify-between gap-3 rounded-md bg-muted/60 px-3 py-2 sm:block sm:p-3 sm:text-center"><div className="text-sm text-muted-foreground">남은 결제</div><b className="num text-base sm:text-lg">{fmtWon(a.remaining)}</b></div>
        </div>
        <DetailList rows={[
          ['비용', a.base ? fmtWon(isBlank(item.estimate) ? item.target : item.estimate) : ''],
          ['계약 금액', isBlank(item.contract) ? '' : fmtWon(item.contract)],
          ['대분류', categories.find((c) => c.id === item.categoryId)?.name ?? ''],
          ['업체', vendor ? `${vendor.category} · ${vendor.name}` : ''],
          ['메모', item.notes],
        ]} />
        {extra}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <h4 className="text-base font-bold">결제 일정</h4>
            <Button variant="outline" size="sm" onClick={() => setPayEdit({ p: nextPayment(item), isNew: true })}><Plus className="size-4" />결제 추가</Button>
          </div>
          {item.payments.length === 0 ? <p className="rounded-md bg-muted/60 p-4 text-center text-sm text-muted-foreground">결제 일정이 없어요. 계약금·잔금을 추가하면 달력과 현금 흐름에 반영돼요.</p> : (
            <ul className="divide-y border-y">
              {item.payments.map((p) => {
                const prog = installmentProgress(p, tm)
                const date = paymentDate(p)
                return (
                  <li key={p.id} className="flex min-h-14 items-center gap-3 py-2">
                    <button type="button" onClick={() => setPayEdit({ p, isNew: false })} className="group/pay min-w-0 flex-1 text-left" aria-label={`${p.label || p.kind} 결제 수정`}>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold group-hover/pay:text-primary">{p.label || (p.kind === '기타' ? '일반 결제' : p.kind)}{isInstallment(p) && <span className="ml-1 text-sm font-normal text-muted-foreground">· {p.months}개월 할부</span>}</span>
                        {p.needsCheck ? <Pill tone="warning">확인 필요</Pill> : !p.paid && p.dueDate && p.dueDate < today ? <Pill tone="danger">기한 지남</Pill> : null}
                      </span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{date ? `${p.paid ? '낸 날' : '낼 날'} ${formatKoDate(date)}` : '날짜 미정 (결혼식 날로 가정)'}{p.paidBy && p.paidBy !== 'both' ? ` · ${p.paidBy === 'groom' ? '신랑' : '신부'}` : ' · 같이'}{p.method && ` · ${p.method}`}{p.paid && isInstallment(p) ? ` · 남은 할부 ${fmtWon(prog.left)}` : ''}</span>
                    </button>
                    <b className="num shrink-0">{fmtWon(p.amount)}</b>
                    <PaidButton paid={p.paid} onToggle={() => setPaymentPaid(update, item.id, p.id, !p.paid, `${item.name} ${p.kind}`, today)} />
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </>}
      validate={(d) => itemIssues(d, today).errors}
      edit={(x, setX, valid) => <ItemEditForm x={x} setX={setX} valid={valid} categories={categories} vendors={vendors} update={update} />}
      onSave={(d) => onSave({ ...d, name: checkText(d.name, { max: 40 }).value, notes: d.notes.trim() })}
      onDelete={onDelete}
      deleteConfirm={`‘${item.name}’ 항목과 결제 일정을 함께 삭제해요. 되돌릴 수 없어요.`}
    />
    {payEdit && (
      <EntitySheet<Payment> asDialog open startInEdit onOpenChange={(o) => !o && setPayEdit(null)} value={payEdit.p}
        title={payEdit.isNew ? `${item.name} · 결제 추가` : `${item.name} · ${payEdit.p.label || (payEdit.p.kind === '기타' ? '일반 결제' : payEdit.p.kind)}`} view={null}
        validate={(d) => itemIssues({ ...item, payments: [d] }, today).errors}
        edit={(d, set, valid) => <PaymentFields p={d} setPay={(patch) => set((x) => ({ ...x, ...patch }))} iss={itemIssues({ ...item, payments: [d] }, today).payments[d.id] ?? {}} valid={valid} showKind autoSelectAmount={payEdit.isNew && !isBlank(payEdit.p.amount)} />}
        onSave={(d) => { savePayment(d); toast.success(payEdit.isNew ? '결제를 추가했어요' : '저장했어요') }}
        onDelete={payEdit.isNew ? undefined : () => { removePayment(payEdit.p.id); toast.success('결제를 뺐어요') }}
        deleteConfirm={`‘${payEdit.p.label || (payEdit.p.kind === '기타' ? '일반 결제' : payEdit.p.kind)}’ 결제를 일정에서 빼요.`} />
    )}
    </>
  )
}

function ItemEditForm({ x, setX, valid, categories, vendors, update }: {
  x: BudgetItem; setX: (fn: (d: BudgetItem) => BudgetItem) => void; valid: (k: string) => (ok: boolean) => void; categories: BudgetCategory[]; vendors: Vendor[]
  update: (fn: (d: PlannerData) => void) => void
}) {
  // '+ 새 업체 추가': 이름만 받아 업체를 만들고 바로 연결(B4). 분류는 항목의 대분류에서
  const [newVendor, setNewVendor] = useState(false)
  // '비용' 칸이 고칠 저장 필드: 견적이 있으면 견적, 없으면 목표 금액 (편집 중에 바뀌지 않게 처음 값으로 고정)
  const [costKey] = useState<'estimate' | 'target'>(() => (isBlank(x.estimate) ? 'target' : 'estimate'))
  const catName = categories.find((c) => c.id === x.categoryId)?.name ?? ''
  const vendorCategory = VENDOR_CATEGORIES.find((v) => catName.includes(v)) ?? (catName || '기타')
  const today = todayStr()
  const issues = itemIssues(x, today)
  const set = <K extends keyof BudgetItem>(k: K, v: BudgetItem[K]) => setX((p) => ({ ...p, [k]: v }))
  const setPay = (id: string, patch: Partial<Payment>) => setX((p) => ({ ...p, payments: p.payments.map((q) => (q.id === id ? { ...q, ...patch } : q)) }))
  const addPayment = () => setX((p) => ({ ...p, payments: [...p.payments, nextPayment(p)] }))
  return (
    <>
      <div>
        <TextInput label="항목명" required max={40} value={x.name} onChange={(v) => set('name', v)} />
      </div>
      <SelectBox label="대분류" value={x.categoryId} onChange={(v) => set('categoryId', v)} options={categories.map((c) => ({ value: c.id, label: c.name }))} />
      {/* 금액은 두 칸: 비용(견적이 있으면 견적, 없으면 목표 금액 칸을 고친다 — 저장 필드는 그대로)과 계약 금액(있으면 계약 금액이 비용이 됨) */}
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyInput label="비용" value={x[costKey]} onChange={(v) => set(costKey, v)} onValidity={valid('cost')} />
        <MoneyInput label="계약 금액" placeholder="계약하면 넣기" value={x.contract} onChange={(v) => set('contract', v)} onValidity={valid('contract')} warning={issues.fields.contract?.warning} />
      </div>
      {/* 세로 목록: 제목 한 줄 + 설명 한 줄, 오른쪽에 체크 (좁은 칸에 세 칸으로 나뉘어 줄이 끊기지 않게) */}
      <div role="group" aria-label="항목 상태" className="divide-y rounded-md border bg-card">
        {([
          ['undecided', '할지 아직 모름', '하기로 정하면 꺼 주세요'],
          ['coveredByVenue', '예식장 계약에 포함', '예산 합계에 따로 더하지 않아요'],
        ] as const).map(([k, l, d]) => (
          <label key={k} className={cn('flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 first:rounded-t-md last:rounded-b-md', x[k] && 'bg-accent/60')}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{l}</span>
              <span className="block text-sm text-muted-foreground">{d}</span>
            </span>
            <Checkbox checked={!!x[k]} onCheckedChange={(c) => set(k, !!c)} className="size-6" aria-label={l} />
          </label>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectBox label="업체 연결" value={x.vendorId} onChange={(v) => (v === NEW_VENDOR ? setNewVendor(true) : set('vendorId', v))}
          options={[{ value: '', label: '연결 안 함' }, ...vendors.map((v) => ({ value: v.id, label: `${v.category} · ${v.name}` })), { value: NEW_VENDOR, label: '+ 새 업체 추가' }]} />
        <TextInput label="메모" value={x.notes} max={200} onChange={(v) => set('notes', v)} />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t pt-4">
        <div>
          <h4 className="text-base font-bold">결제 일정</h4>
          <p className="text-sm text-muted-foreground">계약금·중도금·잔금을 나눠 넣어요.</p>
        </div>
        <Button type="button" variant="outline" onClick={addPayment}><Plus className="size-5" />결제 추가</Button>
      </div>
      <div className="grid gap-3">
        {x.payments.map((p) => {
          const iss = issues.payments[p.id] ?? {}
          return (
            <div key={p.id} className={cn('grid gap-4 rounded-xl border p-4', p.paid ? 'border-success/40 bg-success-soft/30' : 'bg-card')}>
              <div className="flex items-center justify-between gap-2">
                <SelectBox ariaLabel="결제 구분" value={p.kind} onChange={(v) => setPay(p.id, { kind: v as PaymentKind })} options={KINDS.map(value => ({ value, label: value === '기타' ? '일반 결제' : value }))} triggerClassName="w-32 font-semibold" />
                <Button type="button" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => setX((q) => ({ ...q, payments: q.payments.filter((y) => y.id !== p.id) }))}><Trash2 className="size-4" />이 결제 삭제</Button>
              </div>
              <PaymentFields p={p} setPay={(patch) => setPay(p.id, patch)} iss={iss} valid={valid} />
            </div>
          )
        })}
      </div>
      {newVendor && (
        <EntitySheet<{ name: string }> asDialog open startInEdit onOpenChange={(o) => !o && setNewVendor(false)} value={{ name: '' }}
          title="새 업체 추가" description={`분류: ${vendorCategory} · 저장하면 이 항목에 바로 연결돼요`} view={null}
          validate={(d) => [checkText(d.name, { required: true, max: 40, label: '업체명' }).error].filter((e): e is string => !!e)}
          edit={(d, setD) => <TextInput label="업체명" required max={40} placeholder="예: OO 스튜디오" value={d.name} onChange={(v) => setD(() => ({ name: v }))} />}
          onSave={(d) => {
            const id = uid('d')
            update((p) => { p.vendors.push({ id, category: vendorCategory, name: checkText(d.name, { max: 40 }).value, contact: '', quote: '', deposit: '', balance: '', due: '', status: '문의 중', notes: '' }) })
            set('vendorId', id)
            toast.success('업체를 추가하고 연결했어요')
          }} />
      )}
    </>
  )
}

/** 결제 한 건의 입력칸 (편집 화면 목록과 '결제 추가' 모달이 같이 씀) */
export function PaymentFields({ p, setPay, iss, valid, showKind, autoSelectAmount, linked, labelPlaceholder }: {
  p: Payment; setPay: (patch: Partial<Payment>) => void; iss: Record<string, { error?: string; warning?: string }>; valid: (k: string) => (ok: boolean) => void; showKind?: boolean
  /** 미리 채운 금액을 바로 고쳐 쓸 수 있게 선택한 채로 연다 */
  labelPlaceholder?: string
  linked?: boolean
  autoSelectAmount?: boolean
}) {
  const today = todayStr()
  const tm = monthOf(today)
  const inst = isInstallment(p)
  const prog = installmentProgress(p, tm)
  const first = p.firstMonth || monthOf(paymentDate(p))
  const sch = inst && first ? installmentSchedule(won(p.amount), Number(p.months), first) : []
  // '금액이 비어 있어요'는 열자마자 보이지 않게 — 저장을 누른 뒤에만
  const submitted = useContext(ShowErrorsContext)
  const amountWarning = isBlank(p.amount) && !submitted ? undefined : iss.amount?.warning
  return (
    <>
      {showKind && <SelectBox label="결제 구분" value={p.kind} onChange={(v) => setPay({ kind: v as PaymentKind })} options={KINDS.map(value => ({ value, label: value === '기타' ? '일반 결제' : value }))} />}
      <TextInput label="결제명 (선택)" placeholder={labelPlaceholder ?? "예: 예약금, 추가 비용"} value={p.label ?? ''} max={60} onChange={v => setPay({ label: v })} />
      {/* 라벨이 바뀌지 않는 두 칸 선택 (체크박스는 라벨이 상태에 따라 바뀌어 반대로 누르기 쉬웠다) */}
      <div role="radiogroup" aria-label="결제 여부" className="grid grid-cols-2 gap-1 rounded-md border bg-muted/60 p-1">
        {([[false, '아직 안 냈어요'], [true, '냈어요']] as const).map(([v, l]) => (
          <button key={l} type="button" role="radio" aria-checked={p.paid === v}
            onClick={() => p.paid !== v && setPay({ paid: v, paidDate: v ? p.paidDate || today : '', needsCheck: false })}
            className={cn('flex h-10 items-center justify-center gap-1.5 rounded-[8px] text-[15px] font-semibold transition-colors duration-150',
              p.paid === v ? (v ? 'bg-success-soft text-success shadow-sm ring-1 ring-success/30' : 'bg-card text-foreground shadow-sm ring-1 ring-border') : 'text-muted-foreground hover:text-foreground')}>
            {p.paid === v && <Check className="size-4" aria-hidden />}{l}
          </button>
        ))}
      </div>
      <PayerPicker label={p.paid ? '낸 사람' : '낼 사람'} value={p.paidBy} onChange={(v) => setPay({ paidBy: v })} />
              <div className="grid gap-4 sm:grid-cols-2">
                {linked ? <p className="text-sm">전세 자기부담금 {fmtWon(p.amount)} · 금액은 전세 정보에서 수정해 주세요.</p> : <MoneyInput label="금액 (총액)" value={p.amount} onChange={(v) => setPay({ amount: v })} onValidity={valid(`${p.id}-amount`)} warning={amountWarning} autoSelect={autoSelectAmount} />}
                <DateInput label="결제 기한" value={p.dueDate} onChange={(v) => setPay({ dueDate: v })} warning={iss.dueDate?.warning} />
                {p.paid && <DateInput label="실제 결제일" value={p.paidDate} onChange={(v) => setPay({ paidDate: v })} warning={iss.paidDate?.warning} />}
                <SelectBox label="결제 수단" value={p.method} onChange={(v) => setPay({ method: v as PaymentMethod, ...(v !== '카드' ? { plan: '일시불', months: '', firstMonth: '' } : {}) })} options={[{ value: '', label: '미정' }, ...METHODS]} />
                {(p.method === '카드' || p.plan === '할부') && <SelectBox label="일시불 / 할부" value={p.plan} onChange={(v) => setPay({ plan: v as PaymentPlan, ...(v === '일시불' ? { months: '', firstMonth: '' } : {}) })} options={['일시불', '할부']} />}
                {p.plan === '할부' && <>
                  <div>
                    <IntInput label="할부 개월 수" {...RANGES.installmentMonths} value={p.months} onChange={(v) => setPay({ months: v })} onValidity={valid(`${p.id}-months`)} />
                    {iss.months?.error && <p role="alert" className="mt-2 text-sm font-medium text-destructive">{iss.months.error}</p>}
                  </div>
                  <div>
                    <MonthSelect label="첫 납부월" allowEmpty value={p.firstMonth} onChange={(v) => setPay({ firstMonth: v })} />
                    {iss.firstMonth?.warning && <p className="mt-2 text-sm font-medium text-warning">{iss.firstMonth.warning}</p>}
                  </div>
                </>}
              </div>
              <TextInput label="결제 메모" value={p.notes} max={200} onChange={v => setPay({ notes: v })} />
              {inst && sch.length > 0 && (
                <div className="rounded-lg bg-info-soft px-3 py-2 text-[15px] text-info">
                  월 <b className="num">{fmtWon(sch[1]?.amount ?? sch[0].amount)}</b> × {p.months}개월 · {formatKoMonth(first)}부터
                  {p.paid ? <> · 남은 할부 <b className="num">{fmtWon(prog.left)}</b></> : ''}
                </div>
              )}
    </>
  )
}

/** 이미 있는 지출 항목을 어디서든(신혼집·대시보드·체크리스트) 같은 상세 시트로 연다 */
export function ItemSheetById({ data, update, toast, id, onClose, startPayment, extra }: {
  data: PlannerData; update: (fn: (d: PlannerData) => void) => void; toast: (msg: string) => void; id: string; onClose: () => void; startPayment?: Props['startPayment']; extra?: React.ReactNode
}) {
  const item = data.budget.items.find((i) => i.id === id)
  if (!item) return null
  return (
    <ItemSheet item={item} isNew={false} categories={data.budget.categories} vendors={data.vendors} update={update} onClose={onClose} startPayment={startPayment} extra={extra}
      onSave={(it) => { update((d) => { const i = d.budget.items.findIndex((x) => x.id === it.id); if (i >= 0) d.budget.items[i] = it }); toast('저장했어요') }}
      onDelete={() => { update((d) => { d.budget.items = d.budget.items.filter((x) => x.id !== id) }); toast('삭제했어요') }} />
  )
}

/** 대시보드에서 아직 날짜를 정하지 않은 결제 */
export function UndatedPaymentRow({ name, kind, area, amount, onAddDate }: { name: string; kind: string; area: string; amount: number; onAddDate: () => void }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="grid min-w-0 flex-1 gap-1.5">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]">
          <span className="break-keep font-medium [overflow-wrap:anywhere]">{name} {kind}</span>
          <b className="num">{fmtWon(amount)}</b>
        </span>
        <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          {area}<span className="font-medium text-warning">날짜 미정</span>
        </span>
      </span>
      <Button size="sm" variant="outline" className="shrink-0" onClick={onAddDate}>날짜 추가</Button>
    </li>
  )
}

/** 결제 행의 '냈어요' 빠른 표시 (누를 때마다 냄 ↔ 안 냄) */
export function PaidButton({ paid, onToggle, className }: { paid: boolean; onToggle: () => void; className?: string }) {
  return (
    <Button type="button" size="sm" variant="outline" aria-pressed={paid} onClick={onToggle}
      className={cn('h-9 shrink-0', paid && 'border-success/40 bg-success-soft text-success hover:bg-success-soft', className)}>
      {paid && <Check className="size-4" aria-hidden />}냈어요
    </Button>
  )
}
