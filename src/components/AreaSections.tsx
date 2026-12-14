import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast as sonner } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { EntitySheet, PanelSheet } from './EntitySheet'
import { DateInput, MoneyInput, SelectBox, TextInput } from './form'
import { ItemSheetById } from './ItemSheet'
import { PayerPicker } from './PayerPicker'
import { TaskSheet } from './TaskSheet'
import { addAreaMoney, AREA_LABEL, AREA_TASK_CATEGORY, areaCategories, areaItems, areaSummary, areaTasks, HOME_TOPIC_LABEL, isLate, MONEY_TASK_CATEGORY, scheduleText as scheduleTextOf, sortTasks, type Area } from '../lib/areas'
import { formatKoDate } from '../lib/dates'
import { itemAmounts } from '../lib/finance/budget'
import { uid } from '../lib/format'
import { fmtWon, isBlank, won } from '../lib/money'
import { monthOf, monthText, todayStr } from '../lib/months'
import { skipTasks } from '../lib/tasks'
import { checkText } from '../lib/validate'
import type { BudgetItem, HomeTopic, Payer, PaymentKind, PlannerData, Task, TaskKind, TripTask, WonOrBlank } from '../lib/types'
import type { ViewProps } from '../views/types'

const PAYER: Record<Payer, string> = { groom: '신랑', bride: '신부', both: '같이' }

/** 섹션 머리: 제목(17px) + 오른쪽 동작 */
export function SectionHead({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-2">
      <h3 className="text-[17px] font-bold">{title}</h3>
      {children && <div className="flex shrink-0 items-center gap-1">{children}</div>}
    </div>
  )
}
/** 시트를 여는 한 줄: 제목 · 오른쪽 값 · › */
export function OpenRow({ title, value, sub, onClick, dot, className, ...rest }: { title: React.ReactNode; value?: React.ReactNode; sub?: React.ReactNode; onClick: () => void; dot?: boolean; className?: string } & Record<`data-${string}`, string>) {
  return (
    <button type="button" onClick={onClick} {...rest} className={cn('group/o flex min-h-12 w-full items-center gap-3 py-2 text-left', className)}>
      <span className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-medium group-hover/o:text-primary">
        <span className="min-w-0">{title}</span>
        {dot && <span className="size-2 shrink-0 rounded-full bg-warning" role="img" aria-label="확인 필요" />}
      </span>
      {(value || sub) && <span className="grid shrink-0 justify-items-end">{value && <span className="num text-[15px] font-semibold">{value}</span>}{sub && <span className="num text-[13px] text-muted-foreground">{sub}</span>}</span>}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  )
}
/** 줄 끝 "+ 추가" 한 줄 */
export function AddRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-11 w-full items-center gap-2 text-left text-[15px] font-semibold text-primary hover:bg-muted/50">
      <Plus className="size-4" aria-hidden />{label}
    </button>
  )
}

/** 영역 화면 머리 아래 한 줄: "할 일 n/m · 비용 X원 · 낼 돈 Y원" */
export function AreaSummaryLine({ data, area }: { data: PlannerData; area: Area }) {
  const a = areaSummary(data, area, todayStr())
  const b = 'num font-semibold text-foreground'
  return (
    // 항목 단위로만 줄바꿈: 각 항목은 nowrap, 구분점은 다음 항목 앞에 붙여 줄 끝에 '·'가 남지 않게
    <span data-area-summary="" className="flex flex-wrap gap-x-1.5">
      <span className="whitespace-nowrap">할 일 <b className={b}>{a.done}/{a.total}</b></span>
      <span className="whitespace-nowrap"><span aria-hidden>· </span>비용 <b className={b}>{fmtWon(a.need)}</b></span>
      <span className="whitespace-nowrap"><span aria-hidden>· </span>낼 돈 <b className={b}>{fmtWon(a.left)}</b></span>
    </span>
  )
}

