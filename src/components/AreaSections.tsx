import { HomeBadge, HomeTopicSelect } from './HomeTopics'
import { CheckSquare, ChevronDown, ChevronRight, ListChecks, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast as sonner } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { EntitySheet } from './EntitySheet'
import { DateInput, SelectBox, TextInput } from './form'
import { ItemSheetById, PaymentFields } from './ItemSheet'
import { blankPayment } from '../lib/budgetMigrate'
import { paymentRows, type PaymentRow } from '../lib/paymentList'
import { PaymentEditor, PaymentLine, PaymentList } from './PaymentList'
import { TaskSheet } from './TaskSheet'
import { TaskBadges } from './TaskBadges'
import { CheckGroupSheet, GroupNameSheet, GroupRow } from './CheckGroups'
import { TaskToolbar } from './TaskRangeFilter'
export { PriorityBadge, ScheduleBadge, TaskBadges } from './TaskBadges'
import { addAreaMoney, AREA_LABEL, AREA_TASK_CATEGORY, areaCategories, areaItems, areaSummary, areaTasks, homePaymentItems, homeTopicOfItem, homeTopicOfTask, itemArea, taskArea, HOME_TOPICS, HOME_TOPIC_LABEL, groupDone, inTaskRange, isLate, MONEY_TASK_CATEGORY, presetRange, scheduleKey, scheduleText as scheduleTextOf, sortEntries, sortTasks, type Area, type CheckGroupRow, type TaskRange, type TaskSort } from '../lib/areas'
import { formatKoDate } from '../lib/dates'
import { itemAmounts } from '../lib/finance/budget'
import { uid } from '../lib/format'
import { fmtWon, isBlank, won } from '../lib/money'
import { monthOf, todayStr } from '../lib/months'
import { skipTasks } from '../lib/tasks'
import { checkText, paymentIssues } from '../lib/validate'
import type { BudgetItem, HomeTopic, Payer, Payment, PlannerData, Task, TaskKind } from '../lib/types'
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

/** 영역 화면 머리 아래 숫자 셋: 작은 라벨 + 값 (완료한 일 n/m · 예상 비용 · 남은 결제). 좁으면 블록 단위로 줄바꿈 */
export function AreaSummaryLine({ data, area }: { data: PlannerData; area: Area }) {
  const a = areaSummary(data, area, todayStr())
  const stat = (label: string, value: string, key: string) => (
    <span key={key} data-stat={key} className="grid whitespace-nowrap">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <b className="num text-[17px] font-bold text-foreground">{value}</b>
    </span>
  )
  return (
    <span data-area-summary="" className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
      {stat('완료한 일', `${a.done}/${a.total}`, 'done')}
      {stat('예상 비용', fmtWon(a.need), 'need')}
      {stat('앞으로 나갈 돈', fmtWon(a.left), 'left')}
    </span>
  )
}

