import { CalendarArrowDown, CalendarDays, ChevronLeft, ChevronRight, CircleSlash, MoreHorizontal, Plus, Search, X } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useEffect, useMemo, useState } from 'react'
import { toast as sonner } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { AddPlanSheet, type AddKind } from '../components/AddPlanSheet'
import { setPaymentPaid } from '../components/common'
import { EntitySheet, PanelSheet } from '../components/EntitySheet'
import { CalendarPanel, CalendarPopup, TextInput } from '../components/form'
import { ItemSheetById, PaidButton, UndatedPaymentRow } from '../components/ItemSheet'
import { monthStats } from '../components/MonthCard'
import { TaskSheet } from '../components/TaskSheet'
import { formatKoDate } from '../lib/dates'
import { MONTHS, TASK_CATEGORIES } from '../lib/defaults'
import { listPayments, paymentsInMonth } from '../lib/finance/payments'
import { fmtWon } from '../lib/money'
import { longMonth, monthOf, monthText, todayStr } from '../lib/months'
import { undatedToShow } from '../lib/plan'
import { isClosedTask, isOverdueTask, moveTasks, skipTasks } from '../lib/tasks'
import type { Payment, Task } from '../lib/types'
import type { ViewProps } from './types'

const ALL = '전체'

/** 할 일 한 줄: 체크 · (최우선이면 빨간 점) 제목 · 오른쪽(휴대폰은 아래) 작은 회색 분류 */
function TaskRow({ task: t, checked, onCheck, onOpen, flash, extra, selectLabel }: {
  task: Task; checked: boolean; onCheck: (v: boolean) => void; onOpen: () => void; flash?: boolean; extra?: React.ReactNode; selectLabel?: string
}) {
  const done = t.status === '완료'
  return (
    <li data-task-due={t.due || undefined} className={cn('group/row flex min-h-12 items-center gap-1 rounded-md transition-colors duration-500', flash && 'bg-primary/10 ring-2 ring-primary/40')}>
      <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
        <Checkbox className="size-6" checked={checked} onCheckedChange={(c) => onCheck(!!c)} aria-label={selectLabel ?? `${t.name} 완료`} />
      </label>
      <button type="button" onClick={onOpen} className="group/t flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-0.5 py-1 text-left sm:flex-row sm:items-center sm:gap-3">
        <span className={cn('flex min-w-0 flex-1 items-center gap-2 text-[15px] font-medium group-hover/t:text-primary', done && 'text-muted-foreground line-through')}>
          {t.priority === '최우선' && <span className="size-2 shrink-0 rounded-full bg-destructive" role="img" aria-label="최우선" />}
          <span className="min-w-0">{t.name}{t.kind === '정할 일' && done && t.decision && <span className="ml-1 text-sm font-normal text-muted-foreground">· {t.decision}</span>}</span>
        </span>
        <span className="shrink-0 text-[13px] text-muted-foreground">{t.category}{t.due && ` · ${formatKoDate(t.due, { year: false, weekday: false })}`}</span>
      </button>
      {extra}
    </li>
  )
}