/** 할 일 한 줄: 체크 · (최우선이면 빨간 점) 제목 · 오른쪽 작은 글씨(달·마감일) */
export function TaskRow({ task: t, checked, onCheck, onOpen, extra, selectLabel, meta, metaTone, select }: {
  task: Task; checked: boolean; onCheck: (v: boolean) => void; onOpen: () => void; extra?: React.ReactNode; selectLabel?: string; meta?: string
  metaTone?: 'warning'
  /** 고르기 모드: 'off' 안 고름(줄 배경 강조), 'on' 고름(강조색) */
  select?: 'off' | 'on'
}) {
  const done = t.status === '완료'
  const right = meta ?? (t.due ? formatKoDate(t.due, { year: false, weekday: false }) : '')
  return (
    <li data-select={select} className={cn('group/row flex min-h-12 items-center gap-1 rounded-md transition-colors',
      select === 'off' && 'my-1 bg-muted/70', select === 'on' && 'my-1 bg-primary/10 ring-2 ring-primary/50')}>
      <label className="-ml-2 grid size-11 shrink-0 cursor-pointer place-items-center">
        <Checkbox className="size-6" checked={checked} onCheckedChange={(c) => onCheck(!!c)} aria-label={selectLabel ?? `${t.name} 완료`} />
      </label>
      <button type="button" onClick={onOpen} className="group/t flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1 text-left">
        <span className={cn('flex min-w-0 flex-1 items-center gap-2 text-[15px] font-medium group-hover/t:text-primary', done && 'text-muted-foreground line-through')}>
          {t.priority === '최우선' && <span className="size-2 shrink-0 rounded-full bg-destructive" role="img" aria-label="최우선" />}
          <span className="min-w-0">{t.kind === '정할 일' && <span className="mr-1 text-sm font-semibold text-muted-foreground">정할 일 ·</span>}{t.name}{t.kind === '정할 일' && done && t.decision && <span className="ml-1 text-sm font-normal text-muted-foreground">· {t.decision}</span>}</span>
        </span>
        {right && <span className={cn('num shrink-0 text-[13px]', metaTone === 'warning' ? 'font-semibold text-warning' : 'text-muted-foreground')}>{right}</span>}
      </button>
      {extra}
    </li>
  )
}

/** 신혼여행 준비할 것 한 줄(날짜 없는 할 일): 체크 · 제목 — 누르면 이름·메모 시트 */
function TripRow({ t, onCheck, onOpen }: { t: TripTask; onCheck: (v: boolean) => void; onOpen: () => void }) {
  return (
    <li className="flex min-h-12 items-center gap-1">
      <label className="-ml-2 grid size-11 shrink-0 cursor-pointer place-items-center">
        <Checkbox className="size-6" checked={t.done} onCheckedChange={(c) => onCheck(!!c)} aria-label={`${t.name} 완료`} />
      </label>
      <button type="button" onClick={onOpen} className={cn('min-h-11 min-w-0 flex-1 py-1 text-left text-[15px] font-medium hover:text-primary', t.done && 'text-muted-foreground line-through')}>{t.name}</button>
    </li>
  )
}

/** 일정 글씨는 lib의 같은 함수 하나(영역 화면·대시보드·시트) */
export const scheduleText = (t: Pick<Task, 'due' | 'month'>, today = todayStr()) => scheduleTextOf(t, today)

/** 안 해도 됨 + 되돌리기 토스트 (영역 화면·대시보드 시트 공통) */
export function skipTask(update: ViewProps['update'], t: Task) {
  let prev: Record<string, string> = {}
  update((d) => { prev = skipTasks(d.tasks, [t.id]) })
  sonner.success(`‘${t.name}’을 ‘안 해도 됨’으로 했어요`, { action: { label: '되돌리기', onClick: () => update((d) => { for (const x of d.tasks) if (prev[x.id] !== undefined) x.status = prev[x.id] }) }, duration: 6000 })
}

