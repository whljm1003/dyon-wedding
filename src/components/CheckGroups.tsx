import { ChevronRight, ListChecks, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast as sonner } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'
import { groupDone, HOME_TOPIC_LABEL, HOME_TOPICS, VENDOR_GROUP, type CheckGroupRow } from '../lib/areas'
import { uid } from '../lib/format'
import { addCheckGroup, homeCheckGroups, removeCheckGroup, renameCheckGroup } from '../lib/home'
import { checkText } from '../lib/validate'
import type { HomeTopic, PlannerData } from '../lib/types'
import { Checklist } from './Checklist'
import { EntitySheet, PanelSheet } from './EntitySheet'
import { SelectBox, TextInput } from './form'
import { ScheduleBadge } from './TaskBadges'

type Update = (fn: (d: PlannerData) => void) => void

/**
 * 체크리스트 묶음 한 줄(오너 2026-12-14 '하위 체크가 있는 할 일'): 왼쪽은 체크박스 대신 목록 아이콘, 제목 + 진행 뱃지 "0/5"(다 하면 초록 ✓),
 * 날짜가 있으면 일정 뱃지. 누르면 하위 항목 시트
 */
export function GroupRow({ g, schedule, onOpen }: { g: CheckGroupRow; schedule?: string; onOpen: () => void }) {
  const done = groupDone(g)
  return (
    <li data-group-row={g.id} className="flex min-h-12 items-center gap-1">
      <span className="-ml-2 grid size-11 shrink-0 place-items-center" aria-hidden>
        <ListChecks className={cn('size-5', done ? 'text-success' : 'text-muted-foreground')} />
      </span>
      <button type="button" onClick={onOpen} className="group/g flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 text-left">
        <span className={cn('min-w-0 grow text-[15px] font-medium group-hover/g:text-primary', done && 'text-muted-foreground')}>
          {g.name}<span className="sr-only"> 체크리스트</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span data-badge="progress" className={cn('num inline-flex h-6 items-center gap-0.5 rounded-md px-1.5 text-[12px] leading-none font-semibold', done ? 'bg-success-soft text-success' : 'bg-muted text-muted-foreground')}>
            <span className="sr-only">완료 </span>{g.done}/{g.total}
          </span>
          {schedule && <ScheduleBadge text={schedule} />}
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </span>
      </button>
    </li>
  )
}

/** 신혼집 묶음 삭제 + 되돌리기 토스트 */
function deleteHomeGroup(update: Update, id: string) {
  let removed: ReturnType<typeof removeCheckGroup> = null
  update((d) => { removed = removeCheckGroup(d, id) })
  const r = removed as ReturnType<typeof removeCheckGroup>
  if (!r) return
  sonner.success(`‘${r.group.name}’ 묶음을 삭제했어요`, { action: { label: '되돌리기', onClick: () => update((d) => {
    const gs = homeCheckGroups(d).map((g) => ({ ...g })); gs.splice(r.index, 0, r.group); d.homeCheckGroups = gs; d.homeChecks.push(...r.checks)
  }) }, duration: 6000 })
}

/**
 * 묶음 시트: 하위 항목 체크·추가·수정·삭제. 머리 ⋯ → 이름 수정 · 삭제(신혼집 묶음만, 기본 묶음은 이름만).
 * 결혼식 '업체 계약 전 확인'은 데이터에 묶음 이름 칸이 없어 항목만 다룬다.
 */
