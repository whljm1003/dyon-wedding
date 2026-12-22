import { Check, CircleDashed, Clock, MinusCircle, Search, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'muted' | 'primary'

export const TONE: Record<Tone, string> = {
  neutral: 'bg-secondary text-secondary-foreground border-border',
  info: 'bg-info-soft text-info border-info/20',
  warning: 'bg-warning-soft text-warning border-warning/25',
  success: 'bg-success-soft text-success border-success/25',
  danger: 'bg-danger-soft text-destructive border-destructive/25',
  muted: 'bg-muted text-muted-foreground border-border line-through decoration-1',
  primary: 'bg-primary text-primary-foreground border-primary',
}

const STATUS_STYLE: Record<string, { tone: Tone; icon: LucideIcon }> = {
  미확인: { tone: 'neutral', icon: CircleDashed },
  '확인 중': { tone: 'warning', icon: Search },
  '진행 중': { tone: 'info', icon: Clock },
  완료: { tone: 'success', icon: Check },
  '해당 없음': { tone: 'muted', icon: MinusCircle },
  미정: { tone: 'neutral', icon: CircleDashed },
  미문의: { tone: 'neutral', icon: CircleDashed },
  '문의 중': { tone: 'info', icon: Clock },
  '견적 수령': { tone: 'warning', icon: Search },
  '계약 완료': { tone: 'success', icon: Check },
  '가계약/계약 확인': { tone: 'success', icon: Check },
  보류: { tone: 'muted', icon: MinusCircle },
}
const styleOf = (s: string) => STATUS_STYLE[s] ?? { tone: 'neutral' as Tone, icon: CircleDashed }

/** 색 있는 상태 배지 */
export function Pill({ tone = 'neutral', className, children, icon: Icon }: { tone?: Tone; className?: string; children: React.ReactNode; icon?: LucideIcon }) {
  return <Badge variant="outline" className={cn('h-auto min-h-6 max-w-full gap-1 border text-left whitespace-nowrap', TONE[tone], className)}>{Icon && <Icon className="size-3.5" />}{children}</Badge>
}

/** 저장 값은 그대로 두고 보이는 말만 쉽게: 미확인 → 확인 전 */
export const STATUS_LABEL: Record<string, string> = { 미확인: '확인 전' }
export const statusText = (s: string) => STATUS_LABEL[s || '미확인'] ?? s
export function StatusPill({ status, className }: { status: string; className?: string }) {
  const s = styleOf(status)
  return <Pill tone={s.tone} icon={s.icon} className={className}>{statusText(status)}</Pill>
}

const PRIORITY_TONE: Record<string, Tone> = { 최우선: 'danger', 높음: 'warning', 보통: 'neutral' }
export const PriorityPill = ({ priority }: { priority: string }) => <Pill tone={PRIORITY_TONE[priority] ?? 'neutral'}>{priority}</Pill>