/** 할 일 한 줄: 체크 · 제목 · 뱃지(우선순위·일정). 제목이 길면 뱃지는 제목 아래 줄 */
export function TaskRow({ task: t, checked, onCheck, onOpen, schedule, late }: {
  task: Task; checked: boolean; onCheck: (v: boolean) => void; onOpen: () => void
  /** 일정 글씨(비우면 뱃지 없음) */
  schedule?: string
  late?: boolean
}) {
  const done = t.status === '완료'
  return (
    <li className="flex min-h-12 items-center gap-1">
      <label className="-ml-2 grid size-11 shrink-0 cursor-pointer place-items-center">
        <Checkbox className="size-6" checked={checked} onCheckedChange={(c) => onCheck(!!c)} aria-label={`${t.name} 완료`} />
      </label>
      <button type="button" onClick={onOpen} className="group/t flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 text-left">
        <span className={cn('min-w-0 grow text-[15px] font-medium group-hover/t:text-primary', done && 'text-muted-foreground line-through')}>
          {taskArea(t) === 'home' && <HomeBadge topic={homeTopicOfTask(t)} />}
          {t.kind === '정할 일' && <span className="mr-1 text-sm font-semibold text-muted-foreground">정할 일 ·</span>}{t.name}{t.kind === '정할 일' && done && t.decision && <span className="ml-1 text-sm font-normal text-muted-foreground">· {t.decision}</span>}
        </span>
        <TaskBadges task={t} schedule={schedule} late={late} />
      </button>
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
 * 할 일 한 목록(오너 결정 2026-12-14): 안 끝난 것 일정순 → 끝난 것 맨 아래(취소선). 줄 오른쪽에 뱃지(우선순위·일정), 지난 일정인데 안 끝났으면 주황.
 * 체크리스트 묶음도 같은 목록의 한 줄(하위 체크가 있는 할 일): 날짜가 있으면 그 날짜 자리, 모르면 끝. 다 체크하면 끝난 쪽으로.
 * 탭을 열면 이번 달로 시작하고, 목록이 짧아도 기간을 해제할 수 있다.
 * area가 null이면 자금 할 일. filter로 신혼집 주제만 골라 볼 수 있다(추가할 때 그 주제로).
 */
export function TaskList({ data, update, toast, area, filter, homeTopic, topicFilter, groups = [], title = '할 일' }: ViewProps & {
  area: Area | null; filter?: (t: Task) => boolean; homeTopic?: HomeTopic; title?: string
  topicFilter?: React.ReactNode
  /** 이 목록에 넣을 체크리스트 묶음 */
  groups?: CheckGroupRow[]
}) {
  const today = todayStr()
  const tm = monthOf(today)
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [decide, setDecide] = useState<Task | null>(null)
  const [adding, setAdding] = useState(false)
  const [addingGroup, setAddingGroup] = useState(false)
  const [range, setRange] = useState<TaskRange>(() => presetRange('month', today))
  const [sort, setSort] = useState<TaskSort>('date')
  const list = sortTasks(areaTasks(data.tasks, area).filter((t) => !filter || filter(t)))
  const [payment, setPayment] = useState<PaymentRow | null>(null)
  const payments = area ? paymentRows(areaItems(data, area).filter(i => !homeTopic || homeTopicOfItem(i) === homeTopic), today) : []
  const doneCount = payments.filter(r => r.payment.paid).length + list.filter((t) => t.status === '완료').length + groups.filter(groupDone).length
  const totalCount = payments.length + list.length + groups.length
  // 한 목록: 할 일·묶음을 일정 열쇠로 섞는다(날짜 없음 = 끝). 묶음은 우선순위 '보통'으로 정렬
  type Entry = { key: string; priority?: string; done: boolean; node: React.ReactNode }
  const entries: Entry[] = [
    ...payments.filter(x => inTaskRange({ due: x.date, status: x.payment.paid ? '완료' : '미확인' }, range, today)).map(row => ({
      key: row.date || '9999', done: row.payment.paid,
      node: <PaymentLine compact key={row.key} row={row} update={update} onOpen={() => setPayment(row)} />,
    })),
    ...list.filter((t) => inTaskRange(t, range, today)).map((t) => ({ key: scheduleKey(t), priority: t.priority, done: t.status === '완료', node: (
      <TaskRow key={t.id} task={t} checked={t.status === '완료'} onCheck={(v) => toggle(t, v)} onOpen={() => setOpenTaskId(t.id)}
        schedule={scheduleText(t, today)} late={isLate(t, today)} />
    ) })),
    ...(groups.filter((g) => inTaskRange({ due: g.date }, range, today)).map((g) => ({ key: g.date || '9999', done: groupDone(g), node: (
      <GroupRow key={`g-${g.id}`} g={g} schedule={g.date ? scheduleText({ due: g.date, month: '' }, today) : ''} onOpen={() => setOpenGroup(g.id)} />
    ) }))),
  ]
  const shown = [...sortEntries(entries.filter((e) => !e.done), sort), ...sortEntries(entries.filter((e) => e.done), sort)]
  // 시트는 늘 지금 데이터로(시트에서 우선순위를 바꾸면 뱃지가 바로 바뀌게)
  const openTask = openTaskId ? data.tasks.find((t) => t.id === openTaskId) ?? null : null

  function toggle(t: Task, v: boolean) {
    if (t.kind === '정할 일' && v) { setDecide(t); return }
    update((d) => { const x = d.tasks.find((k) => k.id === t.id); if (x) x.status = v ? '완료' : '진행 중' })
  }
  const skip = (t: Task) => skipTask(update, t)
  const canAddGroup = area === 'home'

  return (
    <Card className="gap-0 p-4 sm:px-5">
      <SectionHead title={<>{title} <span className="num text-sm font-normal text-muted-foreground">{doneCount}/{totalCount}</span></>}>
        {canAddGroup ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="sm" data-add-menu=""><Plus className="size-4" />추가</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => setAdding(true)}><CheckSquare />할 일</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setAddingGroup(true)}><ListChecks />체크리스트 묶음</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus className="size-4" />추가</Button>}
      </SectionHead>
      <div className="my-1 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {topicFilter}
        <TaskToolbar range={range} onRange={setRange} sort={sort} onSort={setSort} today={today} />
      </div>
      <ul className="divide-y" data-task-list="">
        {shown.map((e) => e.node)}
        {totalCount === 0 && <li className="py-3 text-[15px] text-muted-foreground">아직 없어요</li>}
        {totalCount > 0 && shown.length === 0 && (
          <li className="flex flex-wrap items-center gap-x-3 py-3 text-[15px] text-muted-foreground">
            {range.kind === 'range' && range.preset === 'month' ? '이번 달에 할 일이 없어요' : '이 기간에 할 일이 없어요'}
            <Button variant="link" size="sm" className="px-0" onClick={() => setRange({ kind: 'all' })}>모든 기간 보기</Button>
          </li>
        )}
      </ul>

      {adding && <AddTaskSheet data={data} update={update} toast={toast} category={area ? AREA_TASK_CATEGORY[area] : MONEY_TASK_CATEGORY} homeTopic={homeTopic} month={tm} onClose={() => setAdding(false)} />}
      {addingGroup && <GroupNameSheet update={update} toast={toast} topic={homeTopic} onClose={() => setAddingGroup(false)} />}
      {openGroup && <CheckGroupSheet data={data} update={update} toast={toast} id={openGroup} onClose={() => setOpenGroup(null)} />}
      {decide && (
        <EntitySheet<{ decision: string }> asDialog open onOpenChange={(o) => !o && setDecide(null)} value={{ decision: decide.decision ?? '' }} startInEdit view={null}
          title="정했어요" description={decide.name}
          edit={(d, set) => <TextInput label="정한 내용 (한 줄)" max={100} placeholder="예: A 스튜디오로" value={d.decision} onChange={(v) => set(() => ({ decision: v }))} />}
          onSave={(d) => { update((x) => { const t = x.tasks.find((k) => k.id === decide.id); if (t) { t.status = '완료'; t.decision = d.decision.trim() } }); toast(`‘${decide.name}’ 정했어요`) }} />
      )}
      {payment && <PaymentEditor data={data} update={update} toast={toast} row={payment} onClose={() => setPayment(null)} />}
      {openTask && <TaskSheet task={openTask} open onOpenChange={(o) => !o && setOpenTaskId(null)} update={update} onSkip={() => skip(openTask)} />}
    </Card>
  )
}

