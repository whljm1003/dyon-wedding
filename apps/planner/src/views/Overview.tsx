import { PaymentEditor } from '../components/PaymentList'
import { paymentMethod, paymentRows, paymentTitle } from '../lib/paymentList'
import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { AddPlanSheet } from '../components/AddPlanSheet'
import { EntitySheet } from '../components/EntitySheet'
import { TextInput } from '../components/form'
import { ItemSheetById, PaidButton, UndatedPaymentRow } from '../components/ItemSheet'
import { TaskSheet } from '../components/TaskSheet'
import { setPaymentPaid } from '../components/common'
import { formatKoDate } from '../lib/dates'
import { moneySummary, saveActual, saveState, saveTarget, total } from '../lib/finance/people'
import { pct } from '../lib/format'
import { fmtWon } from '../lib/money'
import { addMonths, daysBetween, monthOf, monthText, todayStr } from '../lib/months'
import { monthPlan, type MonthPlan } from '../lib/plan'
import type { Payment, Task } from '../lib/types'
import { BudgetLine } from './BudgetReview'
import { MoreInfo, PAYER_LABEL, ShortageLine } from './Money'
import { scheduleText, skipTask, TaskBadges } from '../components/AreaSections'
import { moveLateTo } from '../lib/tasks'
import { toast as sonner } from 'sonner'
import { toggleTask, type ViewProps } from './types'
import { AREA_LABEL, AREAS, areaSummary, isLate, itemArea, taskTag, type Area, type AreaSummary } from '../lib/areas'

type Go = (v: 'wedding' | 'honeymoon' | 'home' | 'money', target?: 'info' | 'plan' | 'budget') => void
const AREA_VIEW: Record<Area, 'wedding' | 'honeymoon' | 'home'> = { wedding: 'wedding', trip: 'honeymoon', home: 'home' }

/** 영역 카드: 완료 n/m 막대(할 일만) · 예상 비용 · 남은 결제 — 카드 전체를 누르면 그 영역 화면 */
function AreaCard({ a, onClick }: { a: AreaSummary; onClick: () => void }) {
  const p = pct(a.done, a.total)
  return (
    <button type="button" data-area={a.area} onClick={onClick} className="group/a grid min-w-0 gap-2 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:border-primary/40">
      <span className="flex items-center justify-between gap-2">
        <b className="text-[17px] group-hover/a:text-primary">{AREA_LABEL[a.area]}</b>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground group-hover/a:text-primary" aria-hidden />
      </span>
      <span className="grid gap-1">
        <span className="flex items-baseline justify-between gap-2 text-sm"><span className="text-muted-foreground">완료</span><span><b className="num">{a.done}/{a.total}</b>{a.overdue > 0 && <span className="ml-1.5 font-semibold text-warning">밀린 일 <span className="num">{a.overdue}</span></span>}</span></span>
        <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden><span className="block h-full rounded-full bg-primary" style={{ width: `${p}%` }} /></span>
      </span>
      <span className="grid gap-0.5 border-t pt-2 text-sm">
        <span className="flex justify-between gap-2"><span className="text-muted-foreground">예상 비용</span><b className="num">{fmtWon(a.need)}</b></span>
        <span className="flex justify-between gap-2"><span className="text-muted-foreground">앞으로 나갈 돈</span><span className="num">{fmtWon(a.left)}</span></span>
      </span>
    </button>
  )
}

function MoneyRow({ label, value }: { label: string; value: string }) {
  return <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm leading-5">
    <span className="text-muted-foreground">{label}</span>
    <span className="num ml-auto font-medium">{value}</span>
  </span>
}

