import { AlertCircle, MoreHorizontal, Pencil, Trash2, X } from 'lucide-react'
import { createContext, useEffect, useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetClose, SheetContent } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

const MQ = '(max-width: 767px)'
/** 모바일(767px 이하) 여부 */
export function useIsMobile() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(MQ); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(MQ).matches,
    () => false,
  )
}

export type Validity = (key: string) => (ok: boolean) => void

/** 저장을 한 번 누른 뒤에는 입력칸이 손대지 않았어도 오류를 보인다 (열자마자 빨간 글씨 금지) */
export const ShowErrorsContext = createContext(false)

interface Props<T> {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: T
  title: ReactNode
  description?: ReactNode
  badges?: ReactNode
  /** 읽기 전용 상세 */
  view: ReactNode
  /** 편집 폼 */
  edit: (draft: T, setDraft: (fn: (d: T) => T) => void, valid: Validity) => ReactNode
  /** 저장을 막는 오류 목록 */
  validate?: (draft: T) => string[]
  onSave: (draft: T) => void
  onDelete?: () => void
  deleteConfirm?: ReactNode
  /** 새 항목처럼 바로 편집으로 열기 */
  startInEdit?: boolean
  /** 보기 모드 아래쪽 빠른 동작 */
  viewFooter?: ReactNode
  editLabel?: string
  /** 시트 안에서 여는 하위 화면은 시트를 겹치지 않고 가운데 모달로 */
  asDialog?: boolean
}

/**
 * 상세 보기 → 편집 → 저장/취소. 모바일은 아래에서, PC는 오른쪽에서 열린다.
 * 삭제는 ⋯ 메뉴 안에만 있고 확인을 받는다.
 */