interface TaskDraft { topic?: HomeTopic; name: string; due: string; kind: TaskKind; priority: string; notes: string }
/** 할 일 추가: 제목 + 일정 두 칸. 분류(영역)·신혼집 주제는 자동, 종류·우선순위·메모는 아래 작게 */
function AddTaskSheet({ update, toast, category, homeTopic, month, onClose }: ViewProps & { category: string; homeTopic?: HomeTopic; month: string; onClose: () => void }) {
  return (
    <EntitySheet<TaskDraft> asDialog open onOpenChange={(o) => !o && onClose()} value={{ topic: category === AREA_TASK_CATEGORY.home ? homeTopic ?? 'contract' : undefined, name: '', due: '', kind: '할 일', priority: '보통', notes: '' }} startInEdit view={null} title="할 일 추가"
      validate={(d) => [checkText(d.name, { required: true, max: 80, label: '할 일' }).error].filter((e): e is string => !!e)}
      edit={(d, set) => <>
        {d.topic && <HomeTopicSelect value={d.topic} onChange={topic => set(x => ({ ...x, topic }))} />}
        <TextInput label="할 일" required max={80} placeholder={d.topic ? '예: 입주 청소 예약' : '예: 청첩장 문구 정리'} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
        <DateInput label="일정" placeholder="비우면 이번 달" value={d.due} onChange={(v) => set((x) => ({ ...x, due: v }))} />
        <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
          <SelectBox label="종류" value={d.kind} onChange={(v) => set((x) => ({ ...x, kind: v as TaskKind }))} options={['할 일', '정할 일']} />
          <SelectBox label="우선순위" value={d.priority} onChange={(v) => set((x) => ({ ...x, priority: v }))} options={['최우선', '높음', '보통']} />
        </div>
        <TextInput label="메모" max={200} value={d.notes} onChange={(v) => set((x) => ({ ...x, notes: v }))} />
      </>}
      onSave={(d) => {
        const name = checkText(d.name, { max: 80 }).value
        update((x) => { x.tasks.push({ id: uid('t'), month: d.due ? monthOf(d.due) : month, category, name, priority: d.priority, status: '미확인', due: d.due, notes: d.notes.trim(), kind: d.kind, ...(d.topic ? { homeTopic: d.topic } : {}) }) })
        toast(`‘${name}’을 추가했어요`)
      }} />
  )
}

