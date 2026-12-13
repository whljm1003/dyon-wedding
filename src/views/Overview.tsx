import { AlertTriangle, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { AddPlanSheet } from '../components/AddPlanSheet'
import { EntitySheet } from '../components/EntitySheet'
import { TextInput } from '../components/form'
import { ItemSheetById, PaidButton, UndatedPaymentRow } from '../components/ItemSheet'
import { PriorityPill } from '../components/status'
import { TaskSheet } from '../components/TaskSheet'
import { setPaymentPaid } from '../components/common'
import { formatKoDate } from '../lib/dates'
import { moneySummary, saveActual, saveState, saveTarget, total, type Split } from '../lib/finance/people'
import { pct } from '../lib/format'
import { fmtWon } from '../lib/money'
import { addMonths, daysBetween, monthOf, monthText, todayStr } from '../lib/months'
import { monthPlan, type MonthPlan } from '../lib/plan'
import type { Payment, Task } from '../lib/types'
import { MoreInfo, PAYER_LABEL, ShortageLine, SplitLine } from './Money'
import { toggleTask, type ViewProps } from './types'

/** 숫자 카드: 이름 · 금액 · 신랑/신부 몫 · (보조 줄) — 누르면 관련 화면 */
function MoneyCard({ label, value, split, extra, onClick }: { label: string; value: number; split: Split; extra?: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group/m flex min-w-0 flex-col items-stretch gap-0.5 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:border-primary/40">
      <span className="flex items-center justify-between gap-1 text-[15px] font-semibold text-muted-foreground">{label}<span className="text-[13px] font-semibold text-primary opacity-80 group-hover/m:opacity-100">자세히 ›</span></span>
      <b className="num text-xl leading-snug font-bold sm:text-[1.375rem]">{fmtWon(value)}</b>
      {extra}
      <SplitLine v={split} />
    </button>
  )
}

export function Overview({ data, update, toast, goView }: ViewProps & { goMonth: (m: string) => void; goView: (v: 'monthly' | 'wedding' | 'funds' | 'honeymoon' | 'home') => void }) {
  const [openTask, setOpenTask] = useState<Task | null>(null)
  const [decide, setDecide] = useState<Task | null>(null)
  const [addFor, setAddFor] = useState<string | null>(null)
  const [payFor, setPayFor] = useState<{ id: string; start: { preset?: Partial<Payment>; paymentId?: string } } | null>(null)
  const today = todayStr()
  const tm = monthOf(today)
  const f = data.finance
  const s = moneySummary(data, today)
  const done = data.tasks.filter((t) => t.status === '완료').length
  const p = pct(done, data.tasks.length)
  const dday = f.weddingDate ? daysBetween(today, f.weddingDate) : 0
  const plans = [monthPlan(data, tm, today), monthPlan(data, addMonths(tm, 1), today)]
  const planThisMonth = (['groom', 'bride'] as const).some((pid) => saveTarget(f, pid, tm) > 0)
  const saveLine = (['groom', 'bride'] as const).map((pid) => {
    const st = saveState(saveTarget(f, pid, tm), saveActual(f, pid, tm), tm, tm)
    return `${pid === 'groom' ? '신랑' : '신부'} ${st === 'done' ? '✓' : st === 'partial' ? '덜 모음' : '아직'}`
  }).join(' · ')

  return (
    <>
      {/* 1·2. D-day 한 줄 + 총 필요한 돈 */}
      <Card className="gap-2 p-4 sm:px-5">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <b className="num font-serif text-[2rem] leading-none tracking-tight text-primary" aria-label={`결혼식까지 ${dday}일`}>{dday > 0 ? `D-${dday}` : dday === 0 ? 'D-Day' : `D+${-dday}`}</b>
          <span className="text-[15px] text-muted-foreground">{formatKoDate(f.weddingDate)} · 문학의집 · 준비 {p}%</span>
        </p>
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 border-t pt-2">
          <span className="text-[15px] font-semibold">결혼식에 필요한 돈 <span className="text-[13px] font-normal text-muted-foreground">(총 필요한 돈 = 쓴 돈 + 앞으로 쓸 돈)</span></span>
          <b className="num text-lg">{fmtWon(s.need)}</b>
        </p>
        {s.houseNeed > 0 && <p className="-mt-1 text-right text-[13px] text-muted-foreground"><span className="whitespace-nowrap">결혼 비용 <span className="num">{fmtWon(s.need - s.houseNeed)}</span></span> + <span className="whitespace-nowrap">신혼집 보증금 <span className="num">{fmtWon(s.houseNeed)}</span></span></p>}
      </Card>

      {/* 3. 숫자 카드 3개: 앞으로 쓸 돈 · 모은 돈 · 지금까지 쓴 돈 */}
      <div className="grid gap-3 sm:grid-cols-3">
        <MoneyCard label="앞으로 쓸 돈" value={total(s.future)} split={s.future} onClick={() => goView('wedding')} />
        <MoneyCard label="모은 돈" value={total(s.collected)} split={s.collected} onClick={() => goView('funds')}
          extra={<span className="text-[13px] text-muted-foreground">{s.houseCollected > 0 && <span className="block">신혼집 보증금 <span className="num">{fmtWon(s.houseCollected)}</span> 포함</span>}<span className="block">지금 가진 돈 <span className="num">{fmtWon(total(s.cash) + total(s.homeCash))}</span></span></span>} />
        <MoneyCard label="지금까지 쓴 돈" value={total(s.spent)} split={s.spent} onClick={() => goView('funds')} />
      </div>

      {/* 4. 더 모을 돈 + 매달 + 이번 달 저축 + 축의금 전 부족 */}
      <Card className="gap-2 border-primary/30 p-4 sm:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="flex items-center gap-1 text-[15px] font-semibold">앞으로 더 모아야 할 돈<MoreInfo s={s} /></span>
          <b className="num text-xl text-primary sm:text-[1.375rem]">{fmtWon(s.moreTotal)}</b>
        </div>
        {s.monthsLeft > 0 && s.moreTotal > 0 && (
          <p className="text-[15px]">앞으로 매달 신랑 <b className="num">{fmtWon(s.monthly.groom)}</b> · 신부 <b className="num">{fmtWon(s.monthly.bride)}</b> <span className="text-sm text-muted-foreground">({s.monthsLeft}달)</span></p>
        )}
        {planThisMonth && (
          <button type="button" onClick={() => goView('funds')} className="flex min-h-10 items-center justify-between gap-2 text-left text-sm text-muted-foreground hover:text-primary">
            <span>{monthText(tm)} 저축 {saveLine}</span><span className="font-semibold text-primary">기록하기 ›</span>
          </button>
        )}
        <ShortageLine s={s} />
      </Card>

      {/* 5. 이번 달 · 다음 달: 쓸 돈 · 정할 일 · 할 일 */}
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
        {plans.map((pl, i) => (
          <PlanCard key={pl.month} plan={pl} title={i === 0 ? '이번 달' : '다음 달'} today={today}
            onAdd={() => setAddFor(pl.month)}
            onPay={(itemId, paymentId) => setPayFor({ id: itemId, start: { paymentId } })}
            onAddDate={(itemId, amount) => setPayFor({ id: itemId, start: { preset: { kind: '잔금', amount } } })}
            onPaid={(itemId, payment, name) => setPaymentPaid(update, itemId, payment.id, !payment.paid, name, today)}
            onToggle={(t, dn) => toggleTask(update, t.id, dn)} onOpenTask={setOpenTask} onDecide={setDecide}
            goView={goView} />
        ))}
      </div>

      {addFor && <AddPlanSheet data={data} month={addFor} open onOpenChange={(o) => !o && setAddFor(null)} update={update} toast={toast} />}
      {decide && (
        <EntitySheet<{ decision: string }> asDialog open onOpenChange={(o) => !o && setDecide(null)} value={{ decision: decide.decision ?? '' }} startInEdit view={null}
          title="정했어요" description={decide.name}
          edit={(d, set) => <TextInput label="정한 내용 (한 줄)" max={100} placeholder="예: A 스튜디오로" value={d.decision} onChange={(v) => set(() => ({ decision: v }))} />}
          onSave={(d) => { update((x) => { const t = x.tasks.find((k) => k.id === decide.id); if (t) { t.status = '완료'; t.decision = d.decision.trim() } }); toast(`‘${decide.name}’ 정했어요`) }} />
      )}
      {openTask && <TaskSheet task={openTask} open onOpenChange={(o) => !o && setOpenTask(null)} update={update} />}
      {payFor && <ItemSheetById data={data} update={update} toast={toast} id={payFor.id} onClose={() => setPayFor(null)} startPayment={payFor.start} />}
    </>
  )
}

/** 이번 달 / 다음 달 묶음 */
function PlanCard({ plan, title, today, onAdd, onPay, onAddDate, onPaid, onToggle, onOpenTask, onDecide, goView }: {
  plan: MonthPlan; title: string; today: string; onAdd: () => void
  onPay: (itemId: string, paymentId: string) => void; onAddDate: (itemId: string, amount: number) => void
  onPaid: (itemId: string, payment: Payment, name: string) => void
  onToggle: (t: Task, done: boolean) => void; onOpenTask: (t: Task) => void; onDecide: (t: Task) => void
  goView: (v: 'monthly' | 'wedding' | 'funds' | 'honeymoon' | 'home') => void
}) {
  const empty = !plan.spend.length && !plan.decide.length && !plan.todo.length
  const sub = (label: string, n: number) => <h4 className="mt-2 text-sm font-bold text-muted-foreground">{label} <span className="num font-normal">{n}</span></h4>
  return (
    <Card className="gap-1 p-4 sm:px-5 sm:py-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[17px] font-bold">{title} <span className="text-[15px] font-semibold text-muted-foreground">{monthText(plan.month)}</span></h3>
        <Button variant="outline" size="sm" onClick={onAdd}><Plus className="size-4" />추가</Button>
      </div>
      {empty && <p className="py-3 text-[15px] text-muted-foreground">등록된 게 없어요. ‘추가’로 쓸 돈·정할 일·할 일을 적어 두세요.</p>}

      {plan.spend.length > 0 && <>{sub('쓸 돈', plan.spend.length)}
        <ul className="divide-y">
          {plan.spend.map((e) => e.type === 'undated'
            ? <UndatedPaymentRow key={`u-${e.item.id}`} name={e.item.name} kind={e.kind} amount={e.amount} onAddDate={() => (e.item.linked ? goView('home') : onAddDate(e.item.id, e.amount))} />
            : (
              <li key={e.payment.id} className="flex min-h-12 items-center gap-2 py-1">
                <button type="button" onClick={() => onPay(e.item.id, e.payment.id)} className="group/pay flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
                  <span className={cn('num w-14 shrink-0 text-sm', e.overdue ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{formatKoDate(e.payment.dueDate, { year: false, weekday: false })}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium group-hover/pay:text-primary">{e.item.name} <span className="text-muted-foreground">{e.payment.kind}</span></span>
                    <span className="block text-[13px] text-muted-foreground">{e.overdue ? '기한 지남 · ' : ''}{PAYER_LABEL[e.payment.paidBy ?? 'both']}</span>
                  </span>
                  <b className="num shrink-0 text-[15px]">{fmtWon(e.payment.amount)}</b>
                </button>
                <PaidButton paid={e.payment.paid} onToggle={() => onPaid(e.item.id, e.payment, `${e.item.name} ${e.payment.kind}`)} />
              </li>
            ))}
        </ul>
      </>}

      {plan.decide.length > 0 && <>{sub('정할 일', plan.decide.length)}
        <ul className="divide-y">
          {plan.decide.map((e) => e.type === 'trip' ? (
            <li key="trip" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('honeymoon')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">
                신혼여행지 정하기 <span className={cn('num text-[13px]', e.due < today ? 'font-semibold text-destructive' : 'text-muted-foreground')}>(마감 {formatKoDate(e.due, { year: false, weekday: false })})</span>
              </button>
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => goView('honeymoon')}>정하러 가기</Button>
            </li>
          ) : (
            <li key={e.task.id} className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => onOpenTask(e.task)} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">{e.task.name}</button>
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => onDecide(e.task)}>정했어요</Button>
            </li>
          ))}
        </ul>
      </>}

      {plan.todo.length > 0 && <>{sub('할 일', plan.todo.length)}
        <ul className="divide-y">
          {plan.todo.map((e) => e.type === 'homeDates' ? (
            <li key="homeDates" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('home')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">신혼집 계약금·잔금 날짜 넣기</button>
              <span className="shrink-0 text-sm font-semibold text-primary">신혼집 ›</span>
            </li>
          ) : e.type === 'loan' ? (
            <li key="loan" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('home')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">
                전세대출 승인 받기 <span className="num text-[13px] text-muted-foreground">(잔금 {formatKoDate(e.balanceDate, { year: false, weekday: false })})</span>
              </button>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </li>
          ) : <CompactTask key={e.task.id} task={e.task} today={today} onToggle={(dn) => onToggle(e.task, dn)} onOpen={() => onOpenTask(e.task)} />)}
        </ul>
      </>}

      {plan.overdue > 0 && (
        <button type="button" onClick={() => goView('monthly')} className="mt-1 flex min-h-11 items-center justify-between gap-2 border-t pt-1 text-left text-sm font-medium text-warning hover:text-primary">
          <span className="flex items-center gap-1.5"><AlertTriangle className="size-4 shrink-0" aria-hidden />지난달까지 못 한 일 <b className="num">{plan.overdue}개</b></span>
          <span className="font-semibold">자세히 ›</span>
        </button>
      )}
    </Card>
  )
}

