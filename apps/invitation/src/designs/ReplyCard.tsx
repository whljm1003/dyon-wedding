import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { SIDE_LABEL, SIDES, type Content, type Reply } from '../lib/content'
import { daysLeft } from '../lib/dates'
import { getStore, randomId } from '../lib/store'
import { useDesign } from './design'

const KEY = 'invitation.reply.trial'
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

type Options<T extends string> = readonly (readonly [T, string])[]

function Radios<T extends string>({ name, options, value, onPick }: { name: string; options: Options<T>; value: T | undefined; onPick: (v: T) => void }) {
  return options.map(([v, label]) => (
    <label key={v} className="pickable"><input type="radio" name={name} required checked={value === v} onChange={() => onPick(v)} /><span>{label}<Ring /></span></label>
  ))
}

/** 1번 시안: 엽서에 펜으로 치는 동그라미 */
const Ring = () => <svg className="ring" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M58 5C20 1 3 16 4 32c1 18 26 24 50 23 28-1 44-12 42-29C94 10 72 3 42 8" /></svg>

/** 왼쪽에 묻는 말, 오른쪽에 고를 말을 한 줄에 놓는다 */
function Choice<T extends string>({ legend, ...rest }: { legend: string; options: Options<T>; value: T | undefined; onPick: (v: T) => void }) {
  const id = useId()
  return (
    <div className="ask" role="radiogroup" aria-labelledby={id}>
      <span id={id}>{legend}</span>
      <div className="picks"><Radios name={id} {...rest} /></div>
    </div>
  )
}

export function ReplyCard({ content, guestName, picture }: { content: Content; guestName: string; picture: ReactNode }) {
  const [sent, setSent] = useState(recall)
  const [editing, setEditing] = useState(!sent.reply)
  const [draft, setDraft] = useState<Partial<Reply>>(sent.reply ?? { name: guestName, count: 1, meal: 'yes' })
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')
  const going = useId()
  const design = useDesign()
  const words = design === 1 ? { title: '독자 엽서', sent: '엽서를 부쳤습니다', send: '엽서 부치기' }
    : { title: design === 3 ? '오실 수 있나요?' : '와 주실 수 있나요?', sent: '답장을 보냈습니다', send: '답장 보내기' }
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
        {picture}
        <h2>{words.sent}</h2>
        <p>{r.name} 님, {r.attending ? `${r.count}명 참석으로 전해 드렸습니다.` : '보내 주신 마음 감사히 받겠습니다.'}</p>
        <button type="button" className="link" onClick={() => { setDraft(r); setEditing(true) }}>답장 고치기</button>
      </section>
    )
  }

  return (
    <section className="reply">
      {picture}
      <h2 id={going}>{words.title}</h2>
      {design === 1 && <><span className="stamp-box" aria-hidden="true" /><p>오실 수 있는지 동그라미로 알려 주세요.</p></>}
      <form onSubmit={submit}>
        <div className="going" role="radiogroup" aria-labelledby={going}>
          <Radios name={going} options={[['yes', '갈게요'], ['no', '못 가요']]}
            value={draft.attending === undefined ? undefined : draft.attending ? 'yes' : 'no'} onPick={(v) => change({ attending: v === 'yes' })} />
          {/* 인원 칸이 있다는 것을 바로 알 수 있게, 못 온다고 고르기 전까지는 늘 보여 준다 */}
          {draft.attending !== false && (
            <div className="stepper" role="group" aria-label="오시는 인원 (본인 포함)">
              <button type="button" aria-label="한 명 줄이기" disabled={count <= 1} onClick={() => change({ attending: true, count: count - 1 })}>−</button>
              <output aria-live="polite">{count}명</output>
              <button type="button" aria-label="한 명 늘리기" disabled={count >= 10} onClick={() => change({ attending: true, count: count + 1 })}>+</button>
            </div>
          )}
        </div>
        {draft.attending !== false && <p className="fine">오시는 인원은 본인을 포함해 골라 주세요.</p>}
        <Choice legend="손님" value={draft.side} onPick={(side) => change({ side })}
          options={SIDES.map((s) => [s, `${SIDE_LABEL[s]} ${content[s].name}`] as const)} />
        {draft.attending !== false && (
          <Choice legend="식사" options={[['yes', '먹을게요'], ['no', '안 먹어요'], ['unsure', '아직 몰라요']]}
            value={draft.meal} onPick={(meal) => change({ meal })} />
        )}
        <label className="ask">성함
          <input required maxLength={30} autoComplete="name" value={draft.name ?? ''} onChange={(e) => change({ name: e.target.value })} />
        </label>
        <label className="ask ask-long">남기실 말 (선택)
          <textarea rows={3} maxLength={300} value={draft.message ?? ''} onChange={(e) => change({ message: e.target.value })} />
        </label>
        {state === 'failed' && <p role="alert" className="error">답장을 보내지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.</p>}
        <p className="fine">적어 주신 내용은 신랑과 신부만 보고, 결혼식 준비에만 씁니다.</p>
        <button className="send" disabled={state === 'sending'}>{state === 'sending' ? '보내는 중' : words.send}</button>
      </form>
    </section>
  )
}