/** 다음에 낼(안 낸) 결제, 없으면 마지막에 낸 결제 */
function nextPay(i: BudgetItem) {
  const open = i.payments.filter((p) => !p.paid).sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))[0]
  return open ?? i.payments.filter((p) => p.paid).sort((a, b) => (b.paidDate || b.dueDate).localeCompare(a.paidDate || a.dueDate))[0]
}
const needsCheck = (i: BudgetItem) => !!i.needsCheck || i.payments.some((p) => p.needsCheck)
/** '확인 필요'(옮겨 온 항목) 글씨 뱃지 — 예전 주황 점 대신 */
const CheckBadge = ({ children }: { children: React.ReactNode }) => (
  <span data-badge="needs-check" className="num inline-flex h-5 shrink-0 items-center rounded bg-warning-soft px-1.5 text-[12px] leading-none font-semibold text-warning">{children}</span>
)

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
            <span className="min-w-0">{itemArea(i) === 'home' && <HomeBadge topic={homeTopicOfItem(i)} />}{i.name}</span>
            {needsCheck(i) && <CheckBadge>확인 필요</CheckBadge>}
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
 * 비용: 대분류마다 한 줄("결혼식 본식 19,030,000원 ⌄", 낸 돈이 있으면 작게 "500,000원 냄", 확인할 항목이 있으면 "확인 1").
 * 줄을 누르면 바로 아래에 세부 항목이 펼쳐진다(오너 2026-12-14, 이 자리만 아코디언 허용 · 여러 개 동시에 · 새로 고침하면 접힘).
 * 펼친 안: 세부 항목 줄(누르면 항목 시트) → "+ 항목 추가" → 대분류 도구(categoryExtra, "수정" = 대분류 예산 시트).
 * items를 주면(신혼집 주제 탭) 대분류 없이 항목 줄을 바로 보인다. 대분류가 하나뿐이면(신혼여행)도 바로.
 */
