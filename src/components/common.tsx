import { AlertTriangle, Info, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Card } from '@/components/ui/card'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { PlannerData } from '@/lib/types'
import { fmtWon } from '@/lib/money'
import { APP_NAME } from '@/lib/labels'

/** 바로가기 칩이 접힌 섹션을 열 때 쓰는 이벤트 */
const OPEN_EVENT = 'wp:open-section'

/** 화면 안의 섹션으로 이동(접혀 있으면 연다) */
export function jumpToSection(id: string) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }))
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }))
}

/**
 * 화면 안의 큰 묶음. 접기·펼치기 화살표는 쓰지 않는다(오너 결정 2026-12-11) — 내용은 늘 보인다.
 * collapsible·defaultOpen·summary는 예전 호출 호환용으로만 받고 무시한다.
 * 설명은 한 줄(description)만 두고, 긴 설명은 info(ⓘ)로 숨긴다.
 */
export function Section({ id, title, description, info, actions, children, className }: {
  id?: string; title?: ReactNode; description?: ReactNode; info?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string
  /** @deprecated 장식 아이콘은 쓰지 않는다 (호환용으로만 받음) */
  icon?: LucideIcon
  collapsible?: boolean; defaultOpen?: boolean; summary?: ReactNode
}) {
  const info_ = info && <InfoTip className="-my-1" label={typeof title === 'string' ? `${title} 설명` : '설명'}>{info}</InfoTip>
  const desc = description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>
  return (
    <Card id={id} className={cn('gap-4 p-4 sm:p-6', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1">
            {title && <h3 className="flex items-center gap-1 text-lg leading-snug font-bold tracking-tight">{title}{info_}</h3>}
            {desc}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </Card>
  )
}

/** ⓘ 자세한 설명 (누르면 작은 창) */
export function InfoTip({ children, label = '설명 보기', className }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} className={cn('inline-grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground', className)}>
          <Info className="size-4" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(20rem,calc(100vw-2rem))] text-sm leading-relaxed">{children}</PopoverContent>
    </Popover>
  )
}

/** 긴 화면 위쪽의 섹션 바로가기 칩. 누르면 그 섹션으로 이동하고, 접혀 있으면 연다 */
export function JumpChips({ items }: { items: { id: string; label: ReactNode; tone?: 'warning' | 'danger' }[] }) {
  const go = jumpToSection
  return (
    <nav aria-label="이 화면 바로가기" className="flex flex-wrap gap-2">
      {items.map((x) => (
        <button key={x.id} type="button" onClick={() => go(x.id)}
          className={cn('inline-flex h-9 items-center gap-1 rounded-full border bg-card px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground hover:border-primary/40 hover:text-foreground',
            x.tone === 'warning' && 'border-warning/30 text-warning', x.tone === 'danger' && 'border-destructive/30 text-destructive')}>
          {x.label}
        </button>
      ))}
    </nav>
  )
}

/** 긴 목록: 처음 limit개만 보여 주고 '모두 보기(n)'로 펼친다 */
export function ShowMore<T>({ items, limit = 5, render, className, noun = '' }: { items: T[]; limit?: number; render: (x: T, i: number) => ReactNode; className?: string; noun?: string }) {
  // 목록은 구분선으로 나눈다(행마다 테두리 카드 대신)
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, limit)
  return (
    <div className={cn('grid', className)}>
      <div className="divide-y">{shown.map(render)}</div>
      {items.length > limit && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all}
          className="mt-1 flex min-h-11 items-center justify-center gap-1 rounded-md text-[15px] font-semibold text-primary hover:bg-muted/60">
          {all ? '처음 몇 개만 보기' : `${noun ? noun + ' ' : ''}모두 보기 (${items.length}개)`}
        </button>
      )}
    </div>
  )
}

type Tone = 'default' | 'danger' | 'warning' | 'success'
const STAT_TONE: Record<Tone, string> = {
  default: '',
  danger: 'border-destructive/25 bg-danger-soft',
  warning: 'border-warning/25 bg-warning-soft',
  success: 'border-success/20 bg-success-soft',
}
const VALUE_TONE: Record<Tone, string> = { default: 'text-foreground', danger: 'text-destructive', warning: 'text-warning', success: 'text-success' }

