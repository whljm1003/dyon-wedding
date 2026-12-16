import { signOut } from 'firebase/auth'
import {
  AlertTriangle, Archive, ArrowLeft, Check, CloudOff, Target, Download, FileUp, Heart, Home as HomeIcon, Landmark, LayoutDashboard, Loader2, Lock, MoreHorizontal, Plane, Upload,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast as sonner } from 'sonner'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { AppName, PageHeader } from './components/common'
import { TAB_LABELS, VIEW_LABELS, VIEW_TITLES } from './lib/labels'
import { AreaSummaryLine } from './components/AreaSections'
import { auth } from './lib/firebase'
import { migrate } from './lib/migrate'
import type { PlannerData, ViewKey } from './lib/types'
import { usePlanner } from './lib/usePlanner'
import { applyWithCashAdjustDetail, type CashAdjustResult } from './lib/finance/cashAdjust'
import { syncGuestItem } from './lib/guests'
import { fmtWon, won } from './lib/money'
import type { UpdateOptions } from './views/types'
import { Money } from './views/Money'
import { MoneyTools, type MoneyTool } from './views/MoneyTools'
import { FundsDetail } from './views/Funds'
import { Wedding } from './views/Wedding'
import { PanelSheet } from './components/EntitySheet'
import { Home } from './views/Home'
import { Honeymoon } from './views/Honeymoon'
import { Overview } from './views/Overview'

/**
 * 메뉴는 이 배열 한 곳에서만 정한다(오너 결정 2026-12-14 메뉴 4개): 화면 키(= 경로)·아이콘. 이름은 VIEW_LABELS, 경로는 hashOf(키).
 * 사이드바와 휴대폰 아래 탭이 같은 배열을 같은 순서로 쓴다. 자금 현황(money)는 메뉴가 아니라 대시보드에서 연다.
 */
const NAV: [ViewKey, LucideIcon][] = [
  ['overview', LayoutDashboard], ['wedding', Heart], ['honeymoon', Plane], ['home', HomeIcon],
]
/** 메뉴에서 강조할 키: 자금 현황은 대시보드 아래 화면 */
const navOf = (v: ViewKey): ViewKey => (v === 'money' ? 'overview' : v)
const TITLES = VIEW_TITLES

/** 화면별 탭(첫 탭은 주소에 안 붙음): #wedding/cost 처럼 남겨 새로 고침·뒤로 가기에도 그 탭 */
export const VIEW_TABS: Partial<Record<ViewKey, string[]>> = {
  wedding: ['todo', 'cost', 'vendors'],
  honeymoon: ['todo', 'cost', 'plan'],
  home: ['todo', 'cost', 'info'],
  money: ['saving', 'budget', 'spent', 'todo'],
}
const firstTab = (v: ViewKey) => VIEW_TABS[v]?.[0] ?? ''

/**
 * 주소 해시 → 화면·탭. 예전 주소는 그 화면 첫 탭으로:
 * #monthly(체크리스트) → 대시보드, #budget·#vendors → 결혼식 준비, #funds·#money* → 자금 현황, #trip → 신혼여행 준비,
 * #wedding/checklist → 결혼식 업체, #home/checklist → 신혼집 할 일
 */
export function parseHash(hash = typeof location === 'undefined' ? '' : location.hash): { view: ViewKey; tab: string } {
  const [h, t = ''] = hash.replace(/^#/, '').split('/')
  const view: ViewKey = h === 'wedding' || h === 'budget' || h === 'vendors' ? 'wedding'
    : h === 'honeymoon' || h === 'trip' ? 'honeymoon'
    : h === 'home' ? 'home'
    : h === 'funds' || h.startsWith('money') ? 'money'
    : 'overview'
  // 잠깐 있던 체크리스트 탭 주소: 결혼식은 업체(업체 계약 전 확인), 신혼집은 할 일
  const t2 = view === 'home' && ['contract', 'loan'].includes(t) ? 'info' : view === 'wedding' && t === 'checklist' ? 'vendors' : t
  const tab = h === VIEW_KEY_OF[view] && VIEW_TABS[view]?.includes(t2) ? t2 : firstTab(view)
  return { view, tab }
}
const VIEW_KEY_OF: Record<ViewKey, string> = { overview: 'overview', wedding: 'wedding', honeymoon: 'honeymoon', home: 'home', money: 'money' }
const hashOf = (v: ViewKey, tab = '') => `#${v}${tab && tab !== firstTab(v) ? `/${tab}` : ''}`

/** 저장 상태를 아이콘 배지로 */
function SaveStatus({ status }: { status: string }) {
  const s =
    /대기|저장 중|불러오는/.test(status) ? { icon: Loader2, cls: 'text-muted-foreground', spin: true, text: /대기|저장 중/.test(status) ? '저장 중…' : status }
    : /실패/.test(status) ? { icon: AlertTriangle, cls: 'text-destructive bg-danger-soft', spin: false, text: '저장 실패 · 백업 권장' }
    : /오프라인/.test(status) ? { icon: CloudOff, cls: 'text-warning bg-warning-soft', spin: false, text: '오프라인 · 연결되면 저장' }
    : { icon: Check, cls: 'text-success bg-success-soft', spin: false, text: status.replace('저장 완료', '저장됨').replace('동기화됨', '저장됨') }
  const Icon = s.icon
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex h-8 items-center gap-2 rounded-full px-3 text-sm font-semibold whitespace-nowrap', s.cls)}>
      <Icon className={cn('size-4', s.spin && 'animate-spin')} /><span className="max-[359px]:sr-only">{s.text.split(' · ')[0]}</span><span className="max-sm:hidden">{s.text.includes(' · ') ? ' · ' + s.text.split(' · ').slice(1).join(' · ') : ''}</span>
    </span>
  )
}