/**
 * 할 일 한 목록(오너 결정 2026-12-14): 안 끝난 것 일정순 → 끝난 것 맨 아래(취소선). 오른쪽에 일정, 지난 일정인데 안 끝났으면 주황.
 * 일정·안 해도 됨은 줄을 눌러 시트에서. 신혼여행은 날짜 없는 '준비할 것'을 같은 목록에 합친다.
 * area가 null이면 자금 할 일. filter로 신혼집 주제만 골라 볼 수 있다(추가할 때 그 주제로).
 */
export function TaskList({ data, update, toast, area, filter, homeTopic, title = '할 일', footer }: ViewProps & {
  area: Area | null; filter?: (t: Task) => boolean; homeTopic?: HomeTopic; title?: string
  /** 카드 맨 아래 작은 줄(예: 체크리스트 묶음이 없을 때 '+ 체크리스트 묶음 추가') */
  footer?: React.ReactNode
}) {
  const today = todayStr()
  const tm = monthOf(today)
  const [openTask, setOpenTask] = useState<Task | null>(null)
  const [decide, setDecide] = useState<Task | null>(null)
  const [openTrip, setOpenTrip] = useState<TripTask | null>(null)
  const [adding, setAdding] = useState(false)
  const list = sortTasks(areaTasks(data.tasks, area).filter((t) => !filter || filter(t)))
  const open = list.filter((t) => t.status !== '완료'), done = list.filter((t) => t.status === '완료')
  const trip = area === 'trip' ? data.tripTasks : []
  const doneCount = done.length + trip.filter((t) => t.done).length
  const totalCount = list.length + trip.length

  const toggle = (t: Task, v: boolean) => {
    if (t.kind === '정할 일' && v) { setDecide(t); return }
    update((d) => { const x = d.tasks.find((k) => k.id === t.id); if (x) x.status = v ? '완료' : '진행 중' })
  }
  const toggleTrip = (id: string, v: boolean) => update((d) => { const x = d.tripTasks.find((k) => k.id === id); if (x) x.done = v })
  const skip = (t: Task) => skipTask(update, t)
  const row = (t: Task) => (
    <TaskRow key={t.id} task={t} checked={t.status === '완료'} onCheck={(v) => toggle(t, v)} onOpen={() => setOpenTask(t)}
      meta={scheduleText(t, today)} metaTone={isLate(t, today) ? 'warning' : undefined} />
  )

  return (
    <Card className="gap-0 p-4 sm:px-5">
      <SectionHead title={<>{title} <span className="num text-sm font-normal text-muted-foreground">{doneCount}/{totalCount}</span></>}>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus className="size-4" />추가</Button>
      </SectionHead>
      <ul className="divide-y">
        {open.map(row)}
        {trip.filter((t) => !t.done).map((t) => <TripRow key={t.id} t={t} onCheck={(v) => toggleTrip(t.id, v)} onOpen={() => setOpenTrip(t)} />)}
        {done.map(row)}
        {trip.filter((t) => t.done).map((t) => <TripRow key={t.id} t={t} onCheck={(v) => toggleTrip(t.id, v)} onOpen={() => setOpenTrip(t)} />)}
        {totalCount === 0 && <li className="py-3 text-[15px] text-muted-foreground">아직 없어요</li>}
      </ul>
      {footer}

      {adding && <AddTaskSheet data={data} update={update} toast={toast} category={area ? AREA_TASK_CATEGORY[area] : MONEY_TASK_CATEGORY} homeTopic={homeTopic} month={tm} onClose={() => setAdding(false)} />}
      {decide && (
        <EntitySheet<{ decision: string }> asDialog open onOpenChange={(o) => !o && setDecide(null)} value={{ decision: decide.decision ?? '' }} startInEdit view={null}
          title="정했어요" description={decide.name}
          edit={(d, set) => <TextInput label="정한 내용 (한 줄)" max={100} placeholder="예: A 스튜디오로" value={d.decision} onChange={(v) => set(() => ({ decision: v }))} />}
          onSave={(d) => { update((x) => { const t = x.tasks.find((k) => k.id === decide.id); if (t) { t.status = '완료'; t.decision = d.decision.trim() } }); toast(`‘${decide.name}’ 정했어요`) }} />
      )}
      {openTask && <TaskSheet task={openTask} open onOpenChange={(o) => !o && setOpenTask(null)} update={update} onSkip={() => skip(openTask)} />}
      {openTrip && (
        <EntitySheet<TripTask> asDialog open onOpenChange={(o) => !o && setOpenTrip(null)} value={openTrip} startInEdit view={null} title="준비할 것"
          validate={(d) => [checkText(d.name, { required: true, max: 80, label: '항목' }).error].filter((e): e is string => !!e)}
          edit={(d, set) => <>
            <TextInput label="항목" required max={80} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
            <TextInput label="메모" max={200} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
          </>}
          onSave={(r) => update((d) => { const x = d.tripTasks.find((k) => k.id === r.id); if (x) { x.name = checkText(r.name, { max: 80 }).value; x.notes = r.notes } })}
          onDelete={() => update((d) => { d.tripTasks = d.tripTasks.filter((k) => k.id !== openTrip.id) })} deleteConfirm={`‘${openTrip.name}’ 항목을 지워요.`} />
      )}
    </Card>
  )
}

