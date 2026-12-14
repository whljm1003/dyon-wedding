import { CalendarArrowDown, CircleSlash, MoreHorizontal, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast as sonner } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { AddPlanSheet } from './AddPlanSheet'
import { EntitySheet } from './EntitySheet'
import { DateInput, MoneyInput, SelectBox, TextInput } from './form'
import { ItemSheetById } from './ItemSheet'
import { PayerPicker } from './PayerPicker'
import { Pill } from './status'
import { TaskSheet } from './TaskSheet'
import { addAreaMoney, AREA_LABEL, AREA_TASK_CATEGORY, areaCategories, areaItems, areaSummary, areaTasks, groupTasks, MONEY_TASK_CATEGORY, type Area } from '../lib/areas'
import { formatKoDate } from '../lib/dates'
import { itemAmounts } from '../lib/finance/budget'
import { uid } from '../lib/format'
import { fmtWon, isBlank, won } from '../lib/money'
import { longMonth, monthOf, monthText, todayStr } from '../lib/months'
import { isClosedTask, moveTasks, skipTasks } from '../lib/tasks'
import { checkText } from '../lib/validate'
import type { BudgetItem, Payer, PaymentKind, PlannerData, Task, WonOrBlank } from '../lib/types'
import type { ViewProps } from '../views/types'

const PAYER: Record<Payer, string> = { groom: '신랑', bride: '신부', both: '같이' }

/** 영역 화면 머리 아래 한 줄: "할 일·체크리스트 n/m 완료 · 드는 돈 X원 중 Y원 냄" (할 일 + 여행 준비할 것·신혼집 체크리스트) */
export function AreaSummaryLine({ data, area }: { data: PlannerData; area: Area }) {
  const a = areaSummary(data, area, todayStr())
  return (
    <span className="flex flex-wrap gap-x-1.5">
      <span className="whitespace-nowrap">할 일·체크리스트 <b className="num font-semibold text-foreground">{a.done}/{a.total}</b> 완료</span>·
      <span className="whitespace-nowrap">드는 돈 <b className="num font-semibold text-foreground">{fmtWon(a.need)}</b> 중</span>
      <span className="whitespace-nowrap"><b className="num font-semibold text-foreground">{fmtWon(a.paid)}</b> 냄</span>
    </span>
  )
}

/** 할 일 한 줄: 체크 · (최우선이면 빨간 점) 제목 · 오른쪽(휴대폰은 아래) 작은 회색 달·마감일 */
export function TaskRow({ task: t, checked, onCheck, onOpen, extra, selectLabel, meta, select }: {
  task: Task; checked: boolean; onCheck: (v: boolean) => void; onOpen: () => void; extra?: React.ReactNode; selectLabel?: string; meta?: string
  /** 고르기 모드: 'off' 안 고름(줄 배경 강조), 'on' 고름(강조색) */
  select?: 'off' | 'on'
}) {
  const done = t.status === '완료'
  return (
    <li data-select={select} className={cn('group/row flex min-h-12 items-center gap-1 rounded-md transition-colors',
      select === 'off' && 'my-1 bg-muted/70', select === 'on' && 'my-1 bg-primary/10 ring-2 ring-primary/50')}>
      <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
        <Checkbox className="size-6" checked={checked} onCheckedChange={(c) => onCheck(!!c)} aria-label={selectLabel ?? `${t.name} 완료`} />
      </label>
      <button type="button" onClick={onOpen} className="group/t flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-0.5 py-1 text-left sm:flex-row sm:items-center sm:gap-3">
        <span className={cn('flex min-w-0 flex-1 items-center gap-2 text-[15px] font-medium group-hover/t:text-primary', done && 'text-muted-foreground line-through')}>
          {t.priority === '최우선' && <span className="size-2 shrink-0 rounded-full bg-destructive" role="img" aria-label="최우선" />}
          <span className="min-w-0">{t.kind === '정할 일' && <span className="mr-1 text-sm font-semibold text-muted-foreground">정할 일 ·</span>}{t.name}{t.kind === '정할 일' && done && t.decision && <span className="ml-1 text-sm font-normal text-muted-foreground">· {t.decision}</span>}</span>
        </span>
        {(meta || t.due) && <span className="shrink-0 text-[13px] text-muted-foreground">{[meta, t.due && formatKoDate(t.due, { year: false, weekday: false })].filter(Boolean).join(' · ')}</span>}
      </button>
      {extra}
    </li>
  )
}

