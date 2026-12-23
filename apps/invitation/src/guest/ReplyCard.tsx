import { useId, useState, type FormEvent } from 'react'
import { SIDE_LABEL, SIDES, type Content, type Reply } from '../lib/content'
import { daysLeft } from '../lib/dates'
import { getStore, isTrial, randomId } from '../lib/store'

// 시안에서 눌러 본 답장을 진짜 청첩장이 '이미 보낸 답장'으로 알지 않게 따로 기억한다
const KEY = isTrial ? 'invitation.reply.trial' : 'invitation.reply'
interface Sent { id: string; reply: Reply | null }

/** 보낸 답장을 이 휴대폰에 기억해 두면 나중에 고칠 수 있다 */
function recall(): Sent {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof v?.id === 'string' && v.reply) return v
  } catch { /* 저장소를 못 쓰는 브라우저 */ }
  return { id: randomId(), reply: null }
}
function remember(v: Sent) {
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* 저장하지 못해도 답장은 이미 보냈다 */ }
}

function Choice<T extends string>({ legend, options, value, onPick }: {
  legend: string
  options: readonly (readonly [T, string])[]
  value: T | undefined
  onPick: (v: T) => void
}) {
  const name = useId()
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="choices">
        {options.map(([v, label]) => (
          <label key={v}><input type="radio" name={name} required checked={value === v} onChange={() => onPick(v)} /><span>{label}</span></label>
        ))}
      </div>
    </fieldset>
  )
}

export function ReplyCard({ content, guestName }: { content: Content; guestName: string }) {
  const [sent, setSent] = useState(recall)
  const [editing, setEditing] = useState(!sent.reply)
  const [draft, setDraft] = useState<Partial<Reply>>(sent.reply ?? { name: guestName, count: 1, meal: 'yes' })
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')
  if (!content.rsvpOpen || daysLeft(content.date) < 0) return null

  const change = (v: Partial<Reply>) => setDraft((d) => ({ ...d, ...v }))
  const count = Math.max(1, draft.count ?? 1)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const name = draft.name?.trim()
    if (state === 'sending' || !draft.side || draft.attending === undefined || !name) return
    const reply: Reply = {
      side: draft.side, name, attending: draft.attending,
      count: draft.attending ? count : 0,
      meal: draft.attending ? draft.meal ?? 'unsure' : 'no',
      message: draft.message?.trim() ?? '',
    }
    setState('sending')
    try {
      await (await getStore()).saveReply(sent.id, reply)
      const next = { id: sent.id, reply }
      remember(next)
      setSent(next)
      setEditing(false)
      setState('idle')
    } catch (err) {
      console.error(err)
      setState('failed')
    }
  }

  if (!editing && sent.reply) {
    const r = sent.reply
    return (
      <section className="reply" aria-live="polite">
        <span className="reply-stamp reply-stamped" aria-hidden="true">잘<br />받았어요</span>
        <h2>답장을<br />보냈습니다</h2>
        <p>{r.name} 님, {r.attending ? `${r.count}명 참석으로 전해 드렸습니다.` : '보내 주신 마음 감사히 받겠습니다.'}</p>
        <button type="button" className="button" onClick={() => { setDraft(r); setEditing(true) }}>답장 고치기</button>
      </section>
    )
  }

  return (
    <section className="reply">
      <span className="reply-stamp" aria-hidden="true">우표<br />자리</span>
      <h2>참석 여부를<br />알려 주세요</h2>
      <form onSubmit={submit}>
        <Choice legend="어느 쪽 손님이신가요?" value={draft.side} onPick={(side) => change({ side })}
          options={SIDES.map((s) => [s, `${SIDE_LABEL[s]} ${content[s].name}`] as const)} />
        <Choice legend="오실 수 있나요?" options={[['yes', '갈게요'], ['no', '못 가요']]}
          value={draft.attending === undefined ? undefined : draft.attending ? 'yes' : 'no'} onPick={(v) => change({ attending: v === 'yes' })} />
        {/* 인원 칸이 있다는 것을 바로 알 수 있게, 못 온다고 고르기 전까지는 늘 보여 준다 */}
        {draft.attending !== false && (
          <>
            <div className="field" role="group" aria-label="오시는 인원">
              몇 분이 오시나요? (본인 포함)
              <div className="stepper">
                <button type="button" aria-label="한 명 줄이기" disabled={count <= 1} onClick={() => change({ attending: true, count: count - 1 })}>−</button>
                <output aria-live="polite">{count}명</output>
                <button type="button" aria-label="한 명 늘리기" disabled={count >= 10} onClick={() => change({ attending: true, count: count + 1 })}>+</button>
              </div>
            </div>
            <Choice legend="식사하시나요?" options={[['yes', '먹을게요'], ['no', '안 먹어요'], ['unsure', '아직 몰라요']]}
              value={draft.meal} onPick={(meal) => change({ meal })} />
          </>
        )}
        <label className="field">성함
          <input required maxLength={30} autoComplete="name" value={draft.name ?? ''} onChange={(e) => change({ name: e.target.value })} />
        </label>
        <label className="field">남기실 말 (선택)
          <textarea rows={3} maxLength={300} value={draft.message ?? ''} onChange={(e) => change({ message: e.target.value })} />
        </label>
        {state === 'failed' && <p role="alert" className="error">답장을 보내지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.</p>}
        <button className="button button-solid" disabled={state === 'sending'}>{state === 'sending' ? '보내는 중' : '답장 보내기'}</button>
        <p className="fine">적어 주신 내용은 신랑과 신부만 보고, 결혼식 준비에만 씁니다.</p>
      </form>
    </section>
  )
}