interface TaskDraft { name: string; due: string; kind: TaskKind; priority: string; notes: string }
/** 할 일 추가: 제목 + 일정 두 칸. 분류(영역)·신혼집 주제는 자동, 종류·우선순위·메모는 아래 작게 */
function AddTaskSheet({ update, toast, category, homeTopic, month, onClose }: ViewProps & { category: string; homeTopic?: HomeTopic; month: string; onClose: () => void }) {
  return (
    <EntitySheet<TaskDraft> asDialog open onOpenChange={(o) => !o && onClose()} value={{ name: '', due: '', kind: '할 일', priority: '보통', notes: '' }} startInEdit view={null} title="할 일 추가"
      validate={(d) => [checkText(d.name, { required: true, max: 80, label: '할 일' }).error].filter((e): e is string => !!e)}
      edit={(d, set) => <>
        <TextInput label="할 일" required max={80} placeholder="예: 청첩장 문구 정리" value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
        <DateInput label="일정" placeholder="비우면 이번 달" value={d.due} onChange={(v) => set((x) => ({ ...x, due: v }))} />
        <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
          <SelectBox label="종류" value={d.kind} onChange={(v) => set((x) => ({ ...x, kind: v as TaskKind }))} options={['할 일', '정할 일']} />
          <SelectBox label="우선순위" value={d.priority} onChange={(v) => set((x) => ({ ...x, priority: v }))} options={['최우선', '높음', '보통']} />
        </div>
        <TextInput label="메모" max={200} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
      </>}
      onSave={(d) => {
        const name = checkText(d.name, { max: 80 }).value
        update((x) => { x.tasks.push({ id: uid('t'), month: d.due ? monthOf(d.due) : month, category, name, priority: d.priority, status: '미확인', due: d.due, notes: d.notes.trim(), kind: d.kind, ...(homeTopic ? { homeTopic } : {}) }) })
        toast(`‘${name}’을 추가했어요`)
      }} />
  )
}