/** 체크리스트: 머리(달 이동·찾기) → 밀린 일(늘 펼침) → 이 달(정할 일 / 할 일 / 쓸 돈) */
export function Monthly({ data, update, toast, month, setMonth }: ViewProps & { month: string; setMonth: (m: string) => void }) {
  const today = todayStr()
  const thisMonth = monthOf(today)
  const [openTask, setOpenTask] = useState<Task | null>(null)
  const [decide, setDecide] = useState<Task | null>(null)
  const [addKind, setAddKind] = useState<AddKind | null>(null)
  const [payFor, setPayFor] = useState<{ id: string; start: { preset?: Partial<Payment>; paymentId?: string } } | null>(null)
  const [findOpen, setFindOpen] = useState(false)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState(ALL)
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [undatedOpen, setUndatedOpen] = useState(false)
  const [flash, setFlash] = useState('')

  const mi = MONTHS.indexOf(month)
  const query = q.trim().toLowerCase()
  const match = (t: Task) => (cat === ALL || t.category === cat) && (!query || t.name.toLowerCase().includes(query) || (t.notes || '').toLowerCase().includes(query))
  const overdue = data.tasks.filter((t) => isOverdueTask(t, thisMonth) && match(t)).sort((a, b) => a.month.localeCompare(b.month))
  const inMonth = data.tasks.filter((t) => t.month === month && t.status !== '해당 없음' && match(t))
  const decides = inMonth.filter((t) => t.kind === '정할 일')
  const todos = inMonth.filter((t) => t.kind !== '정할 일')
  const pays = paymentsInMonth(data.budget, month).filter((x) => x.payment.dueDate || x.payment.paidDate)
  const undated = undatedToShow(data.budget)
  const s = monthStats(data.tasks, month)
  const filtered = !!query || cat !== ALL

  // 머리 달력: 날짜를 고르면 그 달로 가서 그날 마감인 할 일로 스크롤·잠깐 강조
  const markedDays = useMemo(() => new Set([...data.tasks.map((t) => t.due), ...listPayments(data.budget).map((x) => x.date)].filter(Boolean)), [data])
  const pickDay = (v: string) => { setMonth(monthOf(v)); setFlash(v) }
  useEffect(() => {
    if (!flash) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const raf = requestAnimationFrame(() => document.querySelector(`[data-task-due="${flash}"]`)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }))
    const t = setTimeout(() => setFlash(''), 2200)
    return () => { cancelAnimationFrame(raf); clearTimeout(t) }
  }, [flash])

  const toggle = (t: Task, v: boolean) => {
    if (t.kind === '정할 일' && v) { setDecide(t); return }
    update((d) => { const x = d.tasks.find((k) => k.id === t.id); if (x) x.status = v ? '완료' : '진행 중' })
  }
  const moveToThis = (ids: string[]) => {
    let prev: Record<string, string> = {}
    update((d) => { prev = moveTasks(d.tasks, ids, thisMonth) })
    sonner.success(`${ids.length}개를 ${monthText(thisMonth)}로 옮겼어요`, { action: { label: '되돌리기', onClick: () => update((d) => { for (const t of d.tasks) if (prev[t.id]) t.month = prev[t.id] }) }, duration: 6000 })
  }
  const skip = (ids: string[]) => {
    let prev: Record<string, string> = {}
    update((d) => { prev = skipTasks(d.tasks, ids) })
    sonner.success(`${ids.length}개를 ‘안 해도 됨’으로 했어요`, { action: { label: '되돌리기', onClick: () => update((d) => { for (const t of d.tasks) if (prev[t.id] !== undefined) t.status = prev[t.id] }) }, duration: 6000 })
  }
  const groupHead = (label: string, n: number) => <h4 className="mt-3 text-sm font-bold text-muted-foreground first:mt-0">{label} <span className="num font-normal">{n}</span></h4>
  const addRow = (kind: AddKind) => (
    <button type="button" onClick={() => setAddKind(kind)} className="flex min-h-11 w-full items-center gap-2 px-2 text-left text-[15px] font-semibold text-primary hover:bg-muted/50">
      <Plus className="size-4" aria-hidden />{kind} 추가
    </button>
  )
  const empty = <li className="px-2 py-2 text-[15px] text-muted-foreground">없어요</li>

  return (
    <>
      {/* 머리: ‹ 📅 2026년 12월 › + 찾기 */}
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="이전 달" disabled={mi <= 0} onClick={() => setMonth(MONTHS[mi - 1])}><ChevronLeft className="size-5" /></Button>
        <CalendarPopup title="날짜로 이동"
          trigger={({ ref, onClick, open }) => (
            <Button ref={ref} type="button" variant="ghost" data-header-calendar="" aria-expanded={open} aria-label={`${longMonth(month)} · 달력에서 날짜 고르기`} onClick={onClick} className="gap-2 px-3 text-[17px] font-bold">
              <CalendarDays className="size-5 shrink-0 text-muted-foreground" aria-hidden /><span className="num">{longMonth(month)}</span>
            </Button>
          )}>
          {(close) => <CalendarPanel initialMonth={month} from={MONTHS[0]} to={MONTHS[MONTHS.length - 1]} marks={(v) => markedDays.has(v)} onPick={(v) => { pickDay(v); close() }} />}
        </CalendarPopup>
        <Button variant="ghost" size="icon" aria-label="다음 달" disabled={mi >= MONTHS.length - 1} onClick={() => setMonth(MONTHS[mi + 1])}><ChevronRight className="size-5" /></Button>
        <Button variant={findOpen || filtered ? 'secondary' : 'ghost'} size="icon" className="ml-auto" aria-label="찾기·분류" aria-pressed={findOpen} onClick={() => setFindOpen(!findOpen)}>
          {findOpen ? <X className="size-5" /> : <Search className="size-5" />}
        </Button>
      </div>
      {findOpen && (
        <div className="-mt-3 grid gap-2">
          <Input type="search" autoFocus placeholder="할 일 찾기…" aria-label="할 일 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
          <div role="radiogroup" aria-label="분류" className="flex flex-wrap gap-2">
            {[ALL, ...TASK_CATEGORIES].map((o) => (
              <button key={o} type="button" role="radio" aria-checked={cat === o} onClick={() => setCat(o)}
                className={cn('h-9 rounded-full border px-3.5 text-sm font-semibold', cat === o ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}>{o}</button>
            ))}
            {filtered && <Button variant="ghost" size="sm" onClick={() => { setQ(''); setCat(ALL) }}>지우기</Button>}
          </div>
        </div>
      )}

      {/* 밀린 일: 이번 달보다 앞선 달의 안 끝난 일 — 늘 펼침, 0이면 숨김 */}
      {overdue.length > 0 && (
        <Card className="gap-1 border-warning/30 p-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[17px] font-bold text-warning">밀린 일 <span className="num">{overdue.length}</span></h3>
            {selecting ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={!picked.length} onClick={() => { skip(picked); setPicked([]); setSelecting(false) }}>고른 {picked.length}개 안 해도 됨</Button>
                <Button size="sm" variant="ghost" onClick={() => { setPicked([]); setSelecting(false) }}>취소</Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => moveToThis(overdue.map((t) => t.id))}>모두 이번 달로</Button>
                <Button size="sm" variant="ghost" onClick={() => setSelecting(true)}>골라서 안 해도 됨</Button>
              </div>
            )}
          </div>
          <ul className="divide-y">
            {overdue.map((t) => (
              <TaskRow key={t.id} task={t} onOpen={() => setOpenTask(t)}
                checked={selecting ? picked.includes(t.id) : isClosedTask(t)}
                selectLabel={selecting ? `${t.name} 고르기` : undefined}
                onCheck={(v) => (selecting ? setPicked((p) => (v ? [...p, t.id] : p.filter((x) => x !== t.id))) : toggle(t, v))}
                extra={!selecting && <>
                  {/* PC: 줄에 마우스를 올리거나 포커스가 가면 보임(키보드로도 닿음) */}
                  <span className="hidden shrink-0 gap-1 opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 lg:flex">
                    <Button size="sm" variant="outline" className="h-9 bg-card" aria-label={`${t.name} 이번 달로`} onClick={() => moveToThis([t.id])}>이번 달로</Button>
                    <Button size="sm" variant="ghost" className="h-9" aria-label={`${t.name} 안 해도 됨`} onClick={() => skip([t.id])}>안 해도 됨</Button>
                  </span>
                  {/* 휴대폰·태블릿: ⋯ 하나로 두 동작 */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="ghost" className="shrink-0 lg:hidden" aria-label={`${t.name} 처리 방법`}><MoreHorizontal className="size-5" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem onSelect={() => moveToThis([t.id])}><CalendarArrowDown />이번 달로</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => skip([t.id])}><CircleSlash />안 해도 됨</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>} />
            ))}
          </ul>
        </Card>
      )}

      {/* 이 달: 정할 일 / 할 일 / 쓸 돈 */}
      <Card className="gap-1 p-4 sm:px-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[17px] font-bold">{month === thisMonth ? <>이번 달 <span className="text-[15px] font-semibold text-muted-foreground">{monthText(month)}</span></> : longMonth(month)}</h3>
          <span className="num text-sm text-muted-foreground">{s.done}/{s.total} 완료</span>
        </div>

        {groupHead('정할 일', decides.length)}
        <ul className="divide-y">{decides.length ? decides.map((t) => <TaskRow key={t.id} task={t} flash={!!flash && t.due === flash} checked={t.status === '완료'} onCheck={(v) => toggle(t, v)} onOpen={() => setOpenTask(t)} />) : empty}</ul>
        {addRow('정할 일')}

        {groupHead('할 일', todos.length)}
        <ul className="divide-y">{todos.length ? todos.map((t) => <TaskRow key={t.id} task={t} flash={!!flash && t.due === flash} checked={t.status === '완료'} onCheck={(v) => toggle(t, v)} onOpen={() => setOpenTask(t)} />) : empty}</ul>
        {addRow('할 일')}

        {groupHead('쓸 돈', pays.length)}
        <ul className="divide-y">
          {pays.length ? pays.map(({ item, payment }) => (
            <li key={payment.id} className="flex min-h-12 items-center gap-2 py-1">
              <button type="button" onClick={() => setPayFor({ id: item.id, start: { paymentId: payment.id } })} className="group/pay flex min-h-11 min-w-0 flex-1 items-center gap-3 px-2 text-left">
                <span className={cn('num w-14 shrink-0 text-sm', !payment.paid && payment.dueDate < today ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{formatKoDate(payment.paid ? payment.paidDate || payment.dueDate : payment.dueDate, { year: false, weekday: false })}</span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium group-hover/pay:text-primary">{item.name} <span className="text-muted-foreground">{payment.kind}</span></span>
                <b className="num shrink-0 text-[15px]">{fmtWon(payment.amount)}</b>
              </button>
              <PaidButton paid={payment.paid} onToggle={() => setPaymentPaid(update, item.id, payment.id, !payment.paid, `${item.name} ${payment.kind}`, today)} />
            </li>
          )) : empty}
        </ul>
        {undated.length > 0 && (
          <button type="button" onClick={() => setUndatedOpen(true)} className="flex min-h-11 w-full items-center justify-between gap-2 px-2 text-left text-[15px] text-muted-foreground hover:text-primary">
            <span>날짜 미정 결제 {undated.length}건 · <b className="num text-foreground">{fmtWon(undated.reduce((t, u) => t + u.amount, 0))}</b></span><span className="text-sm font-semibold text-primary">자세히 ›</span>
          </button>
        )}
        {addRow('쓸 돈')}
      </Card>

      <PanelSheet open={undatedOpen} onOpenChange={setUndatedOpen} title="날짜 미정 결제" description="날짜를 넣으면 그 달 쓸 돈에 들어가요">
        <ul className="divide-y">
          {undated.map((u) => <UndatedPaymentRow key={u.item.id} name={u.item.name} kind={u.kind} amount={u.amount} onAddDate={() => { setUndatedOpen(false); setPayFor({ id: u.item.id, start: { preset: { kind: '잔금', amount: u.amount } } }) }} />)}
        </ul>
      </PanelSheet>

      {addKind && <AddPlanSheet data={data} month={month} initialKind={addKind} open onOpenChange={(o) => !o && setAddKind(null)} update={update} toast={toast} />}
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
