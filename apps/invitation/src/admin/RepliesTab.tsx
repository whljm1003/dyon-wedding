import { useState } from 'react'
import { replyTotals, SIDE_LABEL, type SavedReply } from '../lib/content'
import { repliesCsv } from '../lib/csv'
import { download } from '../lib/links'
import { getStore } from '../lib/store'
import { Loaded } from '../ui/Loaded'

const MEAL = { yes: '식사함', no: '식사 안 함', unsure: '식사 미정' }

function Replies({ initial }: { initial: SavedReply[] }) {
  const [replies, setReplies] = useState(initial)
  const [error, setError] = useState('')
  const t = replyTotals(replies)
  if (!replies.length) return <p>아직 받은 답장이 없습니다. 청첩장을 보내면 여기에 모입니다.</p>

  const remove = async (r: SavedReply) => {
    if (!window.confirm(`${r.name} 님의 답장을 지울까요? 되돌릴 수 없습니다.`)) return
    setError('')
    try {
      await (await getStore()).deleteReply(r.id)
      setReplies((xs) => xs.filter((x) => x.id !== r.id))
    } catch (e) {
      console.error(e)
      setError('답장을 지우지 못했습니다. 다시 해 주세요.')
    }
  }
  return (
    <>
      <h2>{t.people}명이 옵니다</h2>
      <p>
        신랑 측 {t.groom}명, 신부 측 {t.bride}명입니다. 식사는 {t.meals}명이 하고{t.mealsUnsure > 0 && `, ${t.mealsUnsure}명은 아직 모릅니다`}.
        {t.declined > 0 && ` 못 온다는 답장은 ${t.declined}건입니다.`}
      </p>
      <button type="button" className="button" onClick={() => download(new Blob([repliesCsv(replies)], { type: 'text/csv' }), '참석 답장.csv')}>엑셀 파일로 받기</button>
      {error && <p role="alert" className="error">{error}</p>}
      <ul className="replies">
        {replies.map((r) => (
          <li key={r.id}>
            <p>
              <strong>{r.name}</strong> {SIDE_LABEL[r.side]} 측<br />
              {r.attending ? `${r.count}명 참석, ${MEAL[r.meal]}` : '불참'}
              {r.message && <span className="message">{r.message}</span>}
            </p>
            <button type="button" className="button" onClick={() => void remove(r)} aria-label={`${r.name} 님의 답장 지우기`}>지우기</button>
          </li>
        ))}
      </ul>
    </>
  )
}

export const RepliesTab = () => (
  <Loaded load={async () => (await getStore()).listReplies()} failed="답장을 불러오지 못했습니다.">
    {(replies) => <Replies initial={replies} />}
  </Loaded>
)