export function Planner() {
  const { data, status, error, denied, update, replace } = usePlanner()
  const [route, setRoute] = useState(() => parseHash())
  const { view, tab } = route
  const setTab = (t: string) => setRoute((r) => ({ ...r, tab: t }))
  const [areaTool, setAreaTool] = useState<string | null>(null)
  const [moneyTool, setMoneyTool] = useState<MoneyTool>(null)
  const [pendingImport, setPendingImport] = useState<PlannerData | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const toast = useCallback((s: string) => { sonner.success(s) }, [])
  /** 화면 이동 */
  const go = (v: ViewKey, target?: 'info' | 'plan' | 'budget') => { setRoute({ view: v, tab: target ?? firstTab(v) }); window.scrollTo({ top: 0 }) }
  // 주소 해시에 화면·탭을 남긴다(화면·탭을 바꾸면 기록에 쌓여 뒤로 가기로 돌아감)
  useEffect(() => {
    const h = hashOf(view, tab)
    if (location.hash === h) return
    // 같은 화면·탭을 가리키는 예전 주소(#wedding/checklist 등)는 기록을 쌓지 않고 바꿔 둔다
    const cur = parseHash()
    if (location.hash && (cur.view !== view || cur.tab !== tab)) history.pushState(null, '', h); else history.replaceState(null, '', h)
  }, [view, tab])
  // 탭 줄이 가로로 넘치면(신혼집 375) 고른 탭이 보이게 탭 줄만 옆으로 민다
  useEffect(() => {
    const t = document.querySelector<HTMLElement>('[role=tablist] [role=tab][data-state=active]')
    const l = t?.parentElement
    if (!t || !l || l.scrollWidth <= l.clientWidth) return
    const left = t.offsetLeft - l.offsetLeft, right = left + t.offsetWidth
    if (left < l.scrollLeft) l.scrollLeft = left - 16
    else if (right > l.scrollLeft + l.clientWidth) l.scrollLeft = right - l.clientWidth + 16
  }, [view, tab, data === null])
  useEffect(() => {
    // 예전 주소(#vendors 등)는 같은 화면이어도 지금 주소로 바꿔 둔다
    const on = () => { const r = parseHash(); setRoute(r); if (location.hash !== hashOf(r.view, r.tab)) history.replaceState(null, '', hashOf(r.view, r.tab)) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  if (error) return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div className="grid max-w-md justify-items-center gap-4">
        <p className="text-lg">불러오지 못했어요: {error}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {denied && <Button onClick={() => auth && signOut(auth)}>다시 입장하기</Button>}
          <Button variant="outline" onClick={() => location.reload()}>새로 고침</Button>
        </div>
      </div>
    </div>
  )
  if (!data) return <div className="grid min-h-screen place-items-center text-muted-foreground"><Loader2 className="size-6 animate-spin" /> 플래너를 불러오는 중…</div>

  function exportBackup() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = `our-day-wedding-planner-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    toast('백업 파일을 내보냈어요')
  }

  async function importBackup(file?: File) {
    if (!file) return
    try {
      const x = JSON.parse(await file.text()) as PlannerData
      if (!x.tasks || !x.wedding) throw new Error('invalid')
      setPendingImport(x)
    } catch {
      sonner.error('올바른 백업 파일이 아니에요')
    }
  }

  // 모든 화면의 수정은 여기를 지난다: 가진 돈 기준 달 안에 낸 결제가 늘거나 줄면 '지금 가진 돈'을 그만큼 맞춘다(A2)
  const updateCash = (fn: (d: PlannerData) => void, opt?: UpdateOptions) => {
    if (opt?.noCashAdjust) { update(fn); return }
    let r: CashAdjustResult | null = null
    let by: { groom: number; bride: number; dg: number; db: number } | null = null
    let guest = { before: 0, after: 0 }
    update((d) => {
      const bp0 = d.finance.startCashByPerson ? { ...d.finance.startCashByPerson } : null
      r = applyWithCashAdjustDetail(d, fn)
      // 하객 수·계약 인원이 바뀌면 '하객 추가분'을 다시 계산
      guest = syncGuestItem(d)
      const bp1 = d.finance.startCashByPerson
      if (bp0 && bp1) by = { groom: won(bp1.groom), bride: won(bp1.bride), dg: won(bp0.groom) - won(bp1.groom), db: won(bp0.bride) - won(bp1.bride) }
    })
    const res = r as CashAdjustResult | null
    const gx = guest as { before: number; after: number }
    if (gx.before !== gx.after) sonner.info(`하객 추가분(계약 외, 예상) ${fmtWon(gx.before)} → ${fmtWon(gx.after)}`)
    const b = by as { groom: number; bride: number; dg: number; db: number } | null
    if (res && res.delta) {
      const delta = res.delta
      // 숫자 중심: '신랑 가진 돈 1,000,000원 → 700,000원 (스드메 패키지 계약금 300,000원)'
      const why = res.changes.map((c) => `${c.label} ${fmtWon(Math.abs(c.amount))}`).join(', ')
      const who = b ? [b.dg ? `신랑 가진 돈 ${fmtWon(b.groom + b.dg)} → ${fmtWon(b.groom)}` : '', b.db ? `신부 가진 돈 ${fmtWon(b.bride + b.db)} → ${fmtWon(b.bride)}` : ''].filter(Boolean).join(' · ') : ''
      sonner.success(`${who || `가진 돈 ${fmtWon(res.from)} → ${fmtWon(res.to)}`}${why ? ` (${why})` : ''}`, {
        action: { label: '되돌리기', onClick: () => update((d) => {
          d.finance.startCash = won(d.finance.startCash) + delta
          const bp = d.finance.startCashByPerson
          if (b && bp) { bp.groom = won(bp.groom) + b.dg; bp.bride = won(bp.bride) + b.db }
        }) },
        duration: 6000,
      })
    }
  }
  const props = { data, update: updateCash, toast }
  const backupItems = <>
    <DropdownMenuItem onSelect={exportBackup}><Download />백업 내보내기</DropdownMenuItem>
    <DropdownMenuItem onSelect={() => fileRef.current?.click()}><Upload />백업 가져오기</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem onSelect={() => auth && signOut(auth)}><Lock />잠그기</DropdownMenuItem>
  </>
  // 화면 머리의 "…"는 그 화면만의 도구가 있을 때만 (결혼식 준비: 초기값·이전 예산표, 자금 현황: 대출·월별 흐름·시뮬레이션)
  const screenTools = (view === 'wedding' || view === 'money') && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label={`${VIEW_LABELS[view]} 도구`}><MoreHorizontal className="size-5" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {view === 'money' && <DropdownMenuItem onSelect={() => setMoneyTool('detail')}><Landmark />대출·월별 흐름·시뮬레이션</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => setMoneyTool('seed')}><FileUp />초기값 가져오기</DropdownMenuItem>
        {view === 'wedding' && <DropdownMenuItem onSelect={() => setAreaTool('target')}><Target />결혼 비용 목표</DropdownMenuItem>}
        {view === 'wedding' && <DropdownMenuItem onSelect={() => setMoneyTool('legacy')}><Archive />이전 예산표 보기</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
  const cur = navOf(view)
  const appMenu = (side: 'top' | 'bottom', align: 'start' | 'end') => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="앱 메뉴"><MoreHorizontal className="size-5" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} side={side} className="w-56">{backupItems}</DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* 데스크톱 사이드바: 배경은 전체 높이 칸에 깔고, 내용은 화면 높이(h-dvh)로 고정해 스크롤해도 끊기지 않게 */}
      <div className="hidden border-r bg-sidebar lg:block">
      <aside className="sticky top-0 flex h-dvh flex-col overflow-y-auto px-4 py-6">
        <div className="px-2 pb-6">
          <AppName as="h1" stacked className="text-[1.65rem]" />
        </div>
        <nav aria-label="화면" className="grid gap-1">
          {NAV.map(([k, Icon]) => (
            <button key={k} data-view={k} onClick={() => go(k)} aria-current={cur === k ? 'page' : undefined}
              className={cn('flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold text-muted-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/50',
                cur === k ? 'bg-card text-primary shadow-sm ring-1 ring-border' : 'hover:bg-foreground/5 hover:text-foreground')}>
              <Icon className="size-5" />{VIEW_LABELS[k]}
            </button>
          ))}
        </nav>
        {/* 앱 전체 메뉴는 여기 한 곳: 저장 상태 + 백업·잠그기 */}
        <div className="mt-auto grid gap-3 border-t px-2 pt-4">
          <p className="text-sm text-muted-foreground">2027년 9월 11일 토요일 · 문학의집</p>
          <div className="flex items-center justify-between gap-2">
            <SaveStatus status={status} />
            {appMenu('top', 'start')}
          </div>
        </div>
      </aside>
      </div>

      <div className="min-w-0">
        {/* 모바일·태블릿 상단: 앱 이름 + 저장 상태 + 앱 메뉴(백업·잠그기). 화면 이동은 하단 탭 바 */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b bg-background/95 pr-2 pl-4 backdrop-blur lg:hidden">
          <AppName className="min-w-0 truncate text-[1.2rem]" />
          <span className="flex shrink-0 items-center gap-1"><SaveStatus status={status} />{appMenu('bottom', 'end')}</span>
        </header>

        <main className="pb-tabbar mx-auto w-full max-w-[1240px] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8 lg:pb-16">
          {view === 'money' && (
            <Button variant="ghost" size="sm" className="-mt-2 mb-2 -ml-2 px-2 text-muted-foreground" onClick={() => go('overview')}><ArrowLeft className="size-4" />대시보드</Button>
          )}
          <PageHeader title={TITLES[view][0]}
            description={view === 'wedding' ? <AreaSummaryLine data={data} area="wedding" /> : view === 'honeymoon' ? <AreaSummaryLine data={data} area="trip" /> : view === 'home' ? <AreaSummaryLine data={data} area="home" /> : TITLES[view][1]}
            actions={screenTools || undefined} />
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => { importBackup(e.target.files?.[0]); e.target.value = '' }} />

          <div className="grid gap-6">
            {view === 'overview' && <Overview {...props} goView={go} />}
            {view === 'wedding' && <Wedding {...props} openSeed={() => setMoneyTool('seed')} tab={tab} setTab={setTab} tool={areaTool} clearTool={() => setAreaTool(null)} />}
            {view === 'honeymoon' && <Honeymoon {...props} tab={tab} setTab={setTab} />}
            {view === 'home' && <Home {...props} tab={tab} setTab={setTab} />}
            {view === 'money' && <Money {...props} openFlow={() => setMoneyTool('detail')} tab={tab} setTab={setTab} />}
          </div>
          <MoneyTools {...props} tool={moneyTool} setTool={setMoneyTool} onSeeded={() => undefined} />
          <PanelSheet wide open={moneyTool === 'detail'} onOpenChange={(o) => !o && setMoneyTool(null)} title="대출·월별 흐름·시뮬레이션" description="받은 축의금 기록, 대출·할부, 달마다 돈의 흐름, 가정해 보기">
            <div className="@container grid gap-6"><FundsDetail {...props} /></div>
          </PanelSheet>
        </main>
      </div>

      {/* 모바일·태블릿 하단 탭 바 */}
      <nav aria-label="화면" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto grid h-(--tabbar-h) max-w-xl grid-cols-4">
          {NAV.map(([k, Icon]) => {
            const on = cur === k
            return (
              <button key={k} type="button" data-view={k} onClick={() => go(k)} aria-current={on ? 'page' : undefined}
                className={cn('relative flex flex-col items-center justify-center gap-1 text-[13px] font-semibold whitespace-nowrap', on ? 'text-primary' : 'text-muted-foreground')}>
                {on && <span aria-hidden className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />}
                <Icon className="size-[22px]" strokeWidth={on ? 2.25 : 1.75} aria-hidden />{TAB_LABELS[k]}
              </button>
            )
          })}
        </div>
      </nav>

      <AlertDialog open={!!pendingImport} onOpenChange={(o) => !o && setPendingImport(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>백업 파일로 덮어쓸까요?</AlertDialogTitle>
            <AlertDialogDescription>지금 데이터 전체가 백업 파일 내용으로 바뀌어요. 결혼식·신혼여행·신혼집·돈 데이터도 백업 시점으로 돌아가요. 먼저 현재 데이터를 백업 내보내기 해 두는 것을 권해요.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">취소</AlertDialogCancel>
            <AlertDialogAction className="h-11" onClick={() => { if (pendingImport) { replace(migrate(pendingImport)); toast('백업을 가져왔어요') } setPendingImport(null) }}>덮어쓰기</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