/**
 * 영역의 할 일: 밀린 일(늘 펼침, 이번 달로 / 안 해도 됨) → 이번 달 → 나중(달별) + 추가(그 영역 분류로 미리 선택).
 * area가 null이면 자금 할 일(대시보드).
 */
export function AreaTasks({ data, update, toast, area, title = '할 일' }: ViewProps & { area: Area | null; title?: string }) {
  const today = todayStr()
  const tm = monthOf(today)
  const [openTask, setOpenTask] = useState<Task | null>(null)
  const [decide, setDecide] = useState<Task | null>(null)
  const [adding, setAdding] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const category = area ? AREA_TASK_CATEGORY[area] : MONEY_TASK_CATEGORY
  const g = groupTasks(areaTasks(data.tasks, area), today)
  const count = g.overdue.length + g.thisMonth.length + g.later.reduce((t, x) => t + x.list.length, 0)
  const doneCount = [...g.thisMonth, ...g.later.flatMap((x) => x.list)].filter((t) => t.status === '완료').length

  const toggle = (t: Task, v: boolean) => {
    if (t.kind === '정할 일' && v) { setDecide(t); return }
    update((d) => { const x = d.tasks.find((k) => k.id === t.id); if (x) x.status = v ? '완료' : '진행 중' })
  }
  const moveToThis = (ids: string[]) => {
    let prev: Record<string, string> = {}
    update((d) => { prev = moveTasks(d.tasks, ids, tm) })
    sonner.success(`${ids.length}개를 ${monthText(tm)}로 옮겼어요`, { action: { label: '되돌리기', onClick: () => update((d) => { for (const t of d.tasks) if (prev[t.id]) t.month = prev[t.id] }) }, duration: 6000 })
  }
  const skip = (ids: string[]) => {
    let prev: Record<string, string> = {}
    update((d) => { prev = skipTasks(d.tasks, ids) })
    sonner.success(`${ids.length}개를 ‘안 해도 됨’으로 했어요`, { action: { label: '되돌리기', onClick: () => update((d) => { for (const t of d.tasks) if (prev[t.id] !== undefined) t.status = prev[t.id] }) }, duration: 6000 })
  }
  const row = (t: Task, meta?: string) => <TaskRow key={t.id} task={t} meta={meta} checked={t.status === '완료'} onCheck={(v) => toggle(t, v)} onOpen={() => setOpenTask(t)} />
  const head = (label: string, n: number, cls?: string) => <h4 className={cn('mt-3 text-sm font-bold text-muted-foreground', cls)}>{label} <span className="num font-normal">{n}</span></h4>

  return (
    <Card className="gap-1 p-4 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{title} <span className="num text-sm font-normal text-muted-foreground">{doneCount}/{count} 완료</span></h3>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus className="size-4" />추가</Button>
      </div>

      {/* 밀린 일: 늘 펼침, 0이면 숨김 */}
      {g.overdue.length > 0 && (
        <div className={cn('mt-2 rounded-lg border px-2 pt-2 pb-1', selecting ? 'border-primary/40' : 'border-warning/30')}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h4 className="text-[15px] font-bold text-warning">밀린 일 <span className="num">{g.overdue.length}</span>
              {selecting && <span role="status" className="mt-0.5 block text-sm font-semibold text-primary">안 해도 될 일을 골라 주세요</span>}</h4>
            {selecting ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={!picked.length} onClick={() => { skip(picked); setPicked([]); setSelecting(false) }}>고른 {picked.length}개 안 해도 됨</Button>
                <Button size="sm" variant="ghost" onClick={() => { setPicked([]); setSelecting(false) }}>취소</Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => moveToThis(g.overdue.map((t) => t.id))}>모두 이번 달로</Button>
                <Button size="sm" variant="ghost" onClick={() => setSelecting(true)}>골라서 안 해도 됨</Button>
              </div>
            )}
          </div>
          <ul className="divide-y">
            {g.overdue.map((t) => (
              <TaskRow key={t.id} task={t} meta={`${monthText(t.month)}에 못 한 일`} onOpen={() => setOpenTask(t)}
                checked={selecting ? picked.includes(t.id) : isClosedTask(t)}
                select={selecting ? (picked.includes(t.id) ? 'on' : 'off') : undefined}
                selectLabel={selecting ? `${t.name} 고르기` : undefined}
                onCheck={(v) => (selecting ? setPicked((p) => (v ? [...p, t.id] : p.filter((x) => x !== t.id))) : toggle(t, v))}
                extra={!selecting && <>
                  <span className="hidden shrink-0 gap-1 opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 lg:flex">
                    <Button size="sm" variant="outline" className="h-9 bg-card" aria-label={`${t.name} 이번 달로`} onClick={() => moveToThis([t.id])}>이번 달로</Button>
                    <Button size="sm" variant="ghost" className="h-9" aria-label={`${t.name} 안 해도 됨`} onClick={() => skip([t.id])}>안 해도 됨</Button>
                  </span>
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
        </div>
      )}

      {head(`이번 달 · ${monthText(tm)}`, g.thisMonth.length)}
      <ul className="divide-y">{g.thisMonth.length ? g.thisMonth.map((t) => row(t)) : <li className="px-2 py-2 text-[15px] text-muted-foreground">이번 달 할 일은 없어요</li>}</ul>

      {g.later.length > 0 && <>
        {head('나중', g.later.reduce((t, x) => t + x.list.length, 0))}
        {g.later.map(({ month, list }) => (
          <div key={month}>
            <h5 className="mt-2 px-2 text-[13px] font-semibold text-muted-foreground">{longMonth(month)}</h5>
            <ul className="divide-y">{list.map((t) => row(t))}</ul>
          </div>
        ))}
      </>}

      {adding && <AddPlanSheet data={data} month={tm} kinds={['할 일', '정할 일']} initialCategory={category} open onOpenChange={(o) => !o && setAdding(false)} update={update} toast={toast} />}
      {decide && (
        <EntitySheet<{ decision: string }> asDialog open onOpenChange={(o) => !o && setDecide(null)} value={{ decision: decide.decision ?? '' }} startInEdit view={null}
          title="정했어요" description={decide.name}
          edit={(d, set) => <TextInput label="정한 내용 (한 줄)" max={100} placeholder="예: A 스튜디오로" value={d.decision} onChange={(v) => set(() => ({ decision: v }))} />}
          onSave={(d) => { update((x) => { const t = x.tasks.find((k) => k.id === decide.id); if (t) { t.status = '완료'; t.decision = d.decision.trim() } }); toast(`‘${decide.name}’ 정했어요`) }} />
      )}
      {openTask && <TaskSheet task={openTask} open onOpenChange={(o) => !o && setOpenTask(null)} update={update} />}
    </Card>
  )
}

/** 다음에 낼(안 낸) 결제, 없으면 마지막에 낸 결제 */
function nextPay(i: BudgetItem) {
  const open = i.payments.filter((p) => !p.paid).sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))[0]
  return open ?? i.payments.filter((p) => p.paid).sort((a, b) => (b.paidDate || b.dueDate).localeCompare(a.paidDate || a.dueDate))[0]
}

