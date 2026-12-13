import { signOut } from 'firebase/auth'
import {
  AlertTriangle, Archive, CalendarCheck, Check, CloudOff, Download, FileUp, Home as HomeIcon, Landmark, LayoutDashboard, Loader2, Lock, MoreHorizontal, Plane, Plus, Receipt, Store, Upload, Wallet,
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
import { AddPlanSheet } from './components/AddPlanSheet'
import { MONTHS } from './lib/defaults'
import { auth } from './lib/firebase'
import { migrate } from './lib/migrate'
import { monthOf, todayStr } from './lib/months'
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
import { Monthly } from './views/Monthly'
import { Overview } from './views/Overview'
import { Vendors } from './views/Vendors'

/**
 * 메뉴는 이 배열 한 곳에서만 정한다: 화면 키(= 경로)·아이콘. 이름은 VIEW_LABELS, 경로는 hashOf(키).
 * 사이드바는 이 순서 그대로, 휴대폰 아래 탭은 앞 4개, 나머지는 '더보기'에 같은 순서로.
 */
const NAV: [ViewKey, LucideIcon][] = [
  ['overview', LayoutDashboard], ['monthly', CalendarCheck], ['wedding', Receipt], ['funds', Wallet],
  ['honeymoon', Plane], ['home', HomeIcon], ['vendors', Store],
]
const TABBAR: ViewKey[] = NAV.slice(0, 4).map(([k]) => k)
const MORE_VIEWS: ViewKey[] = NAV.slice(4).map(([k]) => k)
const TITLES = VIEW_TITLES

const VIEW_KEYS: ViewKey[] = ['overview', 'monthly', 'wedding', 'funds', 'honeymoon', 'home', 'vendors']
/** '#budget' → 예산, '#funds' → 자금. 예전 주소(#money·#money-spend·#money-fund·#wedding)는 예산으로 */
export function parseHash(hash = typeof location === 'undefined' ? '' : location.hash): { view: ViewKey } {
  const h = hash.replace(/^#/, '')
  if (h === 'budget' || h === 'wedding' || h.startsWith('money')) return { view: 'wedding' }
  return { view: (VIEW_KEYS as string[]).includes(h) ? (h as ViewKey) : 'overview' }
}
const hashOf = (v: ViewKey) => (v === 'wedding' ? '#budget' : `#${v}`)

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
  const [view, setView] = useState<ViewKey>(() => parseHash().view)
  const [month, setMonth] = useState(() => (MONTHS.includes(monthOf(todayStr())) ? monthOf(todayStr()) : MONTHS[0]))
  const [newTask, setNewTask] = useState(false)
  const [moneyTool, setMoneyTool] = useState<MoneyTool>(null)
  // 다른 화면(업체 등)에서 지출 항목을 열 때: 예산으로 가서 그 항목 시트를 연다(시트를 겹치지 않음)
  const [focusItem, setFocusItem] = useState<string | null>(null)
  const openItem = (id: string) => { setView('wedding'); setFocusItem(id); window.scrollTo({ top: 0 }) }
  const [pendingImport, setPendingImport] = useState<PlannerData | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const toast = useCallback((s: string) => { sonner.success(s) }, [])
  /** 화면 이동 */
  const go = (v: ViewKey) => { setView(v); window.scrollTo({ top: 0 }) }
  // 주소 해시로 화면을 바로 열 수 있게 (#budget·#funds 등), 뒤로가기 대신 현재 위치만 반영
  useEffect(() => {
    const h = hashOf(view)
    if (location.hash !== h) history.replaceState(null, '', h)
  }, [view])
  useEffect(() => {
    const on = () => setView(parseHash().view)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const goMonth = (m: string) => { setMonth(m); go('monthly') }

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
  const iconOf = (k: ViewKey) => NAV.find((n) => n[0] === k)![1]
  const backupItems = <>
    <DropdownMenuItem onSelect={exportBackup}><Download />백업 내보내기</DropdownMenuItem>
    <DropdownMenuItem onSelect={() => fileRef.current?.click()}><Upload />백업 가져오기</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem onSelect={() => auth && signOut(auth)}><Lock />잠그기</DropdownMenuItem>
  </>
  // 화면 머리의 "…"는 그 화면만의 도구가 있을 때만 (예산: 초기값·이전 예산표, 자금: 대출·월별 흐름·시뮬레이션)
  const screenTools = (view === 'wedding' || view === 'funds') && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label={`${VIEW_LABELS[view]} 도구`}><MoreHorizontal className="size-5" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {view === 'funds' && <DropdownMenuItem onSelect={() => setMoneyTool('detail')}><Landmark />대출·월별 흐름·시뮬레이션</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => setMoneyTool('seed')}><FileUp />초기값 가져오기</DropdownMenuItem>
        {view === 'wedding' && <DropdownMenuItem onSelect={() => setMoneyTool('legacy')}><Archive />이전 예산표 보기</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
  const inMore = MORE_VIEWS.includes(view)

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
            <button key={k} data-view={k} onClick={() => go(k)} aria-current={view === k ? 'page' : undefined}
              className={cn('flex h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold text-muted-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/50',
                view === k ? 'bg-card text-primary shadow-sm ring-1 ring-border' : 'hover:bg-foreground/5 hover:text-foreground')}>
              <Icon className="size-5" />{VIEW_LABELS[k]}
            </button>
          ))}
        </nav>
        {/* 앱 전체 메뉴는 여기 한 곳: 저장 상태 + 백업·잠그기 */}
        <div className="mt-auto grid gap-3 border-t px-2 pt-4">
          <p className="text-sm text-muted-foreground">2027년 9월 11일 토요일 · 문학의집</p>
          <div className="flex items-center justify-between gap-2">
            <SaveStatus status={status} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="앱 메뉴"><MoreHorizontal className="size-5" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="w-56">{backupItems}</DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </aside>
      </div>

      <div className="min-w-0">
        {/* 모바일·태블릿 상단: 앱 이름 + 저장 상태만 (화면 이동은 하단 탭 바) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b bg-background/95 px-4 backdrop-blur lg:hidden">
          <AppName className="min-w-0 truncate text-[1.2rem]" />
          <SaveStatus status={status} />
        </header>

        <main className="pb-tabbar mx-auto w-full max-w-[1240px] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8 lg:pb-16">
          <PageHeader title={TITLES[view][0]} description={TITLES[view][1]}
            actions={<>
              {view === 'monthly' && <Button onClick={() => setNewTask(true)}><Plus className="size-5" />추가</Button>}
              {screenTools}
            </>} />
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => { importBackup(e.target.files?.[0]); e.target.value = '' }} />

          <div className="grid gap-6">
            {view === 'overview' && <Overview {...props} goMonth={goMonth} goView={go} />}
            {view === 'monthly' && <Monthly {...props} month={month} setMonth={setMonth} />}
            {view === 'wedding' && <Wedding {...props} openSeed={() => setMoneyTool('seed')} focusItem={focusItem} clearFocusItem={() => setFocusItem(null)} />}
            {view === 'funds' && <Money {...props} />}
            {view === 'honeymoon' && <Honeymoon {...props} />}
            {view === 'home' && <Home {...props} goView={go} />}
            {view === 'vendors' && <Vendors {...props} openItem={openItem} />}
          </div>
          <MoneyTools {...props} tool={moneyTool} setTool={setMoneyTool} onSeeded={() => undefined} />
          <PanelSheet wide open={moneyTool === 'detail'} onOpenChange={(o) => !o && setMoneyTool(null)} title="대출·월별 흐름·시뮬레이션" description="받은 축의금 기록, 대출·할부, 달마다 돈의 흐름, 가정해 보기">
            <div className="@container grid gap-6"><FundsDetail {...props} /></div>
          </PanelSheet>
        </main>
      </div>

      {/* 모바일·태블릿 하단 탭 바 */}
      <nav aria-label="화면" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto grid h-(--tabbar-h) max-w-xl grid-cols-5">
          {TABBAR.map((k) => {
            const Icon = iconOf(k)
            const on = view === k
            return (
              <button key={k} type="button" data-view={k} onClick={() => go(k)} aria-current={on ? 'page' : undefined}
                className={cn('relative flex flex-col items-center justify-center gap-1 text-[13px] font-semibold whitespace-nowrap', on ? 'text-primary' : 'text-muted-foreground')}>
                {on && <span aria-hidden className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />}
                <Icon className="size-[22px]" strokeWidth={on ? 2.25 : 1.75} aria-hidden />{TAB_LABELS[k]}
              </button>
            )
          })}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="더보기 메뉴" aria-current={inMore ? 'page' : undefined}
                className={cn('relative flex flex-col items-center justify-center gap-1 text-[13px] font-semibold whitespace-nowrap', inMore ? 'text-primary' : 'text-muted-foreground')}>
                {inMore && <span aria-hidden className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />}
                <MoreHorizontal className="size-[22px]" strokeWidth={inMore ? 2.25 : 1.75} aria-hidden />{inMore ? TAB_LABELS[view] : '더보기'}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-60">
              {MORE_VIEWS.map((k) => {
                const Icon = iconOf(k)
                return <DropdownMenuItem key={k} data-view={k} onSelect={() => go(k)} className={cn(view === k && 'font-semibold text-primary')}><Icon />{VIEW_LABELS[k]}</DropdownMenuItem>
              })}
              <DropdownMenuSeparator />
              {backupItems}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>

      {newTask && <AddPlanSheet data={data} month={month} open onOpenChange={(o) => !o && setNewTask(false)} update={updateCash} toast={toast} />}
      <AlertDialog open={!!pendingImport} onOpenChange={(o) => !o && setPendingImport(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>백업 파일로 덮어쓸까요?</AlertDialogTitle>
            <AlertDialogDescription>지금 데이터 전체가 백업 파일 내용으로 바뀌어요. 예산·자금·신혼집·신혼여행 데이터도 백업 시점으로 돌아가요. 먼저 현재 데이터를 백업 내보내기 해 두는 것을 권해요.</AlertDialogDescription>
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
