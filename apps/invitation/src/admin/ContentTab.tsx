import { useEffect, useState, type HTMLInputTypeAttribute } from 'react'
import { missingFields, SIDE_LABEL, SIDES, type Account, type Content, type Guide, type Person, type Side } from '../lib/content'
import { parseVideo, safeUrl } from '../lib/links'
import { PhotosEditor } from './PhotosEditor'
import { saveContent } from './saveContent'

function Text({ label, value, onChange, type = 'text', hint }: {
  label: string; value: string; onChange: (v: string) => void; type?: HTMLInputTypeAttribute; hint?: string
}) {
  return (
    <label className="field">{label}
      <input type={type} value={value} maxLength={300} onChange={(e) => onChange(e.target.value)} />
      {hint && <span className="fine">{hint}</span>}
    </label>
  )
}
function Area({ label, value, onChange, rows }: { label: string; value: string; onChange: (v: string) => void; rows: number }) {
  return <label className="field wide">{label}<textarea rows={rows} maxLength={2000} value={value} onChange={(e) => onChange(e.target.value)} /></label>
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>
}

function PersonFields({ side, value: p, onChange }: { side: Side; value: Person; onChange: (p: Person) => void }) {
  const set = (v: Partial<Person>) => onChange({ ...p, ...v })
  return (
    <fieldset>
      <legend>{SIDE_LABEL[side]}</legend>
      <div className="grid">
        <Text label="이름" value={p.name} onChange={(name) => set({ name })} />
        <Text label="부모님과의 관계" value={p.relation} onChange={(relation) => set({ relation })} hint="아들, 장남, 딸, 차녀처럼 적습니다" />
        <Text label="생년월일" type="date" value={p.birth} onChange={(birth) => set({ birth })} hint="비워 두면 하객에게 보이지 않습니다" />
        <Text label="전화번호" type="tel" value={p.phone} onChange={(phone) => set({ phone })} hint="적은 번호만 '연락하기'에 나옵니다" />
        <Text label="아버지 이름" value={p.father} onChange={(father) => set({ father })} />
        <Text label="아버지 전화번호" type="tel" value={p.fatherPhone} onChange={(fatherPhone) => set({ fatherPhone })} />
        <Check label="아버지 이름 앞에 故 붙이기" checked={p.fatherLate} onChange={(fatherLate) => set({ fatherLate })} />
        <Text label="어머니 이름" value={p.mother} onChange={(mother) => set({ mother })} />
        <Text label="어머니 전화번호" type="tel" value={p.motherPhone} onChange={(motherPhone) => set({ motherPhone })} />
        <Check label="어머니 이름 앞에 故 붙이기" checked={p.motherLate} onChange={(motherLate) => set({ motherLate })} />
      </div>
    </fieldset>
  )
}

