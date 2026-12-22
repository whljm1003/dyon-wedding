import { ArrowDownUp, CalendarRange, Check, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { presetRange, rangeText, type TaskRange, type TaskSort } from '../lib/areas'
import { CalendarPanel, useSmallScreen } from './form'

/** 도구 줄 버튼 공통 모양: 높이 36px, 글자 14px. 켜지면 강조색 */
export const FILTER_BTN = 'inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-[14px] font-semibold whitespace-nowrap transition-colors'
const ON = 'border-primary bg-primary/10 text-primary'
const OFF = 'bg-card text-foreground hover:border-primary/40'
/* 375 기준 폭: 기간(이번 달 12월 1일 ~ 12월 31일 + ×) 약 200 + 이번 달 72 + 정렬 아이콘 36 + 사이 12 ≈ 320 ≤ 343 */

/**
 * 할 일 도구 줄(오너 2026-12-14): [기간 ▾] [이번 달] [정렬 ▾]. 한 줄(넘치면 기간 글씨만 말줄임).
 * - 기간: 누르면 바로 달력 범위 선택(PC 팝오버, 휴대폰 아래 시트). 고르면 "12월 1일 ~ 2027년 2월 28일" + × 로 해제
 * - 이번 달: 토글. 켜면 기간 = 이번 달 1일~말일, 기간을 직접 바꾸면 꺼짐
 * - 정렬: 날짜순(기본) / 우선순위 높은 순 / 낮은 순
 */
export function TaskToolbar({ range, onRange, sort, onSort, today }: { range: TaskRange; onRange: (r: TaskRange) => void; sort: TaskSort; onSort: (s: TaskSort) => void; today: string }) {
  const month = range.kind === 'range' && range.preset === 'month'
  return (
    <div data-task-filter="" role="toolbar" aria-label="할 일 도구" className="flex min-w-0 max-w-full flex-nowrap items-center gap-1.5">
      <RangeButton value={range} onChange={onRange} today={today} />
      <button type="button" aria-pressed={month} data-chip="month" onClick={() => onRange(month ? { kind: 'all' } : presetRange('month', today))}
        className={cn(FILTER_BTN, month ? ON : OFF)}>이번 달</button>
      {/* 기간을 고르면 휴대폰에서는 정렬을 아이콘만(기간 글씨가 잘리지 않게) */}
      <SortButton value={sort} onChange={onSort} compact={range.kind !== 'all'} />
    </div>
  )
}

const SORTS: [TaskSort, string, string][] = [['date', '날짜순', '날짜순'], ['high', '우선순위 높은 순', '높은 순'], ['low', '우선순위 낮은 순', '낮은 순']]
function SortButton({ value, onChange, compact }: { value: TaskSort; onChange: (s: TaskSort) => void; compact?: boolean }) {
  const cur = SORTS.find((s) => s[0] === value) ?? SORTS[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-sort-button="" aria-label={`정렬: ${cur[1]}`} className={cn(FILTER_BTN, value !== 'date' ? ON : OFF, compact && 'max-sm:w-9 max-sm:justify-center max-sm:px-0')}>
          <ArrowDownUp className="size-4 shrink-0" aria-hidden /><span className={cn(compact && 'max-sm:sr-only')}>{cur[2]}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {SORTS.map(([k, label]) => (
          <DropdownMenuItem key={k} data-sort={k} onSelect={() => onChange(k)} className="justify-between">
            {label}{value === k && <Check className="size-4" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** 기간 버튼: 누르면 바로 달력 범위 선택. 고른 뒤엔 글씨가 그 기간, 같은 알약 안 × 로 해제 */
function RangeButton({ value, onChange, today }: { value: TaskRange; onChange: (r: TaskRange) => void; today: string }) {
  const small = useSmallScreen()
  const [open, setOpen] = useState(false)
  const on = value.kind !== 'all'
  const month = value.kind === 'range' && value.preset === 'month'
  const trigger = (
    <button type="button" data-range-button="" aria-haspopup="dialog" aria-expanded={open} aria-label={on ? `기간 ${rangeText(value, today)} · 바꾸기` : '기간 고르기'}
      className={cn('inline-flex h-full min-w-0 items-center gap-1 rounded-full text-[14px] font-semibold', on ? 'pr-1 pl-3' : 'px-3')} onClick={() => setOpen(true)}>
      {/* 기간을 고르면 글씨가 길어 휴대폰에서는 달력 아이콘을 뺀다 */}
      <CalendarRange className={cn('size-4 shrink-0', on && 'max-sm:hidden')} aria-hidden />
      <span className={cn('num min-w-0 truncate', month && 'max-[375px]:hidden')}>{on ? rangeText(value, today) : '기간'}</span>
      {month && <span className="num min-[375px]:hidden">{Number(value.from.slice(5, 7))}월 전체</span>}
    </button>
  )
  const body = <RangePicker value={value} today={today} onDone={(r) => { onChange(r); setOpen(false) }} />
  return (
    <span data-range="" className={cn(FILTER_BTN, 'min-w-0 shrink gap-0 p-0', on ? ON : OFF)}>
      {small ? (
        <>
          {trigger}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent side="bottom" data-range-sheet="" className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-2xl">
              <SheetHeader className="pb-1"><SheetTitle>기간</SheetTitle><SheetDescription className="sr-only">시작일과 끝일을 골라요</SheetDescription></SheetHeader>
              <div className="mt-2 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{body}</div>
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent data-range-popover="" align="start" collisionPadding={12} className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto overscroll-contain p-0">{body}</PopoverContent>
        </Popover>
      )}
      {on && (
        <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0 rounded-full hover:bg-primary/10" aria-label="기간 해제" onClick={() => onChange({ kind: 'all' })}>
          <X className="size-4" />
        </Button>
      )}
    </span>
  )
}

/** 시작일~끝일 달력 + 아래 줄(고른 기간 · 적용) */
function RangePicker({ value, today, onDone }: { value: TaskRange; today: string; onDone: (r: TaskRange) => void }) {
  const [draft, setDraft] = useState<{ from?: string; to?: string }>(value.kind === 'range' ? { from: value.from, to: value.to } : {})
  const from = draft.from, to = draft.to ?? draft.from
  return (
    <div data-range-calendar="">
      <CalendarPanel range={draft} onRange={setDraft} initialMonth={(from ?? today).slice(0, 7)}
        footer={
          <div className="flex items-center justify-between gap-2 border-t p-2">
            <span className="num min-w-0 px-1 text-[13px] text-muted-foreground">{from ? rangeText({ kind: 'range', from, to: to! }, today) : '시작일을 고르세요'}</span>
            <Button type="button" size="sm" disabled={!from} onClick={() => from && onDone({ kind: 'range', from, to: to! < from ? from : to! })}>적용</Button>
          </div>
        } />
    </div>
  )
}
