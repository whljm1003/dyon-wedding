import { AlertCircle, AlertTriangle, CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight, Eraser, Heart } from 'lucide-react'
import { useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import { ShowErrorsContext } from './EntitySheet'
import { Button } from '@/components/ui/button'
import { Calendar, CalendarDayButton } from '@/components/ui/calendar'
import { Input } from '@/components/ui/input'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { commas, fmtKorean, isBlank } from '@/lib/money'
import { formatKoDate, parseYmd, WEDDING_DATE, ymd } from '@/lib/dates'
import { addMonths, longMonth, monthOf, todayStr } from '@/lib/months'
import { checkDate, checkDecimal, checkInt, checkMoney, checkText, MONEY_HELP } from '@/lib/validate'
import type { WonOrBlank } from '@/lib/types'

/** 칸 아래 안내: 오류(빨강) > 경고(주황) > 도움말(회색) */
export function FieldMessage({ id, error, warning, hint }: { id?: string; error?: string; warning?: string; hint?: ReactNode }) {
  if (error) return <p id={id} role="alert" className="mt-2 flex items-start gap-1 text-sm font-medium text-destructive"><AlertCircle className="mt-1 size-4 shrink-0" />{error}</p>
  if (warning) return <p id={id} className="mt-2 flex items-start gap-1 text-sm font-medium text-warning"><AlertTriangle className="mt-1 size-4 shrink-0" />{warning}</p>
  if (hint) return <p id={id} className="mt-2 text-sm text-muted-foreground">{hint}</p>
  return null
}

/**
 * 포인터를 누른 채 칸을 벗어나면(예: 저장 버튼 mousedown) 칸 아래 단위 버튼·도움말을 바로 없애지 않는다.
 * 바로 없애면 모달 높이가 줄어 버튼이 움직이고, 손을 뗄 때 클릭이 빗나간다. 손을 뗀 뒤(click 이후)에 정리한다.
 */
let pointerIsDown = false
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pointerIsDown = true }, true)
  window.addEventListener('pointerup', () => { pointerIsDown = false }, true)
  window.addEventListener('pointercancel', () => { pointerIsDown = false }, true)
}
function afterPointer(fn: () => void) {
  if (!pointerIsDown) { fn(); return }
  window.addEventListener('pointerup', () => setTimeout(fn, 0), { once: true, capture: true })
}

/** 입력 중에는 친 그대로, 입력이 끝나면 정리된 값으로 */
function useDraft<T>(value: T, format: (v: T) => string) {
  const [draft, setDraft] = useState<string | null>(null)
  return { draft, setDraft, shown: draft ?? format(value) }
}

/**
 * 금액 입력: 입력 중 쉼표, "1500만"·"2억 5천만" 단위 입력, 칸 아래 "1,500만 원" 표시.
 * 휴대폰에서도 한글 단위를 칠 수 있게 일반 키보드(inputMode=text)를 쓰고,
 * 칸을 누르고 있는 동안 아래에 '+천·+만·+억' 단위 버튼을 보여 숫자만 친 뒤 단위를 붙일 수 있게 한다.
 * 형식이 틀리면 저장하지 않고 빨간 안내만 띄운다(기존 값 유지). 한글 조합 중에는 검사를 미룬다.
 */