/** 핵심 숫자 카드: 이름(작게) → 숫자(크게) → 보조(작고 옅게) */
export function StatCard({ label, value, hint, tone = 'default', info, children, className }: {
  label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: Tone; icon?: LucideIcon; info?: ReactNode; children?: ReactNode; className?: string
}) {
  return (
    <Card className={cn('gap-1 p-4', STAT_TONE[tone], className)}>
      <div className="flex min-h-6 items-center justify-between gap-1 text-sm font-semibold text-muted-foreground">
        <span className="min-w-0">{label}</span>{info && <InfoTip className="-my-1 -mr-2" label={typeof label === 'string' ? `${label} 설명` : '설명'}>{info}</InfoTip>}
      </div>
      <div className={cn('num text-2xl font-bold tracking-tight sm:text-[1.75rem]', VALUE_TONE[tone])}>{value}</div>
      {hint && <div className="text-sm text-muted-foreground">{hint}</div>}
      {children}
    </Card>
  )
}

/** 접힌 섹션의 요약: 이름(작게) + 숫자(굵게) 몇 개를 한 줄씩. 각 묶음은 줄바꿈하지 않는다 */
export function Facts({ items, className }: { items: [ReactNode, ReactNode, ('warn' | 'bad' | 'good')?][]; className?: string }) {
  const tone = { warn: 'text-warning', bad: 'text-destructive', good: 'text-success' }
  return (
    <dl className={cn('flex flex-wrap gap-x-6 gap-y-2', className)}>
      {items.map(([k, v, t], i) => (
        <div key={i} className="flex items-baseline gap-2 whitespace-nowrap">
          <dt className="text-sm text-muted-foreground">{k}</dt>
          <dd className={cn('num text-[17px] font-bold', t && tone[t])}>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** 강조 안내 상자 */
export function Callout({ tone = 'info', icon: Icon = AlertTriangle, children, className, action }: {
  tone?: 'info' | 'warning' | 'danger' | 'success'; icon?: LucideIcon; children: ReactNode; className?: string; action?: ReactNode
}) {
  const t = { info: 'bg-info-soft text-info border-info/20', warning: 'bg-warning-soft text-warning border-warning/25', danger: 'bg-danger-soft text-destructive border-destructive/25', success: 'bg-success-soft text-success border-success/20' }[tone]
  return (
    <div className={cn('grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-3 rounded-xl border px-4 py-3 text-[15px] font-medium sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center', t, className)}>
      <Icon className="mt-0.5 size-5 shrink-0 sm:mt-0" aria-hidden />
      <div className="min-w-0">{children}</div>
      {action && <div className="col-start-2 sm:col-start-3">{action}</div>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children }: { icon?: LucideIcon; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center">
      {Icon && <Icon className="size-8 text-muted-foreground/70" />}
      <p className="font-semibold">{title}</p>
      {children && <div className="text-sm text-muted-foreground">{children}</div>}
    </div>
  )
}

/**
 * 예산 대비 막대: 기준은 예산. 진한 색 = 확정 금액, 옅은 색 = 미확정 금액, 예산을 넘친 부분은 빨간색.
 * 예산이 없으면 확정·미확정 비율만 보여 준다. 낸 돈은 막대가 아니라 글자로 따로 보여 준다.
 */
export function BudgetBar({ budget, confirmed, unconfirmed, className }: { budget: number; confirmed: number; unconfirmed: number; className?: string }) {
  const total = confirmed + unconfirmed
  const scale = Math.max(budget, total, 1)
  const inBudget = budget > 0 ? Math.min(total, budget) : total
  const darkW = Math.min(confirmed, inBudget) / scale * 100
  const lightW = Math.max(0, inBudget - confirmed) / scale * 100
  const overW = budget > 0 && total > budget ? (total - budget) / scale * 100 : 0
  return (
    <div className={cn('relative h-2.5 overflow-hidden rounded-full bg-muted', className)} role="img"
      aria-label={`확정 ${fmtWon(confirmed)}, 미확정 ${fmtWon(unconfirmed)}${budget > 0 ? `, 예산 ${fmtWon(budget)}${overW ? `, 초과 ${fmtWon(total - budget)}` : ''}` : ''}`}>
      <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${darkW}%` }} />
      <div className="absolute inset-y-0 bg-primary/35" style={{ left: `${darkW}%`, width: `${lightW}%` }} />
      {overW > 0 && <div className="absolute inset-y-0 right-0 bg-destructive" style={{ width: `${overW}%` }} />}
      {overW > 0 && <div className="absolute inset-y-0 w-0.5 bg-card" style={{ left: `${budget / scale * 100}%` }} aria-hidden />}
    </div>
  )
}

/** 예산 막대 범례 한 줄 */
export function BudgetBarLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
      <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-primary" aria-hidden />확정</span>
      <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-primary/35" aria-hidden />미확정</span>
      <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-destructive" aria-hidden />예산 초과</span>
      <span>· 막대 길이의 기준은 대분류 예산</span>
    </p>
  )
}

/** 막대 한 줄 (월별 현금, 비중 등) */
export function BarRow({ label, pct, value, tone = 'primary', labelWidth = 'w-16' }: { label: ReactNode; pct: number; value: ReactNode; tone?: 'primary' | 'danger'; labelWidth?: string }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className={cn('shrink-0 truncate text-muted-foreground', labelWidth)}>{label}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full', tone === 'danger' ? 'bg-destructive' : 'bg-primary')} style={{ width: Math.max(0, Math.min(100, pct)) + '%' }} />
      </div>
      <span className={cn('num w-20 shrink-0 text-right font-semibold', tone === 'danger' && 'text-destructive')}>{value}</span>
    </div>
  )
}

/** 모든 화면의 머리말: 제목 → 한 줄 설명. 머리말 아래 24px */
export function PageHeader({ title, description, actions }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6">
      {/* 제목 줄 오른쪽에 화면 도구(…) — 설명이 길어도 버튼이 혼자 한 줄을 차지하지 않게 */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-[1.375rem] leading-tight font-bold tracking-tight sm:text-2xl">{title}</h2>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {description && <p className="mt-1 text-[15px] text-muted-foreground">{description}</p>}
    </header>
  )
}

/** 결제 완료 체크 (확인 토스트 + 되돌리기) */
export function setPaymentPaid(update: (fn: (d: PlannerData) => void) => void, itemId: string, paymentId: string, paid: boolean, label: string, today: string) {
  let prev: { paid: boolean; paidDate: string; needsCheck?: boolean } | null = null
  update((d) => {
    const p = d.budget.items.find((i) => i.id === itemId)?.payments.find((x) => x.id === paymentId)
    if (!p) return
    prev = { paid: p.paid, paidDate: p.paidDate, needsCheck: p.needsCheck }
    p.paid = paid
    p.needsCheck = false
    if (paid && !p.paidDate) p.paidDate = today
  })
  toast.success(paid ? `‘${label}’ 결제 완료로 표시했어요` : `‘${label}’ 결제 완료를 취소했어요`, {
    action: {
      label: '되돌리기',
      onClick: () => update((d) => {
        const p = d.budget.items.find((i) => i.id === itemId)?.payments.find((x) => x.id === paymentId)
        const r = prev as { paid: boolean; paidDate: string; needsCheck?: boolean } | null
        if (!p || !r) return
        p.paid = r.paid
        p.paidDate = r.paidDate
        if (r.needsCheck) p.needsCheck = true
      }),
    },
    duration: 6000,
  })
}

/** 앱 이름: 같은 세리프 한 덩어리, 'dyon'만 색·기울임으로 구분. stacked면 두 줄(사이드바·로그인) */
export function AppName({ className, as: Tag = 'span', stacked }: { className?: string; as?: 'span' | 'h1'; stacked?: boolean }) {
  return (
    <Tag className={cn('font-serif leading-[1.1] tracking-tight', stacked ? 'block' : 'whitespace-nowrap', className)}>
      <span className="text-primary italic">{APP_NAME.prefix}</span>
      {stacked ? <br /> : ' '}
      <span>{APP_NAME.name}</span>
    </Tag>
  )
}