/** 드는 돈 한 줄: 항목 · 금액 · 결제일 · 낸 사람 · 낸 것 표시 */
function MoneyRow({ item: i, onOpen }: { item: BudgetItem; onOpen: () => void }) {
  const a = itemAmounts(i)
  const p = nextPay(i)
  const today = todayStr()
  const allPaid = a.base > 0 && a.paid >= a.base
  const late = p && !p.paid && p.dueDate && p.dueDate < today
  const when = !p ? (a.base ? '결제일 미정' : '금액 미정')
    : p.paid ? `${formatKoDate(p.paidDate || p.dueDate, { year: false, weekday: false })} 냄`
    : p.dueDate ? `${formatKoDate(p.dueDate, { year: false, weekday: false })} 낼 예정` : '결제일 미정'
  return (
    <li>
      <button type="button" onClick={onOpen} className={cn('group/m flex min-h-14 w-full items-center gap-3 py-2 text-left', a.excluded && 'opacity-60')}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium group-hover/m:text-primary">{i.name}</span>
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-muted-foreground">
            <span className={cn(late && 'font-semibold text-destructive')}>{late ? '기한 지남 · ' : ''}{when}</span>
            {p && <span>· {PAYER[p.paidBy ?? 'both']}</span>}
            {a.excluded && <Pill tone="neutral">본식 포함</Pill>}
            {i.undecided && a.base === 0 && <Pill tone="neutral">할지 미정</Pill>}
          </span>
        </span>
        <span className="grid shrink-0 justify-items-end gap-0.5">
          <b className="num text-[15px]">{a.base ? fmtWon(a.base) : '—'}</b>
          {allPaid ? <Pill tone="success">다 냄</Pill> : a.paid > 0 ? <span className="num text-[13px] text-success">{fmtWon(a.paid)} 냄</span> : null}
        </span>
      </button>
    </li>
  )
}