/** 대시보드: D-day → 총 필요한 돈 · 모은 돈 · 더 모을 돈 → 영역 카드 3개 → 이번 달·다음 달(지난 일정 안 끝난 할 일은 이번 달 맨 위, 주황) */
export function Overview({ data, update, toast, goView }: ViewProps & { goView: Go }) {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)
  const setOpenTask = (t: Task | null) => setOpenTaskId(t ? t.id : null)
  // 시트는 늘 지금 데이터로(우선순위를 바꾸면 뱃지가 바로 바뀌게)
  const openTask = openTaskId ? data.tasks.find((t) => t.id === openTaskId) ?? null : null
  const [decide, setDecide] = useState<Task | null>(null)
  const [addFor, setAddFor] = useState<string | null>(null)
  const [payFor, setPayFor] = useState<{ id: string; start: { preset?: Partial<Payment>; paymentId?: string } } | null>(null)
  const today = todayStr()
  const editing = payFor?.start.paymentId ? paymentRows(data.budget.items, today)
    .find(r => r.item.id === payFor.id && r.payment.id === payFor.start.paymentId) : null
  const tm = monthOf(today)
  const f = data.finance
  const s = moneySummary(data, today)
  const areas = AREAS.map((k) => areaSummary(data, k, today))
  const dday = f.weddingDate ? daysBetween(today, f.weddingDate) : 0
  const moveLate = (ids: string[]) => {
    let prev: ReturnType<typeof moveLateTo> = {}
    update((d) => { prev = moveLateTo(d.tasks, ids, tm, today) })
    sonner.success(`지난 일 ${ids.length}개를 ${monthText(tm)}로 옮겼어요`, {
      action: { label: '되돌리기', onClick: () => update((d) => { for (const t of d.tasks) if (prev[t.id]) { t.month = prev[t.id].month; t.due = prev[t.id].due } }) },
      duration: 6000,
    })
  }
  const plans = [monthPlan(data, tm, today), monthPlan(data, addMonths(tm, 1), today)]
  const planThisMonth = (['groom', 'bride'] as const).some((pid) => saveTarget(f, pid, tm) > 0)
  const saveLine = (['groom', 'bride'] as const).map((pid) => {
    const st = saveState(saveTarget(f, pid, tm), saveActual(f, pid, tm), tm, tm)
    return `${pid === 'groom' ? '신랑' : '신부'} ${st === 'done' ? '✓' : st === 'partial' ? '덜 모음' : '아직'}`
  }).join(' · ')

  return (
    <>
      {/* D-day 한 줄 */}
      <p className="-mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <b className="num font-serif text-[2rem] leading-none tracking-tight text-primary" aria-label={`결혼식까지 ${dday}일`}>{dday > 0 ? `D-${dday}` : dday === 0 ? 'D-Day' : `D+${-dday}`}</b>
        <span className="text-[15px] text-muted-foreground">{formatKoDate(f.weddingDate)} · 문학의집</span>
      </p>

      {/* 돈 세 개: 총 필요한 돈 · 모은 돈 · 더 모을 돈 */}
      <Card className="@container gap-0 overflow-hidden p-0">
        <div className="grid divide-y @min-[690px]:grid-cols-3 @min-[690px]:divide-x @min-[690px]:divide-y-0">
          <div className="grid min-w-0 content-start gap-1 px-4 py-4 @min-[860px]:px-5">
            <span className="text-[15px] font-semibold text-muted-foreground">총 필요한 돈</span>
            <b className="num mb-2 text-[clamp(1.2rem,2.5cqw,1.5rem)] leading-tight tracking-tight">{fmtWon(s.need)}</b>
            {areas.map(a => <MoneyRow key={a.area} label={AREA_LABEL[a.area]} value={fmtWon(a.need)} />)}
            {s.houseNeed > 0 && <span className="text-[13px] text-muted-foreground">보증금 <span className="num">{fmtWon(s.houseNeed)}</span> 포함</span>}
          </div>
          <button type="button" data-money-detail="" onClick={() => goView('money')} className="grid min-w-0 content-start gap-1 px-4 py-4 text-left transition-colors hover:bg-muted/40 @min-[860px]:px-5">
            <span className="flex items-center justify-between gap-1 text-[15px] font-semibold text-muted-foreground">모은 돈<span className="text-[13px] font-semibold text-primary">자금 현황 ›</span></span>
            <b className="num mb-2 text-[clamp(1.2rem,2.5cqw,1.5rem)] leading-tight tracking-tight">{fmtWon(total(s.collected))}</b>
            <MoneyRow label="신랑" value={fmtWon(s.collected.groom)} />
            <MoneyRow label="신부" value={fmtWon(s.collected.bride)} />
            <MoneyRow label="이미 쓴 돈" value={fmtWon(total(s.spent))} />
            {s.houseCollected > 0 && <span className="text-[13px] text-muted-foreground">보증금 <span className="num">{fmtWon(s.houseCollected)}</span> 포함</span>}
          </button>
          <div className="grid min-w-0 content-start gap-1 px-4 py-4 @min-[860px]:px-5">
            <span className="flex items-center gap-1 text-[15px] font-semibold text-muted-foreground">더 모을 돈<MoreInfo s={s} /></span>
            <b className="num mb-2 text-[clamp(1.2rem,2.5cqw,1.5rem)] leading-tight tracking-tight text-primary">{fmtWon(s.moreTotal)}</b>
            {s.monthsLeft > 0 && s.moreTotal > 0 ? <>
              <MoneyRow label="신랑 월 필요액" value={`약 ${fmtWon(s.monthly.groom)}`} />
              <MoneyRow label="신부 월 필요액" value={`약 ${fmtWon(s.monthly.bride)}`} />
              <MoneyRow label="남은 저축 기간" value={s.monthsLeft + '개월'} />
            </> : <>
              <MoneyRow label="신랑" value={fmtWon(s.more.groom)} />
              <MoneyRow label="신부" value={fmtWon(s.more.bride)} />
            </>}
          </div>
        </div>
        <BudgetLine data={data} s={s} onOpen={() => goView('money', 'budget')} />
        {(planThisMonth || s.shortage) && (
          <div className="grid gap-2 border-t px-3 py-3 sm:px-4">
            {planThisMonth && (
              <button type="button" onClick={() => goView('money')} className="flex min-h-10 items-center justify-between gap-2 text-left text-sm text-muted-foreground hover:text-primary">
                <span>{monthText(tm)} 저축 {saveLine}</span><span className="font-semibold text-primary">기록하기 ›</span>
              </button>
            )}
            <ShortageLine s={s} />
          </div>
        )}
      </Card>

      {/* 영역 카드 3개 (비용 합 = 총 필요한 돈) */}
      <div className="grid gap-3 md:grid-cols-3">
        {areas.map((a) => <AreaCard key={a.area} a={a} onClick={() => goView(AREA_VIEW[a.area])} />)}
      </div>

      {/* 이번 달 · 다음 달: 세 영역의 정할 일 · 할 일 · 쓸 돈 (줄마다 영역 꼬리표) */}
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
        {plans.map((pl, i) => (
          <PlanCard key={pl.month} plan={pl} title={i === 0 ? '이번 달' : '다음 달'} today={today}
            onAdd={() => setAddFor(pl.month)}
            onPay={(itemId, paymentId) => setPayFor({ id: itemId, start: { paymentId } })}
            onAddDate={(itemId, amount) => setPayFor({ id: itemId, start: { preset: { kind: '잔금', amount } } })}
            onPaid={(itemId, payment, name) => setPaymentPaid(update, itemId, payment.id, !payment.paid, name, today)}
            onToggle={(t, dn) => toggleTask(update, t.id, dn)} onOpenTask={setOpenTask} onDecide={setDecide}
            goView={goView} onMoveLate={i === 0 ? moveLate : undefined} />
        ))}
      </div>


      {addFor && <AddPlanSheet data={data} month={addFor} open onOpenChange={(o) => !o && setAddFor(null)} update={update} toast={toast} />}
      {decide && (
        <EntitySheet<{ decision: string }> asDialog open onOpenChange={(o) => !o && setDecide(null)} value={{ decision: decide.decision ?? '' }} startInEdit view={null}
          title="정했어요" description={decide.name}
          edit={(d, set) => <TextInput label="정한 내용 (한 줄)" max={100} placeholder="예: A 스튜디오로" value={d.decision} onChange={(v) => set(() => ({ decision: v }))} />}
          onSave={(d) => { update((x) => { const t = x.tasks.find((k) => k.id === decide.id); if (t) { t.status = '완료'; t.decision = d.decision.trim() } }); toast(`‘${decide.name}’ 정했어요`) }} />
      )}
      {openTask && <TaskSheet task={openTask} open onOpenChange={(o) => !o && setOpenTask(null)} update={update} onSkip={() => skipTask(update, openTask)} />}
      {editing && <PaymentEditor row={editing} data={data} update={update} toast={toast} onClose={() => setPayFor(null)} />}
      {payFor && !payFor.start.paymentId && <ItemSheetById data={data} update={update} toast={toast} id={payFor.id} onClose={() => setPayFor(null)} startPayment={payFor.start} />}
    </>
  )
}