export function MoneyInput({ value, onChange, onValidity, label, placeholder = '금액 입력', className, inputClassName, compact, hint, warning: extWarning, ariaLabel, required, id: idProp, autoSelect }: {
  value: WonOrBlank
  onChange: (v: WonOrBlank) => void
  onValidity?: (ok: boolean) => void
  label?: ReactNode
  placeholder?: string
  className?: string
  inputClassName?: string
  /** 칸 아래 안내를 오류일 때만 보여 줌 (좁은 목록용) */
  compact?: boolean
  hint?: ReactNode
  warning?: string
  ariaLabel?: string
  required?: boolean
  id?: string
  /** 열자마자 포커스하고 값을 선택(미리 채운 금액을 바로 고쳐 쓰게) */
  autoSelect?: boolean
}) {
  const autoId = useId()
  const id = idProp ?? autoId
  const { draft, setDraft, shown } = useDraft(value, (v) => (isBlank(v) ? '' : commas(Number(v))))
  const composing = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // 모달의 기본 포커스가 끝난 뒤 금액 칸을 잡고 전체 선택
  useEffect(() => {
    if (!autoSelect) return
    const t = window.setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select() }, 60)
    return () => window.clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [focused, setFocused] = useState(false)
  const [check, setCheck] = useState<ReturnType<typeof checkMoney>>({ value })
  const okRef = useRef(true)
  const report = (ok: boolean) => { if (okRef.current !== ok) { okRef.current = ok; onValidity?.(ok) } }
  useEffect(() => () => { if (!okRef.current) onValidity?.(true) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function handle(text: string) {
    setDraft(text)
    if (composing.current) return
    const c = checkMoney(text, { required })
    setCheck(c)
    report(!c.error)
    if (!c.error) onChange(c.value)
  }
  // 입력 중 쉼표: 숫자(와 쉼표)만 쳤을 때는 쉼표를 세 자리마다 다시 넣는다 (지우는 중에도 자리가 어긋나지 않게)
  function withCommas(text: string) {
    if (!/^[\d,]+$/.test(text)) return text
    const digits = text.replace(/,/g, '')
    return digits.length > 3 ? commas(Number(digits)) : digits
  }
  // 단위 버튼: 숫자로 끝날 때만 그 뒤에 단위를 붙인다 ("1500" → "1500만")
  const canUnit = /\d$/.test(shown)
  const addUnit = (u: string) => { if (canUnit && !composing.current) handle(shown + u) }
  // 입력 중이 아니면 저장된 값 기준으로 다시 판단 (기존 값이 커도 지우지 않고 경고만)
  const live = draft === null ? checkMoney(isBlank(value) ? '' : String(value)) : check
  const error = draft === null ? undefined : live.error
  const warning = live.warning ?? extWarning
  const readable = !error && !isBlank(value) && Number(value) >= 10000 ? fmtKorean(value) : undefined
  return (
    <div className={cn('min-w-0', className)}>
      {label && <Label htmlFor={id} className="mb-2 text-sm font-semibold text-foreground/80">{label}{required && <span className="text-destructive">*</span>}</Label>}
      <div className="relative">
        <Input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="text"
          autoComplete="off"
          enterKeyHint="done"
          aria-label={ariaLabel}
          aria-invalid={!!error || undefined}
          aria-describedby={`${id}-msg`}
          placeholder={placeholder}
          value={shown}
          className={cn('num pr-8 text-right font-semibold', inputClassName)}
          onFocus={() => { setFocused(true); setDraft(isBlank(value) ? '' : commas(Number(value))) }}
          onCompositionStart={() => { composing.current = true }}
          onCompositionEnd={(e) => { composing.current = false; handle(e.currentTarget.value) }}
          onChange={(e) => handle(withCommas(e.target.value))}
          onBlur={() => { const keep = !!error; afterPointer(() => { setFocused(false); if (!keep) setDraft(null) }) }}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">원</span>
      </div>
      {focused && (
        // 누를 때 입력칸 포커스를 뺏지 않도록 pointer/mouse down 기본 동작을 막는다 (키보드가 내려가지 않게)
        <div className="mt-2 ml-auto grid w-full max-w-60 grid-cols-3 gap-1.5" role="group" aria-label="단위 붙이기">
          {['천', '만', '억'].map((u) => (
            <Button key={u} type="button" variant="outline" size="sm" tabIndex={-1} disabled={!canUnit}
              className="h-9 min-w-0 rounded-full px-1 text-[15px] font-semibold"
              onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}
              onClick={() => addUnit(u)}>+{u}</Button>
          ))}
        </div>
      )}
      {compact ? <FieldMessage id={`${id}-msg`} error={error} warning={warning} />
        : <FieldMessage id={`${id}-msg`} error={error} warning={warning} hint={readable ?? hint ?? (draft !== null && !shown ? MONEY_HELP : undefined)} />}
    </div>
  )
}

/** 정수 입력 (하객 수·개월 수·비율). 범위를 벗어나면 경고 */
export function IntInput({ value, onChange, onValidity, label, unit, min, max, className, ariaLabel, required }: {
  value: number | ''
  onChange: (v: number | '') => void
  onValidity?: (ok: boolean) => void
  label?: ReactNode; unit?: string; min?: number; max?: number; className?: string; ariaLabel?: string; required?: boolean
}) {
  const id = useId()
  const { setDraft, shown } = useDraft(value, (v) => (v === '' ? '' : String(v)))
  const [check, setCheck] = useState<ReturnType<typeof checkInt>>(() => checkInt(value === '' ? '' : String(value), { min, max, unit }))
  return (
    <div className={cn('min-w-0', className)}>
      {label && <Label htmlFor={id} className="mb-2 text-sm font-semibold text-foreground/80">{label}</Label>}
      <div className="relative">
        <Input id={id} type="text" inputMode="numeric" autoComplete="off" aria-label={ariaLabel} aria-invalid={!!check.error || undefined}
          value={shown} className={cn('num font-semibold text-right', unit && 'pr-12')}
          onChange={(e) => {
            setDraft(e.target.value)
            const c = checkInt(e.target.value, { min, max, unit, required })
            setCheck(c)
            onValidity?.(!c.error)
            if (!c.error) onChange(c.value)
          }}
          onBlur={() => { if (!check.error) setDraft(null) }} />
        {unit && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">{unit}</span>}
      </div>
      <FieldMessage error={check.error} warning={check.warning} />
    </div>
  )
}

/** 소수 허용 입력 (연이율) */
export function DecimalInput({ value, onChange, onValidity, label, unit, min, max, className }: {
  value: number | ''; onChange: (v: number | '') => void; onValidity?: (ok: boolean) => void; label?: ReactNode; unit?: string; min?: number; max?: number; className?: string
}) {
  const id = useId()
  const { setDraft, shown } = useDraft(value, (v) => (v === '' ? '' : String(v)))
  const [check, setCheck] = useState<ReturnType<typeof checkDecimal>>(() => checkDecimal(value === '' ? '' : String(value), { min, max, unit }))
  return (
    <div className={cn('min-w-0', className)}>
      {label && <Label htmlFor={id} className="mb-2 text-sm font-semibold text-foreground/80">{label}</Label>}
      <div className="relative">
        <Input id={id} type="text" inputMode="decimal" autoComplete="off" aria-invalid={!!check.error || undefined} value={shown}
          className={cn('num text-right font-semibold', unit && 'pr-10')}
          onChange={(e) => { setDraft(e.target.value); const c = checkDecimal(e.target.value, { min, max, unit }); setCheck(c); onValidity?.(!c.error); if (!c.error) onChange(c.value) }}
          onBlur={() => { if (!check.error) setDraft(null) }} />
        {unit && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">{unit}</span>}
      </div>
      <FieldMessage error={check.error} warning={check.warning} />
    </div>
  )
}

/** 날짜 선택: 달력 팝오버(한국어, 오늘·결혼식 날 표시, 지우기·오늘 버튼) + 형식·맥락 경고 */
const SMALL_MQ = '(max-width: 639px)'
/** 휴대폰 폭(<640px) 여부: 날짜 고르기를 가운데 모달로 띄울 때 */
export function useSmallScreen() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(SMALL_MQ); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(SMALL_MQ).matches,
    () => false,
  )
}
const CAL_FROM = '2024-01', CAL_TO = '2030-12'
const monthDate = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1)