/** 영역의 드는 돈: 대분류별 항목 줄 + 추가. 줄을 누르면 기존 항목 시트(onOpenItem으로 바꿀 수 있음) */
export function AreaMoney({ data, update, toast, area, onOpenItem, onEditCategory, footer }: ViewProps & {
  area: Area; onOpenItem?: (item: BudgetItem) => boolean | void; onEditCategory?: (id: string) => void; footer?: React.ReactNode
}) {
  const [openItem, setOpenItem] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const s = areaSummary(data, area, todayStr())
  const items = areaItems(data, area).sort((a, b) => a.order - b.order)
  const cats = [...data.budget.categories].sort((a, b) => a.order - b.order)
  const groups = cats.map((c) => ({ c, list: items.filter((i) => i.categoryId === c.id) })).filter((x) => x.list.length > 0)
  const orphan = items.filter((i) => !cats.some((c) => c.id === i.categoryId))
  if (orphan.length) groups.push({ c: { id: '', name: '미분류' } as (typeof cats)[number], list: orphan })
  const open = (i: BudgetItem) => { if (onOpenItem?.(i)) return; setOpenItem(i.id) }

  return (
    <Card className="gap-1 p-4 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold">드는 돈</h3>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus className="size-4" />추가</Button>
      </div>
      <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        <span>모두 <b className="num text-foreground">{fmtWon(s.need)}</b></span>
        <span>낸 돈 <b className="num text-foreground">{fmtWon(s.paid)}</b></span>
        <span>남은 돈 <b className="num text-foreground">{fmtWon(s.left)}</b></span>
      </p>
      {groups.map(({ c, list }) => (
        <div key={c.id || 'misc'}>
          {groups.length > 1 || onEditCategory ? (
            <div className="mt-3 flex min-h-9 items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-muted-foreground">{c.name} <span className="num font-normal">{fmtWon(list.reduce((t, i) => t + itemAmounts(i).effective, 0))}</span></h4>
              {onEditCategory && c.id && <Button variant="ghost" size="sm" className="h-9 px-2 text-primary" onClick={() => onEditCategory(c.id)}>예산 보기</Button>}
            </div>
          ) : null}
          <ul className="divide-y">{list.map((i) => <MoneyRow key={i.id} item={i} onOpen={() => open(i)} />)}</ul>
        </div>
      ))}
      {items.length === 0 && <p className="py-2 text-[15px] text-muted-foreground">아직 없어요. ‘추가’로 드는 돈을 적어 두세요.</p>}
      {footer}

      {adding && <AddMoneySheet data={data} update={update} toast={toast} area={area} onClose={() => setAdding(false)} />}
      {openItem && <ItemSheetById data={data} update={update} toast={toast} id={openItem} onClose={() => setOpenItem(null)} />}
    </Card>
  )
}

const NEW_ITEM = '__new__'
interface MoneyDraft { categoryId: string; itemId: string; name: string; amount: WonOrBlank; payKind: PaymentKind; date: string; payer: Payer; paid: boolean }