/** 대시보드용 한 줄 할 일: 체크 · 제목 · 분류/우선순위 (좁으면 배지만 제목 아래로) */
function CompactTask({ task: x, today, onToggle, onOpen }: { task: Task; today: string; onToggle: (done: boolean) => void; onOpen: () => void }) {
  const done = x.status === '완료'
  return (
    <li className="flex min-h-12 items-center py-1">
      <label className="-ml-2 grid size-11 shrink-0 cursor-pointer place-items-center">
        <Checkbox checked={done} onCheckedChange={(c) => onToggle(!!c)} aria-label={`${x.name} 완료`} className="size-5" />
      </label>
      <button type="button" onClick={onOpen} className="@container flex min-h-11 min-w-0 flex-1 items-center text-left hover:text-primary">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 @[22rem]:flex-row @[22rem]:items-center @[22rem]:gap-2">
          <span className={cn('line-clamp-2 min-w-0 flex-1 text-[15px] font-medium', done && 'text-muted-foreground line-through')}>{x.name}</span>
          <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground">
            {x.month < monthOf(today) && <span className="font-semibold text-destructive">{monthText(x.month)}에 못 한 일</span>}
            {x.due && <span className={cn('num', x.due < today && 'font-semibold text-destructive')}>{formatKoDate(x.due, { year: false, weekday: false })}</span>}
            <span>{x.category}</span>
            <PriorityPill priority={x.priority} />
          </span>
        </span>
      </button>
    </li>
  )
}