export function AreaCost({ data, update, toast, area, items, homeTopic, onOpenItem, onEditBudget, categoryExtra, itemExtra, title = '예상 비용' }: ViewProps & {
  area: Area; items?: BudgetItem[]; homeTopic?: HomeTopic
  onOpenItem?: (item: BudgetItem) => boolean | void; onEditBudget?: (categoryId: string) => void
  categoryExtra?: (categoryId: string) => React.ReactNode; title?: string
  /** 항목 시트 상세 아래 붙일 줄(close: 항목 시트 닫기) */
  itemExtra?: (itemId: string, close: () => void) => React.ReactNode
}) {
  const [openItem, setOpenItem] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [adding, setAdding] = useState<{ categoryId?: string; topic?: HomeTopic } | null>(null)
  const all = areaItems(data, area).sort((a, b) => a.order - b.order)
  const cats = [...data.budget.categories].sort((a, b) => a.order - b.order)
  const groups = cats.map((c) => ({ c, list: all.filter((i) => i.categoryId === c.id) })).filter((x) => x.list.length > 0)
  const open = (i: BudgetItem) => { if (onOpenItem?.(i)) return; setOpenItem(i.id) }
  const sum = (l: BudgetItem[]) => l.reduce((t, i) => t + itemAmounts(i).effective, 0)
  const paid = (l: BudgetItem[]) => l.reduce((t, i) => t + itemAmounts(i).paid, 0)
  const toggle = (id: string) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  // 대분류가 하나뿐이면(신혼여행) 항목 줄을 바로
  const direct = items ?? (groups.length === 1 ? groups[0].list : null)
  const addCategory = homeTopic === 'furniture' ? 'c-furnish' : homeTopic ? 'c-move' : undefined

  return (
    <Card className="gap-0 p-4 sm:px-5">
      <SectionHead title="결제 내역">
        {area === 'home' && !homeTopic ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="sm"><Plus className="size-4" />추가</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {HOME_TOPICS.map(topic => <DropdownMenuItem key={topic} onSelect={() => setAdding({ topic, categoryId: topic === 'furniture' ? 'c-furnish' : 'c-move' })}>
                {HOME_TOPIC_LABEL[topic]} 비용 추가
              </DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : <Button variant="outline" size="sm" onClick={() => setAdding({ categoryId: addCategory })}><Plus className="size-4" />추가</Button>}
      </SectionHead>
      <PaymentList data={data} update={update} toast={toast} items={direct ?? all} />
      <h3 className="mt-4 border-t pt-4 text-[17px] font-bold">{title} 항목</h3>
      {direct ? (
        <ul className="divide-y">
          {direct.map((i) => <CostRow key={i.id} item={i} onOpen={() => open(i)} />)}
          {direct.length === 0 && <li className="py-3 text-[15px] text-muted-foreground">아직 없어요. ‘추가’로 적어 두세요.</li>}
        </ul>
      ) : (
        <div className="divide-y">
          {groups.map(({ c, list }) => {
            const p = paid(list)
            const on = expanded.has(c.id)
            const nCheck = list.filter(needsCheck).length
            return (
              <div key={c.id}>
                <button type="button" data-category={c.id} aria-expanded={on} aria-controls={`cat-${c.id}`} onClick={() => toggle(c.id)}
                  className="group/o flex min-h-12 w-full items-center gap-3 py-2 text-left">
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-medium group-hover/o:text-primary">
                    <span className="min-w-0">{c.name}</span>
                    {nCheck > 0 && <CheckBadge>확인 {nCheck}</CheckBadge>}
                  </span>
                  <span className="grid shrink-0 justify-items-end">
                    <span className="num text-[15px] font-semibold">{fmtWon(sum(list))}</span>
                    {p > 0 && <span className="num text-[13px] text-muted-foreground">{fmtWon(p)} 냄</span>}
                  </span>
                  <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-200', on && 'rotate-180')} aria-hidden />
                </button>
                {on && (
                  <div id={`cat-${c.id}`} data-category-body={c.id} className="mb-2 rounded-md bg-muted/40 pr-1 pl-3">
                    <ul className="divide-y">{list.map((i) => <CostRow key={i.id} item={i} onOpen={() => open(i)} />)}</ul>
                    {categoryExtra?.(c.id)}
                    <div className="flex items-center justify-between gap-2 border-t">
                      <AddRow label="항목 추가" onClick={() => setAdding({ categoryId: c.id })} />
                      {onEditBudget && <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground" onClick={() => onEditBudget(c.id)}>수정</Button>}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {adding && <AddMoneySheet data={data} update={update} toast={toast} area={area} homeTopic={adding.topic ?? homeTopic} initialCategory={adding.categoryId} onClose={() => setAdding(null)} />}
      {openItem && <ItemSheetById data={data} update={update} toast={toast} id={openItem} onClose={() => setOpenItem(null)} extra={itemExtra?.(openItem, () => setOpenItem(null))} />}
    </Card>
  )
}

const NEW_ITEM = '__new__'
interface MoneyDraft { categoryId: string; itemId: string; name: string; payment: Payment }

export function AddMoneySheet({ data, update, toast, area, onClose, initialCategory, homeTopic }: ViewProps & { area: Area; onClose: () => void; initialCategory?: string; homeTopic?: HomeTopic }) {
  const today = todayStr()
  const cats = areaCategories(data, area)
  const choices = homeTopic ? homePaymentItems(data, homeTopic) : []
  const itemsOf = (cid: string) => homeTopic ? choices : areaItems(data, area).filter(i => i.categoryId === cid && !i.linked && !i.coveredByVenue)
  const preferred = choices.find(i => i.id === 'i-furnish' || i.id === 'i-reserve-loan')
  const start: MoneyDraft = { categoryId: initialCategory ?? cats[0]?.id ?? '', itemId: preferred?.id ?? NEW_ITEM, name: '', payment: blankPayment({ id: 'draft', paidBy: 'both' }) }
  return (
    <EntitySheet<MoneyDraft> asDialog open onOpenChange={(o) => !o && onClose()} value={start} startInEdit view={null}
      title={`${homeTopic ? HOME_TOPIC_LABEL[homeTopic] : AREA_LABEL[area]} 비용 추가`}
      validate={(d) => [
        d.itemId === NEW_ITEM ? checkText(d.name, { required: true, max: 60, label: '이름' }).error : undefined,
        // 음수 등은 금액 칸이 직접 알려 준다(메시지 한 번만): 여기서는 비었거나 0원일 때만
        isBlank(d.payment.amount) || won(d.payment.amount) === 0 ? '금액을 넣어 주세요' : undefined,
        ...Object.values(paymentIssues(d.payment, today)).map(i => i.error),
      ].filter((x): x is string => !!x)}
      edit={(d, set, valid) => <>
        <div className="grid gap-4 sm:grid-cols-2">
          {cats.length > 1 && !homeTopic && <SelectBox label="대분류" value={d.categoryId} onChange={(v) => set((x) => ({ ...x, categoryId: v, itemId: NEW_ITEM }))} options={cats.map((c) => ({ value: c.id, label: c.name }))} />}
          <SelectBox label="항목" value={d.itemId} onChange={(v) => set((x) => ({ ...x, itemId: v }))}
            options={[{ value: NEW_ITEM, label: '+ 새 항목' }, ...itemsOf(d.categoryId).map((i) => ({ value: i.id, label: i.name }))]} />
        </div>
        {d.itemId === NEW_ITEM && <TextInput label="이름" required max={60} placeholder={homeTopic === 'furniture' ? '항목 이름' : area === 'home' ? '예: 입주 청소' : area === 'trip' ? '예: 항공권' : '예: 스드메 계약금'} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />}
        {homeTopic === 'contract' && <p className="text-sm text-muted-foreground">전세 계약금과 잔금은 전세 정보에서 설정해 주세요. 여기에는 중개수수료 등 별도 비용을 적어요.</p>}
        {homeTopic && <p className="text-sm text-muted-foreground">{d.itemId === NEW_ITEM
          ? '새 항목의 금액은 신혼집 예상 비용에 더해져요.'
          : '이 항목의 예산 안에서 결제를 기록해요. 예산을 넘긴 금액만 예상 비용에 더해져요.'}</p>}
        <PaymentFields p={d.payment} setPay={patch => set(x => ({ ...x, payment: { ...x.payment, ...patch } }))}
          iss={paymentIssues(d.payment, today)} valid={valid} showKind
          labelPlaceholder={homeTopic ? { contract: '예: 중개수수료', loan: '예: 보증보험료', furniture: '예: 냉장고', move: '예: 입주 청소' }[homeTopic] : undefined} />
      </>}
      onSave={(d) => {
        const name = checkText(d.name, { max: 60 }).value
        const p = d.payment
        let label = name
        update((x) => {
          const it = addAreaMoney(x, { area, categoryId: d.categoryId, itemId: d.itemId === NEW_ITEM ? undefined : d.itemId, name, amount: won(p.amount), details: p, payKind: p.kind, date: p.dueDate, payer: p.paidBy ?? 'both', paid: p.paid, homeTopic }, { item: uid('i'), payment: uid('pay') }, today)
          label = p.label || it.name
        })
        toast(`‘${label}’ ${fmtWon(p.amount)} · ${p.paid ? '결제 완료' : '할 일에 추가했어요'}`)
      }} />
  )
}