export function EntitySheet<T>({ open, onOpenChange, value, title, description, badges, view, edit, validate, onSave, onDelete, deleteConfirm, startInEdit, viewFooter, editLabel = '수정', asDialog }: Props<T>) {
  const mobile = useIsMobile()
  const [mode, setMode] = useState<'view' | 'edit'>(startInEdit ? 'edit' : 'view')
  const [draft, setDraftState] = useState<T>(() => structuredClone(value))
  const [bad, setBad] = useState<Record<string, boolean>>({})
  const [confirmDel, setConfirmDel] = useState(false)
  // 편집 시작 시점의 값 (바뀐 내용이 있는지 비교용)
  const [base, setBase] = useState(() => JSON.stringify(value))
  const [confirmClose, setConfirmClose] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const formId = useId()

  useEffect(() => {
    if (open) { setMode(startInEdit ? 'edit' : 'view'); setDraftState(structuredClone(value)); setBad({}); setBase(JSON.stringify(value)); setConfirmClose(false); setSubmitted(false) }
    // 열릴 때만 초기화 (열린 동안 다른 기기에서 바뀐 값이 편집 중 초안을 덮지 않도록)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const setDraft = (fn: (d: T) => T) => setDraftState((d) => fn(d))
  const valid: Validity = (k) => (ok) => setBad((p) => (p[k] === !ok ? p : { ...p, [k]: !ok }))
  const errors = mode === 'edit' ? [...(validate?.(draft) ?? []), ...(Object.values(bad).some(Boolean) ? ['빨간 안내를 고쳐 주세요'] : [])] : []
  const startEdit = () => { setDraftState(structuredClone(value)); setBad({}); setBase(JSON.stringify(value)); setSubmitted(false); setMode('edit') }
  /** 편집 중 바뀐 내용 (형식 오류로 아직 반영되지 않은 입력도 포함) */
  const dirty = mode === 'edit' && (JSON.stringify(draft) !== base || Object.values(bad).some(Boolean))
  /** Esc·바깥 누르기·× 로 닫을 때: 바뀐 내용이 있으면 먼저 확인 */
  const requestOpenChange = (o: boolean) => { if (!o && dirty) setConfirmClose(true); else onOpenChange(o) }
  const cancel = () => { if (startInEdit) onOpenChange(false); else { setMode('view'); setBad({}) } }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // 편집 폼 안에서 연 모달(예: 새 업체 추가)의 저장이 바깥 폼까지 올라가 저장되지 않게
    e.stopPropagation()
    if (errors.length) {
      // 저장을 눌러야 오류를 보이고, 첫 오류 칸(없으면 첫 칸)으로 이동
      setSubmitted(true)
      const f = e.currentTarget
      requestAnimationFrame(() => (f.querySelector<HTMLElement>('[aria-invalid=true]') ?? f.querySelector<HTMLElement>('input, button[role=combobox]'))?.focus())
      return
    }
    onSave(draft)
    if (startInEdit) onOpenChange(false); else setMode('view')
  }

  const head = (
    <div className={cn('grid gap-2 border-b px-4 pt-3 pb-3 text-left', asDialog ? 'sm:px-5' : 'sm:px-6')}>
      {/* 제목 + 오른쪽 동작 묶음(⋯, ×)을 한 줄에: 같은 44px 버튼, 8px 간격 */}
      <div className="flex items-start gap-2">
        <DialogTitle className={cn('min-w-0 flex-1 pt-2 leading-snug', asDialog ? 'text-lg' : 'text-xl')}>{title}</DialogTitle>
        <SheetHeaderActions>
          {/* 삭제는 ⋯ 안에. 바로 편집으로 여는 화면(결제 수정 모달 등)은 편집 중에도 ⋯로 삭제 */}
          {onDelete && (mode === 'view' || startInEdit) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="더보기"><MoreHorizontal className="size-5" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {mode === 'view' && <DropdownMenuItem onSelect={startEdit}><Pencil />{editLabel}</DropdownMenuItem>}
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDel(true)}><Trash2 />삭제</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </SheetHeaderActions>
      </div>
      {badges && <div className="flex flex-wrap gap-2">{badges}</div>}
      {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{mode === 'edit' ? '수정' : '상세'}</DialogDescription>}
    </div>
  )
  const body = (
    <div className={cn('flex-1 overflow-y-auto overscroll-contain px-4', asDialog ? 'py-5 sm:px-5' : 'py-6 sm:px-6')}>
      {mode === 'view' ? <div className="grid gap-6">{view}</div>
        : <ShowErrorsContext.Provider value={submitted}>
            <form id={formId} noValidate className="grid gap-4" onSubmit={submit}>{edit(draft, setDraft, valid)}</form>
          </ShowErrorsContext.Provider>}
    </div>
  )
  const foot = (
    <div className={cn('flex items-center gap-2 border-t px-4 py-3', asDialog ? 'sm:px-5' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6')}>
      {mode === 'view' ? (
        <>
          {viewFooter}
          <Button className="ml-auto min-w-28" onClick={startEdit}><Pencil className="size-4" />{editLabel}</Button>
        </>
      ) : (
        <>
          {/* 칸에 빨간 안내가 있으면 그 안내 하나만 (아래에 겹쳐 쓰지 않음) */}
          {submitted && errors.length > 0 && !Object.values(bad).some(Boolean) && <span role="alert" className="mr-auto flex items-center gap-1 text-sm font-medium text-destructive"><AlertCircle className="size-4 shrink-0" />{errors[0]}</span>}
          <Button type="button" variant="outline" className="ml-auto" onClick={cancel}>취소</Button>
          <Button type="submit" form={formId} className="min-w-24">저장</Button>
        </>
      )}
    </div>
  )

  // 추가·편집으로 바로 여는 화면은 닫기(×) 대신 첫 입력칸에 포커스 (모달은 항상, 시트는 PC에서만 — 휴대폰 키보드가 바로 뜨지 않게)
  // 미리 채운 금액 칸(autoSelect)은 그 칸이 나중에 다시 포커스를 가져간다
  const focusFirst = (e: Event) => {
    if (!startInEdit || (!asDialog && mobile)) return
    e.preventDefault()
    requestAnimationFrame(() => {
      const f = document.getElementById(formId)
      const el = f?.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]), textarea:not([disabled])') ?? f?.querySelector<HTMLElement>('button[role=combobox]')
      el?.focus()
    })
  }

  return (
    <>
      {asDialog ? (
        <Dialog open={open} onOpenChange={requestOpenChange}>
          <DialogContent aria-describedby={undefined} onOpenAutoFocus={focusFirst}>{head}{body}{foot}</DialogContent>
        </Dialog>
      ) : (
        <Sheet open={open} onOpenChange={requestOpenChange}>
          <SheetContent side={mobile ? 'bottom' : 'right'} aria-describedby={undefined} showCloseButton={false} onOpenAutoFocus={focusFirst}
            className={cn('flex flex-col gap-0 p-0', mobile ? 'max-h-[92dvh] rounded-t-2xl' : 'w-full sm:max-w-xl')}>
            {mobile && <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-muted-foreground/30" aria-hidden />}
            {head}{body}{foot}
          </SheetContent>
        </Sheet>
      )}

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>저장하지 않고 닫을까요?</AlertDialogTitle>
            <AlertDialogDescription>바꾼 내용은 저장되지 않아요.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">계속 수정</AlertDialogCancel>
            <AlertDialogAction variant="destructive" className="h-11" onClick={() => { setConfirmClose(false); onOpenChange(false) }}>저장하지 않고 닫기</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {onDelete && (
        <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>삭제할까요?</AlertDialogTitle>
              <AlertDialogDescription>{deleteConfirm ?? '삭제하면 되돌릴 수 없어요.'}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11">취소</AlertDialogCancel>
              <AlertDialogAction variant="destructive" className="h-11" onClick={() => { onDelete(); onOpenChange(false) }}>삭제</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  )
}

/** 편집이 없는 단순 시트 (화면 도구: 초기값 가져오기, 이전 예산표 등) */
export function PanelSheet({ open, onOpenChange, title, description, children, wide, actions }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode; children: ReactNode; wide?: boolean; actions?: ReactNode }) {
  const mobile = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={mobile ? 'bottom' : 'right'} aria-describedby={undefined} showCloseButton={false}
        className={cn('flex flex-col gap-0 p-0', mobile ? 'max-h-[92dvh] rounded-t-2xl' : 'w-full sm:max-w-xl', wide && !mobile && 'sm:max-w-3xl')}>
        {mobile && <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-muted-foreground/30" aria-hidden />}
        <div className="grid gap-1 border-b px-4 pt-3 pb-3 sm:px-6">
          <div className="flex items-start gap-2">
            <DialogTitle className="min-w-0 flex-1 pt-2 text-xl leading-snug">{title}</DialogTitle>
            <SheetHeaderActions>{actions}</SheetHeaderActions>
          </div>
          {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
        </div>
        <div className="grid flex-1 content-start gap-4 overflow-y-auto overscroll-contain px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6">{children}</div>
      </SheetContent>
    </Sheet>
  )
}

/** 읽기 전용 상세 항목 목록 */
export function DetailList({ rows, className }: { rows: [ReactNode, ReactNode, string?][]; className?: string }) {
  return (
    <dl className={cn('grid divide-y rounded-xl border', className)}>
      {rows.map(([k, v, cls], i) => (
        <div key={i} className="flex items-start justify-between gap-4 px-4 py-3">
          <dt className="shrink-0 text-[15px] text-muted-foreground">{k}</dt>
          <dd className={cn('tnum min-w-0 text-right text-[15px] font-semibold break-words whitespace-pre-line', cls)}>{v === '' || v == null ? <span className="font-normal text-muted-foreground">—</span> : v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** 목록의 읽기 전용 한 줄 (눌러서 상세 열기). 왼쪽 빠른 동작(체크박스 등)은 lead로 */
export function ListRow({ lead, title, meta, right, onOpen, className, dim }: {
  lead?: ReactNode; title: ReactNode; meta?: ReactNode; right?: ReactNode; onOpen: () => void; className?: string; dim?: boolean
}) {
  return (
    // 테두리 없는 한 줄: 부모가 divide-y(구분선 목록)로 묶는다 — 카드 안에 테두리 카드를 겹치지 않게
    <div className={cn('group/row flex min-w-0 items-center gap-1', className)}>
      {lead && <div className="-ml-2 shrink-0">{lead}</div>}
      {/* 좁은 칸(16rem 미만)에서는 오른쪽 금액을 제목 아래로 내려 배지·제목이 눌리지 않게 */}
      <button type="button" onClick={onOpen} className="@container flex min-h-14 min-w-0 flex-1 items-center gap-3 py-3 text-left">
        <span className="flex min-w-0 flex-1 flex-col gap-1 @[16rem]:flex-row @[16rem]:items-center @[16rem]:gap-3">
          <span className="min-w-0 flex-1">
            <span className={cn('block text-base font-semibold group-hover/row:text-primary', dim && 'text-muted-foreground line-through')}>{title}</span>
            {meta && <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground [&>*]:max-w-full">{meta}</span>}
          </span>
          {right && <span className="num shrink-0 @[16rem]:text-right">{right}</span>}
        </span>
        <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-muted-foreground/60" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 18 6-6-6-6" /></svg>
      </button>
    </div>
  )
}

/** 시트 머리 오른쪽 동작 묶음: 추가 동작(⋯ 등) 뒤에 항상 닫기(×). 모두 44px, 8px 간격 */
export function SheetHeaderActions({ children }: { children?: ReactNode }) {
  return (
    <div className="-mr-2 flex shrink-0 items-center gap-2">
      {children}
      <SheetClose asChild>
        <Button variant="ghost" size="icon" aria-label="닫기"><X className="size-5" /></Button>
      </SheetClose>
    </div>
  )
}