/** 체크리스트 묶음: 묶음마다 한 줄 "계약서 쓸 때 0/5 ›" → 시트에서 체크·추가·고치기·지우기. 끝에 "+ 묶음 추가" 한 줄 */
export interface CheckGroup { key: string; name: string; done: number; total: number; content: React.ReactNode; actions?: React.ReactNode }
export function ChecklistGroups({ groups, footer, title = '체크리스트' }: { groups: CheckGroup[]; footer?: React.ReactNode; title?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const cur = groups.find((g) => g.key === open)
  if (!groups.length && !footer) return null
  return (
    <Card className="gap-0 p-4 sm:px-5">
      <SectionHead title={title} />
      <div className="divide-y">
        {groups.map((g) => <OpenRow key={g.key} data-group={g.key} title={g.name} value={<span className={cn(g.total > 0 && g.done === g.total && 'text-success')}>{g.done}/{g.total}</span>} onClick={() => setOpen(g.key)} />)}
      </div>
      {footer}
      <PanelSheet open={!!cur} onOpenChange={(o) => !o && setOpen(null)} title={cur?.name ?? ''} description={cur ? `${cur.done}/${cur.total} 완료` : undefined}>
        {cur?.actions && <div className="flex flex-wrap gap-2">{cur.actions}</div>}
        {cur?.content}
      </PanelSheet>
    </Card>
  )
}

/** 다음에 낼(안 낸) 결제, 없으면 마지막에 낸 결제 */
function nextPay(i: BudgetItem) {
  const open = i.payments.filter((p) => !p.paid).sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))[0]
  return open ?? i.payments.filter((p) => p.paid).sort((a, b) => (b.paidDate || b.dueDate).localeCompare(a.paidDate || a.dueDate))[0]
}
const needsCheck = (i: BudgetItem) => !!i.needsCheck || i.payments.some((p) => p.needsCheck)

/** 비용 한 줄: 항목 · 금액. 값이 있을 때만 보조 줄(결제일 · 낸 사람), 낸 것은 "다 냄"/"X원 냄" */
export function CostRow({ item: i, onOpen }: { item: BudgetItem; onOpen: () => void }) {
  const a = itemAmounts(i)
  const p = nextPay(i)
  const today = todayStr()
  const allPaid = a.base > 0 && a.paid >= a.base
  const date = p ? (p.paid ? p.paidDate || p.dueDate : p.dueDate) : ''
  const late = p && !p.paid && p.dueDate && p.dueDate < today
  const sub = [date && `${formatKoDate(date, { year: false, weekday: false })}${p?.paid ? ' 냄' : ''}`, p && p.paidBy && PAYER[p.paidBy]].filter(Boolean).join(' · ')
  return (
    <li>
      <button type="button" onClick={onOpen} className={cn('group/m flex min-h-12 w-full items-center gap-3 py-2 text-left', a.excluded && 'opacity-60')}>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[15px] font-medium group-hover/m:text-primary">
            <span className="min-w-0">{i.name}</span>
            {needsCheck(i) && <span className="size-2 shrink-0 rounded-full bg-warning" role="img" aria-label="확인 필요" />}
          </span>
          {sub && <span className={cn('block text-[13px]', late ? 'font-semibold text-warning' : 'text-muted-foreground')}>{sub}</span>}
        </span>
        <span className="grid shrink-0 justify-items-end">
          <b className="num text-[15px] font-semibold">{a.excluded ? '예식장 계약에 포함' : a.base ? fmtWon(a.base) : '—'}</b>
          {allPaid ? <span className="text-[13px] font-semibold text-success">다 냄</span> : a.paid > 0 ? <span className="num text-[13px] text-success">{fmtWon(a.paid)} 냄</span> : null}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </li>
  )
}

/**
 * 비용: 대분류마다 한 줄("결혼식 본식 19,030,000원 ›", 낸 돈이 있으면 작게 "500,000원 냄") → 시트에서 세부 항목·추가·편집.
 * items를 주면(신혼집 주제 탭) 대분류 없이 항목 줄을 바로 보인다.
 */