/** 드는 돈 + 추가: 대분류(그 영역) · 항목(기존/새) · 금액 · 결제일(선택) · 낸 사람 · 이미 냈어요 */
export function AddMoneySheet({ data, update, toast, area, onClose }: ViewProps & { area: Area; onClose: () => void }) {
  const today = todayStr()
  const cats = areaCategories(data, area)
  const itemsOf = (cid: string) => data.budget.items.filter((i) => i.categoryId === cid && !i.linked)
  const start: MoneyDraft = { categoryId: cats[0]?.id ?? '', itemId: NEW_ITEM, name: '', amount: '', payKind: '계약금', date: '', payer: 'both', paid: false }
  return (
    <EntitySheet<MoneyDraft> asDialog open onOpenChange={(o) => !o && onClose()} value={start} startInEdit view={null}
      title={`${AREA_LABEL[area]}에 드는 돈 추가`} description="결제일을 넣으면 그 달 대시보드 ‘쓸 돈’에 나와요. 비워 두면 날짜 미정으로 남아요."
      validate={(d) => [
        d.itemId === NEW_ITEM ? checkText(d.name, { required: true, max: 60, label: '이름' }).error : undefined,
        // 음수 등은 금액 칸이 직접 알려 준다(메시지 한 번만): 여기서는 비었거나 0원일 때만
        isBlank(d.amount) || won(d.amount) === 0 ? '금액을 넣어 주세요' : undefined,
      ].filter((x): x is string => !!x)}
      edit={(d, set, valid) => <>
        <div className="grid gap-4 sm:grid-cols-2">
          {cats.length > 1 && <SelectBox label="대분류" value={d.categoryId} onChange={(v) => set((x) => ({ ...x, categoryId: v, itemId: NEW_ITEM }))} options={cats.map((c) => ({ value: c.id, label: c.name }))} />}
          <SelectBox label="항목" value={d.itemId} onChange={(v) => set((x) => ({ ...x, itemId: v }))}
            options={[{ value: NEW_ITEM, label: '+ 새 항목' }, ...itemsOf(d.categoryId).map((i) => ({ value: i.id, label: i.name }))]} />
        </div>
        {d.itemId === NEW_ITEM && <TextInput label="이름" required max={60} placeholder={area === 'home' ? '예: 입주 청소' : area === 'trip' ? '예: 항공권' : '예: 스드메 계약금'} value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="금액" value={d.amount} onChange={(v) => set((x) => ({ ...x, amount: v }))} onValidity={valid('a')} />
          <SelectBox label="결제 구분" value={d.payKind} onChange={(v) => set((x) => ({ ...x, payKind: v as PaymentKind }))} options={['계약금', '중도금', '잔금', '기타']} />
          <DateInput label="결제일 (선택)" value={d.date} onChange={(v) => set((x) => ({ ...x, date: v }))} />
        </div>
        <PayerPicker label="낸 사람" value={d.payer} onChange={(v) => set((x) => ({ ...x, payer: v }))} />
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3">
          <Checkbox className="size-6" checked={d.paid} onCheckedChange={(c) => set((x) => ({ ...x, paid: !!c }))} />
          <span><span className="block font-semibold">이미 냈어요</span><span className="block text-sm text-muted-foreground">낸 사람의 가진 돈에서 빠지고 ‘낸 돈’에 들어가요</span></span>
        </label>
      </>}
      onSave={(d) => {
        const name = checkText(d.name, { max: 60 }).value
        let label = name
        update((x) => {
          const it = addAreaMoney(x, { area, categoryId: d.categoryId, itemId: d.itemId === NEW_ITEM ? undefined : d.itemId, name, amount: won(d.amount), payKind: d.payKind, date: d.date, payer: d.payer, paid: d.paid }, { item: uid('i'), payment: uid('pay') }, today)
          label = it.name
        })
        toast(`‘${label}’ ${fmtWon(d.amount)}을 ${AREA_LABEL[area]} 드는 돈에 넣었어요${d.paid ? ' · 냈어요' : d.date ? ` · ${monthText(monthOf(d.date))} 쓸 돈` : ''}`)
      }} />
  )
}