export function ContentTab({ saved, onSaved }: { saved: Content; onSaved: (c: Content) => void }) {
  const [draft, setDraft] = useState(saved)
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle')
  // 사진 순서와 사진첩 열쇠는 다른 곳에서 바로 저장되므로 늘 저장된 값을 따른다
  const current: Content = { ...draft, photoIds: saved.photoIds, albumKey: saved.albumKey }
  const dirty = JSON.stringify(current) !== JSON.stringify(saved)
  const missing = missingFields(current)

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const set = (v: Partial<Content>) => setDraft((d) => ({ ...d, ...v }))
  const venue = (v: Partial<Content['venue']>) => set({ venue: { ...draft.venue, ...v } })
  const guide = (i: number, v: Partial<Guide>) => set({ guides: draft.guides.map((g, k) => (k === i ? { ...g, ...v } : g)) })
  const way = (i: number, v: Partial<Guide>) => set({ ways: draft.ways.map((g, k) => (k === i ? { ...g, ...v } : g)) })
  const parking = (v: Partial<Content['parking']>) => set({ parking: { ...draft.parking, ...v } })
  const account = (i: number, v: Partial<Account>) => set({ accounts: draft.accounts.map((a, k) => (k === i ? { ...a, ...v } : a)) })

  const save = async () => {
    setState('saving')
    try {
      const done = await saveContent(current, saved)
      if (done) { onSaved(done); setDraft(done) }
      setState('idle')
    } catch (e) {
      console.error(e)
      setState('failed')
    }
  }

  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); void save() }}>
      {SIDES.map((s) => <PersonFields key={s} side={s} value={draft[s]} onChange={(p) => set(s === 'groom' ? { groom: p } : { bride: p })} />)}

      <fieldset>
        <legend>날짜와 장소</legend>
        <div className="grid">
          <Text label="날짜" type="date" value={draft.date} onChange={(date) => set({ date })} />
          <Text label="시간" type="time" value={draft.time} onChange={(time) => set({ time })} />
          <Text label="예식장 이름" value={draft.venue.name} onChange={(name) => venue({ name })} hint="지도 앱에서 찾을 때 쓰는 이름입니다" />
          <Text label="홀 이름" value={draft.venue.hall} onChange={(hall) => venue({ hall })} />
          <Text label="주소" value={draft.venue.address} onChange={(address) => venue({ address })} />
          <Text label="예식장 전화번호" type="tel" value={draft.venue.tel} onChange={(tel) => venue({ tel })} />
        </div>
      </fieldset>

      <fieldset>
        <legend>편지</legend>
        <Area label="초대하는 말" rows={9} value={draft.greeting} onChange={(greeting) => set({ greeting })} />
        <Check label="봉투를 뜯을 때 종이 소리 내기" checked={draft.tearSound} onChange={(tearSound) => set({ tearSound })} />
      </fieldset>

      <PhotosEditor content={saved} onSaved={onSaved} />
      <Check label="청첩장 사진을 흑백으로 보여 주기 (누르면 원래 색이 보입니다)" checked={draft.mono} onChange={(mono) => set({ mono })} />

      <fieldset>
        <legend>동영상</legend>
        <p className="fine">유튜브에 '일부 공개'로 올린 뒤 주소를 붙여 넣으세요. 비워 두면 하객에게 보이지 않습니다.</p>
        <div className="grid">
          <Text label="동영상 주소" type="url" value={draft.video.url} onChange={(url) => set({ video: { ...draft.video, url } })}
            hint={draft.video.url && !parseVideo(draft.video.url) ? '알 수 없는 주소입니다. 유튜브, 비메오, mp4 주소만 쓸 수 있습니다' : '유튜브, 비메오, mp4 주소를 쓸 수 있습니다'} />
          <Text label="동영상 제목" value={draft.video.title} onChange={(title) => set({ video: { ...draft.video, title } })} />
        </div>
      </fieldset>

      <fieldset>
        <legend>교통</legend>
        <Area label="이렇게 오시면 편합니다" rows={2} value={draft.travelTip} onChange={(travelTip) => set({ travelTip })} />
        {draft.ways.map((g, i) => (
          <div key={i} className="grid item">
            <Text label="교통편" value={g.title} onChange={(title) => way(i, { title })} hint="지하철, 버스, 셔틀버스처럼 짧게 적습니다" />
            <Area label="오는 방법" rows={2} value={g.body} onChange={(body) => way(i, { body })} />
            <button type="button" className="button" onClick={() => set({ ways: draft.ways.filter((_, k) => k !== i) })}>이 교통편 지우기</button>
          </div>
        ))}
        <button type="button" className="button" onClick={() => set({ ways: [...draft.ways, { title: '', body: '' }] })}>교통편 더하기</button>
      </fieldset>

      <fieldset>
        <legend>주차</legend>
        <div className="grid">
          <Text label="주차장 이름" value={draft.parking.name} onChange={(name) => parking({ name })} />
          <Text label="주차장 주소" value={draft.parking.address} onChange={(address) => parking({ address })} hint="내비게이션에 넣을 주소입니다" />
          <Area label="요금과 시간" rows={2} value={draft.parking.fee} onChange={(fee) => parking({ fee })} />
          <Area label="가득 찼을 때 갈 곳과 그 밖의 안내" rows={2} value={draft.parking.note} onChange={(note) => parking({ note })} />
        </div>
      </fieldset>

      <fieldset>
        <legend>그 밖의 안내</legend>
        {draft.guides.map((g, i) => (
          <div key={i} className="grid item">
            <Text label="제목" value={g.title} onChange={(title) => guide(i, { title })} hint="옷차림, 화환, 비 올 때처럼 짧게 적습니다" />
            <Area label="내용" rows={2} value={g.body} onChange={(body) => guide(i, { body })} />
            <button type="button" className="button" onClick={() => set({ guides: draft.guides.filter((_, k) => k !== i) })}>이 안내 지우기</button>
          </div>
        ))}
        <button type="button" className="button" onClick={() => set({ guides: [...draft.guides, { title: '', body: '' }] })}>안내 더하기</button>
      </fieldset>

      <fieldset>
        <legend>계좌</legend>
        <p className="fine">청첩장 주소를 아는 사람은 누구나 볼 수 있습니다. 하객 화면에서는 접어 두고, 눌러야 펼쳐집니다.</p>
        {draft.accounts.map((a, i) => (
          <div key={i} className="grid item">
            <label className="field">어느 쪽
              <select value={a.side} onChange={(e) => account(i, { side: e.target.value as Side })}>
                {SIDES.map((s) => <option key={s} value={s}>{SIDE_LABEL[s]} 측</option>)}
              </select>
            </label>
            <Text label="누구" value={a.who} onChange={(who) => account(i, { who })} hint="신랑, 신부 어머니처럼 적습니다" />
            <Text label="은행" value={a.bank} onChange={(bank) => account(i, { bank })} />
            <Text label="계좌번호" value={a.number} onChange={(number) => account(i, { number })} />
            <Text label="예금주" value={a.holder} onChange={(holder) => account(i, { holder })} />
            <Text label="카카오페이 송금 링크 (선택)" type="url" value={a.payUrl} onChange={(payUrl) => account(i, { payUrl })}
              hint={a.payUrl && !safeUrl(a.payUrl) ? 'https://로 시작하는 주소만 하객에게 보입니다' : undefined} />
            <button type="button" className="button" onClick={() => set({ accounts: draft.accounts.filter((_, k) => k !== i) })}>이 계좌 지우기</button>
          </div>
        ))}
        <button type="button" className="button" onClick={() => set({ accounts: [...draft.accounts, { side: 'groom', who: '', bank: '', number: '', holder: '', payUrl: '' }] })}>계좌 더하기</button>
      </fieldset>

      <fieldset>
        <legend>참석 여부</legend>
        <Check label="하객에게 참석 여부 받기" checked={draft.rsvpOpen} onChange={(rsvpOpen) => set({ rsvpOpen })} />
      </fieldset>

      <div className="save-bar">
        <p role="status">
          {state === 'failed' ? '저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'
            : missing.length ? `하객에게 보이려면 더 적어 주세요: ${missing.join(', ')}`
              : dirty ? '아직 저장하지 않은 내용이 있습니다.' : '모두 저장했습니다.'}
        </p>
        <button className="button button-solid" disabled={!dirty || state === 'saving'}>{state === 'saving' ? '저장하는 중' : '저장'}</button>
      </div>
    </form>
  )
}
