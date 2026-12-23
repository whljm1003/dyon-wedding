import { useState } from 'react'
import { inviteUrl, recipient } from '../lib/links'
import { CopyButton } from '../ui/CopyButton'

/** 받는 분 이름이 봉투에 적히는 주소를 만든다. 이름은 어디에도 저장하지 않는다. */
export function LinksTab() {
  const [names, setNames] = useState('')
  const list = [...new Set(names.split('\n').map((n) => n.trim()).filter(Boolean))]
  return (
    <>
      <h2>모두에게 보낼 주소</h2>
      <div className="link"><code>{inviteUrl()}</code><CopyButton text={inviteUrl()} label="복사" /></div>
      <h2>받는 분 이름을 적은 주소</h2>
      <label className="field">한 줄에 한 분씩 적어 주세요
        <textarea rows={5} value={names} onChange={(e) => setNames(e.target.value)} placeholder={'홍길동\n김철수 부장님'} />
      </label>
      <ul className="links">
        {list.map((n) => (
          <li key={n} className="link"><span>봉투에 적히는 말: <strong>{recipient(n).label}</strong></span><CopyButton text={inviteUrl(n)} label="주소 복사" /></li>
        ))}
      </ul>
    </>
  )
}