/** 줄 끝 작은 회색 영역 꼬리표 */
const Tag = ({ children }: { children: React.ReactNode }) => <span className="shrink-0 whitespace-nowrap text-[13px] font-medium text-muted-foreground">{children}</span>

/** 이번 달 / 다음 달 묶음 */
function PlanCard({ plan, title, today, onAdd, onPay, onAddDate, onPaid, onToggle, onOpenTask, onDecide, goView, onMoveLate }: {
  plan: MonthPlan; title: string; today: string; onAdd: () => void
  onPay: (itemId: string, paymentId: string) => void; onAddDate: (itemId: string, amount: number) => void
  onPaid: (itemId: string, payment: Payment, name: string) => void
  onToggle: (t: Task, done: boolean) => void; onOpenTask: (t: Task) => void; onDecide: (t: Task) => void
  goView: Go
  onMoveLate?: (ids: string[]) => void
}) {
  const empty = !plan.spend.length && !plan.decide.length && !plan.todo.length
  const sub = (label: string, n: number, right?: React.ReactNode) => (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b pb-2">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-primary">{label}<span className="num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs">{n}</span></h4>{right}
    </div>
  )
  // 이번 달 묶음: 지난 일정인데 안 끝난 할 일을 한 번에 이번 달로(선택 모드 없이)
  const late = plan.todo.flatMap((e) => (e.type === 'task' && isLate(e.task, today) ? [e.task.id] : []))
  return (
    <Card className="@container gap-0 px-4 pt-4 pb-2 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex flex-wrap items-baseline gap-x-2 text-[18px] font-bold">{title}<span className="num text-sm font-medium text-muted-foreground">{monthText(plan.month)}</span></h3>
        <Button variant="outline" size="sm" onClick={onAdd}><Plus className="size-4" />추가</Button>
      </div>
      {empty && <p className="py-3 text-[15px] text-muted-foreground">등록된 게 없어요. ‘추가’로 쓸 돈·정할 일·할 일을 적어 두세요.</p>}

      {plan.spend.length > 0 && <>{sub('쓸 돈', plan.spend.length)}
        <ul className="divide-y">
          {plan.spend.map((e) => e.type === 'undated'
            ? <UndatedPaymentRow key={`u-${e.item.id}`} name={e.item.name} kind={e.kind} area={AREA_LABEL[itemArea(e.item)]} amount={e.amount} onAddDate={() => (e.item.linked ? goView('home', 'info') : onAddDate(e.item.id, e.amount))} />
            : (
              <li key={JSON.stringify([e.item.id, e.payment.id])} className="flex items-center gap-3 py-2">
                <button type="button" onClick={() => onPay(e.item.id, e.payment.id)} className="group/pay grid min-h-11 min-w-0 flex-1 gap-1 text-left">
                  <span className="flex flex-wrap justify-between gap-x-3 text-[15px]">
                    <span className="min-w-0 break-keep font-medium [overflow-wrap:anywhere] group-hover/pay:text-primary">{paymentTitle(e.item, e.payment)}</span>
                    <b className="num">{fmtWon(e.payment.amount)}</b>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
                    <span className={cn('num', e.overdue && 'font-semibold text-destructive')}>{formatKoDate(e.payment.dueDate, { year: false, weekday: false })}{e.overdue && ' 기한 지남'}</span>
                    <Tag>{AREA_LABEL[itemArea(e.item)]}</Tag>
                    <span className="break-keep">{paymentMethod(e.payment)} · {PAYER_LABEL[e.payment.paidBy ?? 'both']}</span>
                  </span>
                </button>
                <PaidButton paid={e.payment.paid} onToggle={() => onPaid(e.item.id, e.payment, paymentTitle(e.item, e.payment))} />
              </li>
            ))}
        </ul>
      </>}

      {plan.decide.length > 0 && <>{sub('정할 일', plan.decide.length)}
        <ul className="divide-y">
          {plan.decide.map((e) => e.type === 'trip' ? (
            <li key="trip" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('honeymoon', 'plan')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">
                신혼여행지 정하기 <span className={cn('num text-[13px]', e.due < today ? 'font-semibold text-destructive' : 'text-muted-foreground')}>(마감 {formatKoDate(e.due, { year: false, weekday: false })})</span> <Tag>신혼여행</Tag>
              </button>
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => goView('honeymoon', 'plan')}>정하러 가기</Button>
            </li>
          ) : (
            <li key={e.task.id} className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => onOpenTask(e.task)} className="grid min-h-11 min-w-0 flex-1 gap-1.5 py-2 text-left hover:text-primary">
                <span className="break-keep text-[15px] font-medium [overflow-wrap:anywhere]">{e.task.name}</span>
                <PlanMeta task={e.task} today={today} />
              </button>
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => onDecide(e.task)}>정했어요</Button>
            </li>
          ))}
        </ul>
      </>}

      {plan.todo.length > 0 && <>{sub('할 일', plan.todo.length, onMoveLate && late.length > 0 && (
        <Button variant="outline" size="sm" data-move-late="" onClick={() => onMoveLate(late)}>지난 일 {late.length}개 이번 달로</Button>
      ))}
        <ul className="divide-y">
          {plan.todo.map((e) => e.type === 'homeDates' ? (
            <li key="homeDates" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('home', 'info')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">신혼집 계약금·잔금 날짜 넣기 <Tag>신혼집</Tag></button>
              <span className="shrink-0 text-sm font-semibold text-primary">입력 ›</span>
            </li>
          ) : e.type === 'loan' ? (
            <li key="loan" className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => goView('home', 'info')} className="min-h-11 min-w-0 flex-1 text-left text-[15px] font-medium hover:text-primary">
                전세대출 승인 받기 <span className="num text-[13px] text-muted-foreground">(잔금 {formatKoDate(e.balanceDate, { year: false, weekday: false })})</span> <Tag>신혼집</Tag>
              </button>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </li>
          ) : <CompactTask key={e.task.id} task={e.task} today={today} onToggle={(dn) => onToggle(e.task, dn)} onOpen={() => onOpenTask(e.task)} />)}
        </ul>
      </>}

    </Card>
  )
}