export function AreaCost({ data, update, toast, area, items, homeTopic, onOpenItem, onEditBudget, categoryExtra, title = '비용' }: ViewProps & {
  area: Area; items?: BudgetItem[]; homeTopic?: HomeTopic
  onOpenItem?: (item: BudgetItem) => boolean | void; onEditBudget?: (categoryId: string) => void
  categoryExtra?: (categoryId: string) => React.ReactNode; title?: string
}) {
  const [openItem, setOpenItem] = useState<string | null>(null)
  const [openCat, setOpenCat] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ categoryId?: string } | null>(null)
  const all = areaItems(data, area).sort((a, b) => a.order - b.order)
  const cats = [...data.budget.categories].sort((a, b) => a.order - b.order)
  const groups = cats.map((c) => ({ c, list: all.filter((i) => i.categoryId === c.id) })).filter((x) => x.list.length > 0)
  const open = (i: BudgetItem) => { if (onOpenItem?.(i)) return; setOpenItem(i.id) }
  const sum = (l: BudgetItem[]) => l.reduce((t, i) => t + itemAmounts(i).effective, 0)
  const paid = (l: BudgetItem[]) => l.reduce((t, i) => t + itemAmounts(i).paid, 0)
  const cur = groups.find((g) => g.c.id === openCat)
  // 대분류가 하나뿐이면(신혼여행) 항목 줄을 바로
  const direct = items ?? (groups.length === 1 ? groups[0].list : null)
  const addCategory = homeTopic === 'furniture' ? 'c-furnish' : homeTopic ? 'c-move' : undefined

  return (
    <Card className="gap-0 p-4 sm:px-5">
      <SectionHead title={<>{title} <span className="num text-sm font-normal text-muted-foreground">{fmtWon(sum(direct ?? all))}</span></>}>
        <Button variant="outline" size="sm" onClick={() => setAdding({ categoryId: addCategory })}><Plus className="size-4" />추가</Button>
      </SectionHead>
      {direct ? (
        <ul className="divide-y">
          {direct.map((i) => <CostRow key={i.id} item={i} onOpen={() => open(i)} />)}
          {direct.length === 0 && <li className="py-3 text-[15px] text-muted-foreground">아직 없어요. ‘추가’로 적어 두세요.</li>}
        </ul>
      ) : (
        <div className="divide-y">
          {groups.map(({ c, list }) => {
            const p = paid(list)
            return <OpenRow key={c.id} data-category={c.id} title={c.name} dot={list.some(needsCheck)} value={fmtWon(sum(list))} sub={p > 0 ? `${fmtWon(p)} 냄` : undefined} onClick={() => setOpenCat(c.id)} />
          })}
        </div>
      )}

      <PanelSheet open={!!cur} onOpenChange={(o) => !o && setOpenCat(null)} title={cur?.c.name ?? ''}
        description={cur ? <>비용 {fmtWon(sum(cur.list))}{paid(cur.list) > 0 && <> · 낸 돈 {fmtWon(paid(cur.list))}</>}</> : undefined}>
        {cur && <>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setAdding({ categoryId: cur.c.id })}><Plus className="size-4" />항목 추가</Button>
            {onEditBudget && <Button variant="ghost" size="sm" className="text-primary" onClick={() => onEditBudget(cur.c.id)}>예산 정하기</Button>}
          </div>
          <ul className="divide-y">{cur.list.map((i) => <CostRow key={i.id} item={i} onOpen={() => open(i)} />)}</ul>
          {categoryExtra?.(cur.c.id)}
        </>}
      </PanelSheet>
      {adding && <AddMoneySheet data={data} update={update} toast={toast} area={area} homeTopic={homeTopic} initialCategory={adding.categoryId} onClose={() => setAdding(null)} />}
      {openItem && <ItemSheetById data={data} update={update} toast={toast} id={openItem} onClose={() => setOpenItem(null)} />}
    </Card>
  )
}

const NEW_ITEM = '__new__'
interface MoneyDraft { categoryId: string; itemId: string; name: string; amount: WonOrBlank; payKind: PaymentKind; date: string; payer: Payer; paid: boolean }