export function CheckGroupSheet({ data, update, toast, id, onClose }: { data: PlannerData; update: Update; toast: (s: string) => void; id: string; onClose: () => void }) {
  const [rename, setRename] = useState(false)
  const [del, setDel] = useState(false)
  const vendor = id === VENDOR_GROUP
  const g = vendor ? null : homeCheckGroups(data).find((x) => x.id === id)
  const name = vendor ? '업체 계약 전 확인' : g?.name ?? ''
  const items = vendor
    ? data.checks.map((n, i) => ({ id: String(i), name: n, done: !!data.checkDone[i] }))
    : data.homeChecks.filter((x) => x.stage === id)
  const done = items.filter((x) => x.done).length
  if (!vendor && !g) return null
  const setHome = (fn: (l: PlannerData['homeChecks']) => void) => update((d) => fn(d.homeChecks))
  return (
    <>
      <PanelSheet open onOpenChange={(o) => !o && onClose()} title={name} description={<span className="num">{done}/{items.length} 완료</span>}
        actions={!vendor && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`${name} 메뉴`}><MoreHorizontal className="size-5" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onSelect={() => setRename(true)}><Pencil />이름 수정</DropdownMenuItem>
              {!g?.builtin && <DropdownMenuItem variant="destructive" onSelect={() => setDel(true)}><Trash2 />삭제</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        )}>
        {vendor ? (
          <Checklist items={items} addLabel="확인할 것 추가"
            onToggle={(i, v) => update((d) => { d.checkDone[Number(i)] = v })}
            onSave={(r) => update((d) => { d.checks[Number(r.id)] = r.name })}
            onDelete={(i) => update((d) => { d.checks.splice(Number(i), 1); d.checkDone.splice(Number(i), 1) })}
            onAdd={(n) => update((d) => { d.checks.push(n); d.checkDone[d.checks.length - 1] = false })} />
        ) : (
          <Checklist items={items} addLabel="확인할 것 추가"
            onToggle={(i, v) => setHome((l) => { const x = l.find((k) => k.id === i); if (x) x.done = v })}
            onSave={(r) => setHome((l) => { const x = l.find((k) => k.id === r.id); if (x) x.name = r.name })}
            onDelete={(i) => update((d) => { d.homeChecks = d.homeChecks.filter((k) => k.id !== i) })}
            onAdd={(n) => setHome((l) => { l.push({ id: uid('hc'), stage: id, name: n, done: false }) })} />
        )}
      </PanelSheet>
      {rename && g && <GroupNameSheet update={update} toast={toast} edit={{ id: g.id, name: g.name, builtin: !!g.builtin }} onClose={() => setRename(false)} />}
      <AlertDialog open={del} onOpenChange={setDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>‘{name}’ 묶음을 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>묶음과 그 안의 항목을 삭제해요. 바로 뒤 ‘되돌리기’로 살릴 수 있어요.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">취소</AlertDialogCancel>
            <AlertDialogAction variant="destructive" className="h-11" onClick={() => { setDel(false); onClose(); deleteHomeGroup(update, id) }}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** 묶음 추가(주제 고르기) · 이름 수정 */
export function GroupNameSheet({ update, toast, edit, topic, onClose }: {
  update: Update; toast: (s: string) => void; onClose: () => void
  /** 이름 수정할 묶음. 없으면 새 묶음 */
  edit?: { id: string; name: string; builtin: boolean }
  /** 새 묶음의 처음 주제(그 탭) */
  topic?: HomeTopic
}) {
  return (
    <EntitySheet<{ name: string; topic: HomeTopic }> asDialog open onOpenChange={(o) => !o && onClose()} value={{ name: edit?.name ?? '', topic: topic ?? 'contract' }} startInEdit view={null}
      title={edit ? '묶음 이름 수정' : '체크리스트 묶음 추가'}
      description={edit?.builtin ? '기본 묶음은 이름만 수정할 수 있어요.' : edit ? undefined : '하위 항목은 묶음을 눌러 추가해요.'}
      validate={(d) => [checkText(d.name, { required: true, max: 30, label: '묶음 이름' }).error].filter((e): e is string => !!e)}
      edit={(d, set) => <>
        <TextInput label="묶음 이름" required max={30} placeholder="예: 이사 날" value={d.name} onChange={(v) => set((x) => ({ ...x, name: v }))} />
        {!edit && <SelectBox label="어느 탭에" value={d.topic} onChange={(v) => set((x) => ({ ...x, topic: v as HomeTopic }))} options={HOME_TOPICS.map((k) => ({ value: k, label: HOME_TOPIC_LABEL[k] }))} />}
      </>}
      onSave={(d) => {
        const name = checkText(d.name, { max: 30 }).value
        if (edit) update((x) => renameCheckGroup(x, edit.id, name))
        else update((x) => addCheckGroup(x, name, uid('hg'), d.topic))
        toast(edit ? '저장했어요' : `‘${name}’ 묶음을 추가했어요`)
      }} />
  )
}