function PlanMeta({ task, today }: { task: Task; today: string }) {
  const late = isLate(task, today)
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 [&>span]:flex-wrap [&>span]:shrink">
      <Tag>{taskTag(task)}</Tag>
      <TaskBadges task={task} schedule={late || task.due ? scheduleText(task, today) : ''} late={late} />
    </span>
  )
}

function CompactTask({ task: x, today, onToggle, onOpen }: { task: Task; today: string; onToggle: (done: boolean) => void; onOpen: () => void }) {
  const done = x.status === '완료'
  return (
    <li className="flex min-h-12 items-start py-1 @min-[390px]:items-center">
      <label className="-ml-2 grid h-9 w-11 shrink-0 cursor-pointer place-items-center @min-[390px]:h-11">
        <Checkbox checked={done} onCheckedChange={(c) => onToggle(!!c)} aria-label={`${x.name} 완료`} className="size-5" />
      </label>
      <button type="button" onClick={onOpen} className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-x-3 gap-y-1 py-1.5 text-left hover:text-primary @min-[390px]:flex-row @min-[390px]:items-center @min-[390px]:justify-between">
        <span className={cn('min-w-0 break-keep text-[15px] font-medium [overflow-wrap:anywhere]', done && 'text-muted-foreground line-through')}>{x.name}</span>
        <span className="max-w-full shrink-0"><PlanMeta task={x} today={today} /></span>
      </button>
    </li>
  )
}