/** 비용 + 추가: 대분류(그 영역) · 항목(기존/새) · 금액 · 결제일(선택) · 낸 사람 · 이미 냈어요 */
export function AddMoneySheet({ data, update, toast, area, onClose, initialCategory, homeTopic }: ViewProps & { area: Area; onClose: () => void; initialCategory?: string; homeTopic?: HomeTopic }) {
  const today = todayStr()
  const cats = areaCategories(data, area)
  const itemsOf = (cid: string) => data.budget.items.filter((i) => i.categoryId === cid && !i.linked)
  const start: MoneyDraft = { categoryId: initialCategory ?? cats[0]?.id ?? '', itemId: NEW_ITEM, name: '', amount: '', payKind: '계약금', date: '', payer: 'both', paid: false }
  return (
    <EntitySheet<MoneyDraft> asDialog open onOpenChange={(o) => !o && onClose()} value={start} startInEdit view={null}
      title={`${homeTopic ? HOME_TOPIC_LABEL[homeTopic] : AREA_LABEL[area]} 비용 추가`}
      validate={(d) => [
        d.itemId === NEW_ITEM ? checkText(d.name, { required: true, max: 60, label: '이름' }).error : undefined,
        // 음수 등은 금액 칸이 직접 알려 준다(메시지 한 번만): 여기서는 비었거나 0원일 때만
        isBlank(d.amount) || won(d.amount) === 0 ? '금액을 넣어 주세요' : undefined,
      ].filter((x): x is string => !!x)}
      edit={(d, set, valid) => <>
        <div className="grid gap-4 sm:grid-cols-2">
          {cats.length > 1 && !homeTopic && <SelectBox label="대분류" value={d.categoryId} onChange={(v) => set((x) => ({ ...x, categoryId: v, itemId: NEW_ITEM }))} options={cats.map((c) => ({ value: c.id, label: c.name }))} />}
          <SelectBox label="항목" value={d.itemId} onChange={(v) => set((x) => ({ ...x, itemId: v }))}
            options={[{ value: NEW_ITEM, label: '+ 새 항목' }, ...itemsOf(d.categoryId).map((i) => ({ value: i.id, label: i.name }))]} />
        </div>
        {d.itemId === NEW_ITEM && <TextInput label="이름" required max={60} placeholder={homeTopic === 'furniture' ? '항목 이름' : area === 'home' ? '예: 입주 청소' : area === 'trip' ? '예: 항공권' : '예: 스드메 계약금'} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="금액" value={d.amount} onChange={(v) => set((x) => ({ ...x, amount: v }))} onValidity={valid('a')} />
          <SelectBox label="결제 구분" value={d.payKind} onChange={(v) => set((x) => ({ ...x, payKind: v as PaymentKind }))} options={['계약금', '중도금', '잔금', '기타']} />
          <DateInput label="결제일" placeholder="비우면 날짜 미정" value={d.date} onChange={(v) => set((x) => ({ ...x, date: v }))} />
        </div>
        <PayerPicker label="낸 사람" value={d.payer} onChange={(v) => set((x) => ({ ...x, payer: v }))} />
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3">
          <Checkbox className="size-6" checked={d.paid} onCheckedChange={(c) => set((x) => ({ ...x, paid: !!c }))} />
          <span><span className="block font-semibold">이미 냈어요</span></span>
        </label>
      </>}
      onSave={(d) => {
        const name = checkText(d.name, { max: 60 }).value
        let label = name
        update((x) => {
          const it = addAreaMoney(x, { area, categoryId: d.categoryId, itemId: d.itemId === NEW_ITEM ? undefined : d.itemId, name, amount: won(d.amount), payKind: d.payKind, date: d.date, payer: d.payer, paid: d.paid, homeTopic }, { item: uid('i'), payment: uid('pay') }, today)
          label = it.name
        })
        toast(`‘${label}’ ${fmtWon(d.amount)}을 ${AREA_LABEL[area]} 비용에 넣었어요${d.paid ? ' · 냈어요' : d.date ? ` · ${monthText(monthOf(d.date))} 쓸 돈` : ''}`)
      }} />
  )
}