const lastDay = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)

/**
 * 달력 고르기 본체(앱 공통): 머리(‹ 2027년 1월 ▾ ›) + 6주 고정 달력 + 아래 줄(지우기 · ♥ 결혼식 9/11 · 오늘)
 * - 월 이름을 누르면 달 격자로 바로 이동, '결혼식 9/11'은 결혼식 달로 이동
 * - from~to(달) 밖의 날짜·달은 흐리게, 고를 수 없음
 * - marks: 그날 무엇이 있으면 작은 점
 * 열 때마다 새로 그려져(팝오버·모달 안) 보던 달이 처음 값으로 돌아간다.
 */
export function CalendarPanel({ selected, initialMonth, onPick, onClear, from = CAL_FROM, to = CAL_TO, marks, range, onRange, footer }: {
  selected?: string; initialMonth?: string; onPick?: (v: string) => void; onClear?: () => void; from?: string; to?: string; marks?: (date: string) => boolean
  /** 기간 고르기(mode="range"): 시작일~끝일. 주면 한 날짜 고르기 대신 범위 */
  range?: { from?: string; to?: string }
  onRange?: (r: { from?: string; to?: string }) => void
  /** 아래 줄을 바꿔 넣기(기간 고르기의 '적용' 등) */
  footer?: ReactNode
}) {
  const date = parseYmd(selected ?? range?.from ?? '')
  const wedding = parseYmd(WEDDING_DATE)!
  const clamp = (d: Date) => { const m = monthOf(ymd(d)); return m < from ? monthDate(from) : m > to ? monthDate(to) : d }
  const [month, setMonth] = useState<Date>(() => clamp(date ?? (initialMonth ? monthDate(initialMonth) : new Date())))
  const [pickMonth, setPickMonth] = useState(false)
  const ym = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  const prev = addMonths(ym, -1), next = addMonths(ym, 1)
  const today = todayStr()
  const inRange = (v: string) => monthOf(v) >= from && monthOf(v) <= to
  const DayButton = useMemo(() => !marks ? undefined : function MarkedDay(props: ComponentProps<typeof CalendarDayButton>) {
    const has = marks(ymd(props.day.date))
    return (
      <CalendarDayButton {...props}>
        {props.children}
        <span className="flex h-1.5 items-center" aria-hidden>{has && <span data-day-mark="" className="size-1.5 rounded-full bg-primary in-data-[selected-single=true]:bg-primary-foreground" />}</span>
      </CalendarDayButton>
    )
  }, [marks])
  return (
    <div className="w-[min(20.5rem,calc(100vw-2rem))]">
      {/* 머리: 언제나 맨 위에 보이도록 달력과 같은 상자 안 첫 줄 */}
      <div data-date-picker-head="" className="flex items-center justify-between gap-1 border-b px-2 py-2">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="이전 달" disabled={pickMonth || prev < from} onClick={() => setMonth(monthDate(prev))}><ChevronLeft className="size-5" /></Button>
        <Button type="button" variant="ghost" size="sm" aria-expanded={pickMonth} aria-label={`${longMonth(ym)} · 달 고르기`} className="gap-1 text-base font-bold" onClick={() => setPickMonth(!pickMonth)}>
          <span className="num">{longMonth(ym)}</span><ChevronDown className={cn('size-4 text-muted-foreground transition-transform duration-200', pickMonth && 'rotate-180')} aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="다음 달" disabled={pickMonth || next > to} onClick={() => setMonth(monthDate(next))}><ChevronRight className="size-5" /></Button>
      </div>
      {pickMonth ? (
        <MonthGrid value={ym} from={from} to={to} onPick={(m) => { setMonth(monthDate(m)); setPickMonth(false) }} />
      ) : (
        onRange ? (
        <Calendar mode="range" selected={{ from: parseYmd(range?.from ?? '') ?? undefined, to: parseYmd(range?.to ?? '') ?? undefined }} month={month} onMonthChange={setMonth}
          onSelect={(r) => onRange({ from: r?.from ? ymd(r.from) : undefined, to: r?.to ? ymd(r.to) : undefined })}
          startMonth={monthDate(from)} endMonth={monthDate(to)} fixedWeeks hideNavigation
          disabled={[{ before: monthDate(from) }, { after: lastDay(to) }]}
          classNames={{ month_caption: 'hidden', root: 'w-full', months: 'relative flex w-full flex-col', month: 'flex w-full flex-col gap-2' }}
          className="w-full p-2 [--cell-size:--spacing(10)]"
          modifiers={{ wedding }} modifiersClassNames={{ wedding: 'wedding-day' }} />
        ) :
        <Calendar mode="single" selected={date} month={month} onMonthChange={setMonth} onSelect={(d) => d && onPick?.(ymd(d))}
          startMonth={monthDate(from)} endMonth={monthDate(to)} fixedWeeks hideNavigation
          disabled={[{ before: monthDate(from) }, { after: lastDay(to) }]}
          classNames={{ month_caption: 'hidden', root: 'w-full', months: 'relative flex w-full flex-col', month: 'flex w-full flex-col gap-2' }}
          className="w-full p-2 [--cell-size:--spacing(10)]"
          modifiers={{ wedding }} modifiersClassNames={{ wedding: 'wedding-day' }}
          components={DayButton ? { DayButton } : undefined} />
      )}
      {footer ?? <div className="flex items-center justify-between gap-1 border-t p-2">
        {onClear && <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={!selected}><Eraser className="size-4" />지우기</Button>}
        <Button type="button" variant="ghost" size="sm" className="text-[13px] text-muted-foreground" disabled={!inRange(WEDDING_DATE)} onClick={() => { setMonth(wedding); setPickMonth(false) }}>
          <Heart className="size-3.5 fill-rose-400 text-rose-400" aria-hidden />결혼식 {wedding.getMonth() + 1}/{wedding.getDate()}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={!inRange(today)} onClick={() => onPick?.(today)}>오늘</Button>
      </div>}
    </div>
  )
}

