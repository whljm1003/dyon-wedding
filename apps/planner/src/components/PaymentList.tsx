import { HomeBadge } from './HomeTopics'
import { CreditCard } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from './ui/checkbox'
import { cn } from '../lib/utils'
import { dateText, itemArea, homeTopicOfItem } from '../lib/areas'
import { fmtWon } from '../lib/money'
import { monthOf, todayStr } from '../lib/months'
import { paymentFilters, paymentMethod, paymentRows, paymentTitle, paymentTotals, type PaymentFilter, type PaymentRow } from '../lib/paymentList'
import type { BudgetItem } from '../lib/types'
import type { ViewProps } from '../views/types'
import { setPaymentPaid } from './common'
import { PaymentFields } from './ItemSheet'
import { EntitySheet } from './EntitySheet'
import { paymentIssues } from '../lib/validate'
import { installmentProgress, isInstallment } from '../lib/finance/payments'
import { HOME_COST_PAYMENT, PAY_BALANCE, PAY_CONTRACT } from '../lib/home'

export function PaymentLine({ row, update, onOpen, compact = false }: {
  row: PaymentRow; update: ViewProps['update']; onOpen: () => void; compact?: boolean
}) {
  const { item, payment: p, status, date } = row
  const title = paymentTitle(item, p)
  const today = todayStr()
  return (
    <li className="flex min-h-12 items-center gap-1">
      <label className="-ml-2 grid size-11 shrink-0 cursor-pointer place-items-center">
        <Checkbox className="size-6" checked={p.paid} aria-label={title + ' 결제 완료'}
          onCheckedChange={v => setPaymentPaid(update, item.id, p.id, v === true, title, today)} />
      </label>
      <button type="button" className="min-w-0 flex-1 py-2.5 text-left hover:text-primary" onClick={onOpen}>
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[15px]">
          <span className={cn('min-w-0 font-medium', compact && p.paid && 'text-muted-foreground line-through')}>
            {itemArea(item) === 'home' ? <>
              <HomeBadge topic={homeTopicOfItem(item)} />
              <CreditCard className="mr-1.5 inline size-4 text-muted-foreground" aria-hidden />
            </> : (
              <span data-badge="payment" className="mr-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-info-soft px-1.5 py-0.5 align-middle text-xs font-semibold text-info">
                <CreditCard className="size-3.5" aria-hidden />결제
              </span>
            )}
            {title}
          </span>
          <b className="num">{fmtWon(p.amount)}</b>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          <span className={cn('font-semibold', p.paid ? 'text-success' : status === '기한 지남' ? 'text-destructive' : 'text-primary')}>{status}</span>
          {date && <span>{dateText(date, today)}{p.paid ? ' 결제' : '까지'}</span>}
          <span>{paymentMethod(p)}</span>
          {!compact && <span>{p.paidBy === 'groom' ? '신랑' : p.paidBy === 'bride' ? '신부' : '같이'}</span>}
          {p.needsCheck && <span className="text-warning">확인 필요</span>}
        </span>
      </button>
    </li>
  )
}

export function PaymentEditor({ row, onClose, ...props }: ViewProps & { row: PaymentRow; onClose: () => void }) {
  const { item, payment } = row
  const today = todayStr()
  const linked = item.linked === 'homeOwnShare' && [PAY_CONTRACT, PAY_BALANCE].includes(payment.id)
  const title = paymentTitle(item, payment)
  return <EntitySheet asDialog open startInEdit onOpenChange={o => !o && onClose()} value={payment}
    title={title + ' · 결제 수정'} view={null}
    validate={p => Object.values(paymentIssues(p, today)).flatMap(i => i.error ? [i.error] : []).concat(Number(p.amount) > 0 ? [] : ['금액을 넣어 주세요'])}
    edit={(p, set, valid) => <PaymentFields p={p} setPay={patch => set(x => ({ ...x, ...patch }))}
      iss={paymentIssues(p, today)} valid={valid} showKind={!linked} linked={linked} />}
    onSave={p => {
      props.update(d => {
        const target = d.budget.items.find(i => i.id === item.id)
        const current = target?.payments.find(q => q.id === payment.id)
        if (!target || !current) return
        Object.assign(current, p, { needsCheck: false })
        if (linked && p.id === PAY_CONTRACT) d.homeFund.contractDate = p.dueDate
        if (linked && p.id === PAY_BALANCE) d.homeFund.balanceDate = p.dueDate
        if (target.homeCost && p.id === HOME_COST_PAYMENT) target.target = p.amount
      })
      props.toast('결제를 수정했어요')
    }}
    onDelete={linked ? undefined : () => props.update(d => {
      const target = d.budget.items.find(i => i.id === item.id)
      if (target) target.payments = target.payments.filter(q => q.id !== payment.id)
    })}
    deleteConfirm={`‘${title}’ 결제만 삭제해요. 예상 비용 항목은 남아요.`} />
}

export function PaymentList({ items, ...props }: ViewProps & { items: BudgetItem[] }) {
  const [filter, setFilter] = useState<PaymentFilter>('전체')
  const [open, setOpen] = useState<PaymentRow | null>(null)
  const total = paymentTotals(items)
  const rows = paymentRows(items, todayStr())
  const month = monthOf(todayStr())
  const installments = rows.reduce((sum, { payment: p }) =>
    sum + (p.paid && isInstallment(p) ? installmentProgress(p, month).left : 0), 0)
  const shown = rows.filter(r => filter === '전체' || r.status === filter)
  return <>
    <dl className="my-3 flex flex-wrap gap-x-6 gap-y-2 rounded-lg bg-muted/60 p-3">
      {([['예상 비용', total.expected], ['결제 완료', total.paid], ['남은 결제', total.left]] as const).map(([name, value]) =>
        <div key={name} className="grow"><dt className="text-[13px] text-muted-foreground">{name}</dt><dd className="num font-bold">{fmtWon(value)}</dd></div>)}
    </dl>
    {installments > 0 && <p className="mb-2 text-sm text-muted-foreground">결제 완료 금액 중 남은 할부 {fmtWon(installments)}은 앞으로 나갈 돈에 포함돼요.</p>}
    {total.unscheduled > 0 && <p className="mb-3 text-sm text-muted-foreground">남은 결제 중 {fmtWon(total.unscheduled)}은 아직 결제 내역이 없어요.</p>}
    {rows.length > 0 && <>
      <div className="flex flex-wrap gap-1" role="group" aria-label="결제 상태 필터">
        {paymentFilters.map(f => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
          className={cn('min-h-9 rounded-md px-2.5 text-sm font-medium', filter === f ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>{f}</button>)}
      </div>
      <ul className="mt-2 divide-y">
        {shown.map(row => <PaymentLine key={row.key} row={row} update={props.update} onOpen={() => setOpen(row)} />)}
        {!shown.length && <li className="py-4 text-sm text-muted-foreground">해당하는 결제가 없어요.</li>}
      </ul>
    </>}
    {open && <PaymentEditor {...props} row={open} onClose={() => setOpen(null)} />}
  </>
}