/**
 * 달력 고르기를 띄우는 틀: PC는 칸 아래 팝오버(넘치면 위로),
 * 휴대폰(<640px)이거나 칸 위·아래 어느 쪽에도 달력 전체(약 430px)가 들어가지 않으면 가운데 모달.
 */
export function CalendarPopup({ title, trigger, children }: {
  title: string
  trigger: (p: { ref: React.RefObject<HTMLButtonElement>; onClick: () => void; open: boolean }) => React.ReactElement
  children: (close: () => void) => ReactNode
}) {
  const small = useSmallScreen()
  const [open, setOpen] = useState(false)
  const [modal, setModal] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const toggle = () => {
    if (!open) {
      const r = triggerRef.current?.getBoundingClientRect()
      const room = r ? Math.max(r.top, window.innerHeight - r.bottom) - 24 : 0
      setModal(small || room < 480) // 6주짜리 달은 약 470px
    }
    setOpen(!open)
  }
  const close = () => setOpen(false)
  return (
    <>
      <Popover open={open && !modal} onOpenChange={(o) => !o && close()}>
        <PopoverAnchor asChild>{trigger({ ref: triggerRef, onClick: toggle, open })}</PopoverAnchor>
        <PopoverContent data-date-picker="" className="w-auto p-0" align="start" collisionPadding={12}
          onInteractOutside={(e) => { if (triggerRef.current?.contains(e.target as Node)) e.preventDefault() }}>
          {children(close)}
        </PopoverContent>
      </Popover>
      <Dialog open={open && modal} onOpenChange={(o) => !o && close()}>
        <DialogContent data-date-picker="" aria-describedby={undefined} className="w-auto max-w-none">
          <DialogTitle className="sr-only">{title}</DialogTitle>
          {children(close)}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** 날짜 칸: 누르면 CalendarPanel */
export function DateInput({ value, onChange, label, warning, className, ariaLabel, placeholder = '날짜 선택', onPicked }: {
  value: string; onChange: (v: string) => void; label?: ReactNode; warning?: string; className?: string; ariaLabel?: string; placeholder?: string
  /** 사용자가 달력에서 날짜를 골랐을 때 (자동 연동용) */
  onPicked?: (v: string) => void
}) {
  const id = useId()
  const c = checkDate(value ?? '')
  return (
    <div className={cn('min-w-0', className)}>
      {label && <Label htmlFor={id} className="mb-2 text-sm font-semibold text-foreground/80">{label}</Label>}
      <CalendarPopup title={`${typeof label === 'string' ? label : '날짜'} 고르기`}
        trigger={({ ref, onClick }) => (
          <Button ref={ref} id={id} type="button" variant="outline" onClick={onClick} aria-label={ariaLabel ?? (typeof label === 'string' ? label : '날짜')} aria-invalid={!!c.error || undefined}
            className={cn('w-full justify-start gap-2 bg-card px-3 text-left font-normal', !value && 'text-muted-foreground')}>
            <CalendarDays className="size-5 shrink-0 text-muted-foreground" />
            <span className="num truncate">{value ? formatKoDate(value) : placeholder}</span>
          </Button>
        )}>
        {(close) => <CalendarPanel selected={value} onPick={(v) => { onChange(v); onPicked?.(v); close() }} onClear={() => { onChange(''); close() }} />}
      </CalendarPopup>
      <FieldMessage error={c.error} warning={c.warning ?? warning} />
    </div>
  )
}

/** 달 격자(연도 넘기기): 날짜 고르기 머리에서 달로 바로 이동할 때 */
function MonthGrid({ value, from, to, onPick }: { value: string; from: string; to: string; onPick: (m: string) => void }) {
  const [year, setYear] = useState(Number(value.slice(0, 4)))
  const today = monthOf(todayStr())
  const wed = WEDDING_DATE.slice(0, 7)
  return (
    <div className="p-3">
      <div className="mb-2 flex items-center justify-between">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="이전 해" disabled={year <= Number(from.slice(0, 4))} onClick={() => setYear(year - 1)}><ChevronLeft className="size-5" /></Button>
        <b className="num">{year}년</b>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="다음 해" disabled={year >= Number(to.slice(0, 4))} onClick={() => setYear(year + 1)}><ChevronRight className="size-5" /></Button>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {Array.from({ length: 12 }, (_, i) => {
          const m = `${year}-${String(i + 1).padStart(2, '0')}`
          const sel = m === value
          return (
            <button key={m} type="button" data-month={m} disabled={m < from || m > to} onClick={() => onPick(m)}
              className={cn('flex h-11 flex-col items-center justify-center rounded-md text-[15px] font-semibold hover:bg-muted disabled:opacity-40',
                sel && 'bg-primary text-primary-foreground hover:bg-primary', !sel && m === today && 'ring-1 ring-primary ring-inset')}>
              <span className="num leading-none">{i + 1}월</span>
              {m === wed && <span className={cn('mt-0.5 text-[11px] leading-none', sel ? 'text-primary-foreground/90' : 'text-rose-600')}>결혼</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** 텍스트 입력: 앞뒤 공백 정리, 필수, 길이 제한 */
export function TextInput({ value, onChange, label, required, max = 60, placeholder, className, ariaLabel, inputClassName }: {
  value: string; onChange: (v: string) => void; label?: ReactNode; required?: boolean; max?: number; placeholder?: string; className?: string; ariaLabel?: string; inputClassName?: string
}) {
  const id = useId()
  const [touchedSelf, setTouched] = useState(false)
  // 칸을 벗어났거나 저장을 한 번 누른 뒤에만 오류를 보인다
  const showAll = useContext(ShowErrorsContext)
  const touched = touchedSelf || showAll
  const c = checkText(value ?? '', { required, max, label: typeof label === 'string' ? label : undefined })
  return (
    <div className={cn('min-w-0', className)}>
      {label && <Label htmlFor={id} className="mb-2 text-sm font-semibold text-foreground/80">{label}{required && <span className="text-destructive">*</span>}</Label>}
      <Input id={id} value={value ?? ''} placeholder={placeholder} aria-label={ariaLabel} maxLength={max + 20} aria-invalid={(touched && !!c.error) || undefined}
        className={inputClassName}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => { setTouched(true); const v = checkText(e.target.value, { max }).value; if (v !== e.target.value) onChange(v) }} />
      {touched && <FieldMessage error={c.error} />}
    </div>
  )
}

export interface Option { value: string; label: ReactNode }

/** shadcn Select 간편 래퍼. 저장된 값이 목록에 없어도 그대로 보이게 포함 */
export function SelectBox({ value, onChange, options, placeholder = '선택', label, className, triggerClassName, ariaLabel }: {
  value: string; onChange: (v: string) => void; options: (string | Option)[]; placeholder?: string; label?: ReactNode; className?: string; triggerClassName?: string; ariaLabel?: string
}) {
  const id = useId()
  const opts: Option[] = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)).filter((o) => o.value !== '')
  const all = value && !opts.some((o) => o.value === value) ? [{ value, label: value }, ...opts] : opts
  const EMPTY = '__empty__'
  const hasEmpty = options.some((o) => (typeof o === 'string' ? o : o.value) === '')
  return (
    <div className={cn('min-w-0', className)}>
      {label && <Label htmlFor={id} className="mb-2 text-sm font-semibold text-foreground/80">{label}</Label>}
      <Select value={value === '' ? (hasEmpty ? EMPTY : undefined) : value} onValueChange={(v) => onChange(v === EMPTY ? '' : v)}>
        <SelectTrigger id={id} aria-label={ariaLabel} className={cn('w-full', triggerClassName)}><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>
          {hasEmpty && <SelectItem value={EMPTY}>{(options.find((o) => (typeof o === 'string' ? o : o.value) === '') as Option | undefined)?.label || '선택 안 함'}</SelectItem>}
          {all.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

/** 월 선택: 연도 이동 + 12달 버튼 팝오버 */
/**
 * 달 고르기 격자(MonthPicker). 날짜까지 고르는 달력이 아니라 '달' 단위로 고른다.
 * - months(고를 수 있는 달 목록)가 두 해 이내면 연도별로 묶어 한 번에 보여 주고, 범위가 두 해를 넘으면 위쪽 ‹ 연도 ›로 넘긴다
 * - 칸은 달력처럼 4열(1~4월/5~8월/9~12월 자리)에 맞춰 놓아 ↑↓는 4달, ←→는 1달 이동. Enter로 선택, Esc로 닫기
 * - 선택한 달은 채운 색, 오늘이 속한 달은 테두리, 결혼식 달은 '결혼' 표시, marks에 있는 달은 작은 점
 * - 고를 수 있는 범위·검증은 쓰는 쪽 그대로(from/to 또는 months)
 */
export function MonthSelect({ value, onChange, label, from = '2026-01', to = '2028-12', months, marks, className, allowEmpty, emptyLabel = '결제월과 같음', variant = 'field', ariaLabel, triggerClassName }: {
  value: string; onChange: (v: string) => void; label?: ReactNode; from?: string; to?: string
  /** 고를 수 있는 달 목록 (주면 from/to 대신 이 목록만) */
  months?: readonly string[]
  /** 작은 점을 찍을 달 (예: 남은 할 일이 있는 달) */
  marks?: Record<string, boolean>
  className?: string; allowEmpty?: boolean; emptyLabel?: string
  /** field: 입력칸 모양 / title: 화면 머리의 '2026년 12월 ▾' */
  variant?: 'field' | 'title'
  ariaLabel?: string; triggerClassName?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const lo = months?.length ? months[0] : from
  const hi = months?.length ? months[months.length - 1] : to
  const allowed = (m: string) => (months ? months.includes(m) : m >= from && m <= hi)
  const minY = Number(lo.slice(0, 4)), maxY = Number(hi.slice(0, 4))
  const grouped = maxY - minY <= 1
  const [year, setYear] = useState(Number((value || lo).slice(0, 4)))
  const gridRef = useRef<HTMLDivElement>(null)
  const today = monthOf(todayStr())
  const wedding = WEDDING_DATE.slice(0, 7)
  const pick = (v: string) => { onChange(v); setOpen(false) }
  const ym = (y: number, mo: number) => `${y}-${String(mo).padStart(2, '0')}`
  const years = grouped ? Array.from({ length: maxY - minY + 1 }, (_, i) => minY + i) : [year]

  const focusMonth = (m: string) => requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-month="${m}"]`)?.focus())
  function onKey(e: React.KeyboardEvent) {
    const cur = (document.activeElement as HTMLElement | null)?.dataset?.month
    if (!cur) return
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key]
    if (!step) return
    e.preventDefault()
    // 고를 수 있는 다음 달까지 건너뛴다 (범위 밖이면 멈춤)
    let m = addMonths(cur, step)
    for (let i = 0; i < 24 && !allowed(m) && m >= lo && m <= hi; i++) m = addMonths(m, step > 0 ? 1 : -1)
    if (!allowed(m)) return
    if (!grouped && Number(m.slice(0, 4)) !== year) setYear(Number(m.slice(0, 4)))
    focusMonth(m)
  }

  const label_ = value ? longMonth(value) : allowEmpty ? emptyLabel : '월 선택'
  return (
    <div className={cn('min-w-0', className)}>
      {label && <Label htmlFor={id} className="mb-2 text-sm font-semibold text-foreground/80">{label}</Label>}
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setYear(Number((value || lo).slice(0, 4))) }}>
        <PopoverTrigger asChild>
          {variant === 'title' ? (
            <Button id={id} type="button" variant="ghost" data-month-trigger="" aria-label={ariaLabel ? `${ariaLabel}: ${label_}` : undefined} className={cn('gap-1 px-2 text-[17px] font-bold', triggerClassName)}>
              <span className="num truncate">{label_}</span><ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Button>
          ) : (
            <Button id={id} type="button" variant="outline" data-month-trigger="" aria-label={ariaLabel} className={cn('w-full justify-start gap-2 bg-card px-3 font-normal', !value && 'text-muted-foreground', triggerClassName)}>
              <CalendarRange className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="num truncate">{label_}</span>
            </Button>
          )}
        </PopoverTrigger>
        {/* 아래에 띄우고, 화면 밖으로 넘치면 Radix가 위로 뒤집는다 */}
        <PopoverContent data-month-picker="" side="bottom" align={variant === 'title' ? 'center' : 'start'} collisionPadding={12}
          className="w-[min(20rem,calc(100vw-2rem))] p-3"
          onOpenAutoFocus={(e) => { e.preventDefault(); focusMonth(value && allowed(value) ? value : (allowed(today) ? today : lo)) }}>
          {!grouped && (
            <div className="mb-2 flex items-center justify-between">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="이전 해" disabled={year <= minY} onClick={() => setYear(year - 1)}><ChevronLeft className="size-5" /></Button>
              <b className="num">{year}년</b>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="다음 해" disabled={year >= maxY} onClick={() => setYear(year + 1)}><ChevronRight className="size-5" /></Button>
            </div>
          )}
          <div ref={gridRef} role="grid" aria-label="달 고르기" onKeyDown={onKey} className="grid gap-3">
            {years.map((y) => {
              const inYear = Array.from({ length: 12 }, (_, i) => ym(y, i + 1)).filter((m) => grouped ? allowed(m) : true)
              if (!inYear.length) return null
              return (
                <div key={y} role="row">
                  {grouped && <div className="num mb-1 text-sm font-semibold text-muted-foreground">{y}년</div>}
                  <div className="grid grid-cols-4 gap-1.5">
                    {inYear.map((m, i) => {
                      const mo = Number(m.slice(5, 7))
                      const ok = allowed(m)
                      const sel = m === value
                      return (
                        <button key={m} type="button" role="gridcell" data-month={m} disabled={!ok} aria-selected={sel}
                          aria-label={`${longMonth(m)}${m === today ? ', 이번 달' : ''}${m === wedding ? ', 결혼식 달' : ''}${marks?.[m] ? ', 남은 할 일 있음' : ''}`}
                          style={i === 0 ? { gridColumnStart: ((mo - 1) % 4) + 1 } : undefined}
                          onClick={() => pick(m)}
                          className={cn('relative flex h-11 flex-col items-center justify-center rounded-md text-[15px] font-semibold transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                            sel ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                            !sel && m === today && 'ring-1 ring-primary ring-inset',
                            !ok && 'pointer-events-none text-muted-foreground/40')}>
                          <span className="num leading-none">{mo}월</span>
                          {m === wedding && <span className={cn('mt-0.5 text-[11px] leading-none font-medium', sel ? 'text-primary-foreground/90' : 'text-rose-600')}>결혼</span>}
                          {marks?.[m] && <span aria-hidden className={cn('absolute top-1.5 right-1.5 size-1.5 rounded-full', sel ? 'bg-primary-foreground' : 'bg-warning')} />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          {allowEmpty && <Button type="button" variant="ghost" size="sm" className="mt-2 w-full" onClick={() => pick('')}>{emptyLabel}</Button>}
        </PopoverContent>
      </Popover>
    </div>
  )
}

