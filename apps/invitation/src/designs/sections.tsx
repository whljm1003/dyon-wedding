import { useEffect, useState, type ReactNode } from 'react'
import { parentsLine, SIDE_LABEL, SIDES, type Account, type Content, type Guide } from '../lib/content'
import { birthLabel, dateLabel, daysLeft, googleCalendarUrl, icsFile, monthGrid, timeLabel } from '../lib/dates'
import { albumUrl, download, inviteUrl, mapEmbed, mapLinks, phoneDigits, safeUrl } from '../lib/links'
import { getStore, INVITATION, type Photo } from '../lib/store'
import { CopyButton } from '../ui/CopyButton'
import { useDesign } from './design'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** 청첩장 사진을 정해 둔 순서대로 받아 온다. 받지 못해도 나머지 안내는 볼 수 있어야 하므로 빈 목록으로 둔다 */
export function usePhotos(ids: string[]) {
  const [photos, setPhotos] = useState<Photo[]>([])
  useEffect(() => {
    if (!ids.length) return
    let live = true
    getStore().then((s) => s.listPhotos(INVITATION, 60)).then(({ photos: all }) => {
      const byId = new Map(all.map((p) => [p.id, p]))
      if (live) setPhotos(ids.flatMap((id) => byId.get(id) ?? []))
    }).catch(console.error)
    return () => { live = false }
  }, [ids])
  return photos
}

export function Greeting({ content: c, to, picture }: { content: Content; to: string; picture: ReactNode }) {
  return (
    <section className="greeting">
      {picture}
      <h2>{to}</h2>
      {c.greeting.split(/\n\s*\n/).map((p, i) => <p key={i} className="words">{p}</p>)}
      <ul className="hosts">
        {SIDES.map((s) => (
          <li key={s}>
            {parentsLine(c[s]) || SIDE_LABEL[s]} <strong>{c[s].name}</strong>
            {c[s].birth && <span className="birth">{birthLabel(c[s].birth)}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function When({ content: c }: { content: Content }) {
  const left = daysLeft(c.date)
  const [year, month, day] = c.date.split('-').map(Number)
  const design = useDesign()
  const weekday = dateLabel(c.date).split(' ').at(-1)
  const event = {
    title: `${c.groom.name}, ${c.bride.name} 결혼식`, date: c.date, time: c.time,
    place: [c.venue.name, c.venue.hall, c.venue.address].filter(Boolean).join(' '), url: inviteUrl(),
  }
  return (
    <section>
      <h2 className="date" aria-label={`${dateLabel(c.date)} ${timeLabel(c.time)}`}>
        {design === 2
          ? <><span className="date-big">{month}.{day}</span><span>{year}년<br />{weekday}<br />{timeLabel(c.time)}</span></>
          : <span>{month}월 {day}일<br />{timeLabel(c.time)}</span>}
      </h2>
      {design !== 2 && <p className="date-year">{year}년 {weekday}</p>}
      <table className="month">
        <caption className="sr-only">{year}년 {month}월 달력</caption>
        <thead><tr>{WEEKDAYS.map((w) => <th key={w} scope="col">{w}</th>)}</tr></thead>
        <tbody>
          {monthGrid(c.date).map((week, i) => (
            <tr key={i}>
              {week.map((d, j) => (
                <td key={j} aria-current={d === day ? 'date' : undefined}><span>{d}</span></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {left >= 0 && (
        <>
          <p>{left === 0 ? '바로 오늘입니다.' : `${left}일 남았습니다.`}</p>
          <div className="bar">
            <a href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">구글 캘린더에 넣기</a>
            <button type="button" onClick={() => download(new Blob([icsFile(event)], { type: 'text/calendar' }), 'wedding.ics')}>다른 캘린더에 넣기</button>
          </div>
        </>
      )}
    </section>
  )
}

function MapButtons({ query, address }: { query: string; address: string }) {
  return (
    <div className="bar">
      {mapLinks(query).map((m) => <a key={m.name} href={m.url} target="_blank" rel="noreferrer">{m.name}</a>)}
      {address && <CopyButton text={address} label="주소 복사" className="" />}
    </div>
  )
}

export function Place({ content: { venue, travelTip, ways, parking, guides } }: { content: Content }) {
  const lists = [ways, guides].map((l) => l.filter((g) => g.title.trim() || g.body.trim()))
  const rows = (items: Guide[]) => (
    <dl className="guides">{items.map((g, i) => <div key={i}><dt>{g.title}</dt><dd>{g.body}</dd></div>)}</dl>
  )
  // 예식장과 같은 곳이면 주소와 지도 단추를 되풀이하지 않는다
  const elsewhere = Boolean(parking.address || parking.name) && parking.address.trim() !== venue.address.trim()
  const hasParking = [parking.name, parking.address, parking.fee, parking.note].some((v) => v.trim())
  return (
    <section>
      <iframe className="map" title={`${venue.name} 지도`} src={mapEmbed(venue.address || venue.name)} loading="lazy" referrerPolicy="no-referrer" />
      <h2>{[venue.name, venue.hall].filter(Boolean).join(' ')}</h2>
      <p>
        {venue.address}
        {venue.tel && <>{venue.address && <br />}<a href={`tel:${phoneDigits(venue.tel)}`}>{venue.tel}</a></>}
      </p>
      <MapButtons query={venue.name} address={venue.address} />
      {travelTip.trim() && <div className="tip"><h3>이렇게 오시면 편합니다</h3><p>{travelTip}</p></div>}
      {lists[0].length > 0 && rows(lists[0])}
      {hasParking && (
        <div className="parking">
          <h3>차로 오시는 분께</h3>
          {elsewhere && <p><strong>{parking.name}</strong>{parking.name && parking.address && <br />}{parking.address}</p>}
          {parking.fee.trim() && <p>{parking.fee}</p>}
          {parking.note.trim() && <p>{parking.note}</p>}
          {elsewhere && <MapButtons query={parking.address || parking.name} address={parking.address} />}
        </div>
      )}
      {lists[1].length > 0 && <><h3>알아 두시면 좋아요</h3>{rows(lists[1])}</>}
    </section>
  )
}

export function Gifts({ accounts }: { accounts: Account[] }) {
  const usable = accounts.filter((a) => a.number.trim())
  if (!usable.length) return null
  return (
    <section>
      <h2>마음 전하실 곳</h2>
      <p>멀리서 축하해 주시는 분들을 위해 계좌번호를 적어 둡니다.</p>
      <div className="accounts">
        {SIDES.map((side) => {
          const mine = usable.filter((a) => a.side === side)
          return mine.length > 0 && (
            <details key={side}>
              <summary>{SIDE_LABEL[side]} 측 계좌번호</summary>
              <ul>
                {mine.map((a, i) => (
                  <li key={i}>
                    <p>{a.who} {a.holder}<br /><span className="number">{a.bank} {a.number}</span></p>
                    <CopyButton text={`${a.bank} ${a.number}`.trim()} label="복사" className="link" />
                    {safeUrl(a.payUrl) && <a className="link" href={safeUrl(a.payUrl)} target="_blank" rel="noreferrer">카카오페이</a>}
                  </li>
                ))}
              </ul>
            </details>
          )
        })}
      </div>
    </section>
  )
}

export function Contacts({ content }: { content: Content }) {
  const people = SIDES.flatMap((s) => {
    const p = content[s]
    return [
      { who: SIDE_LABEL[s], name: p.name, phone: p.phone },
      { who: `${SIDE_LABEL[s]} 아버지`, name: p.father, phone: p.fatherPhone },
      { who: `${SIDE_LABEL[s]} 어머니`, name: p.mother, phone: p.motherPhone },
    ]
  }).filter((p) => p.phone.trim())
  if (!people.length) return null
  return (
    <section>
      <h2>연락하기</h2>
      <ul className="contacts">
        {people.map((p) => (
          <li key={p.who}>
            <span>{p.who} <strong>{p.name}</strong></span>
            <a className="link" href={`tel:${phoneDigits(p.phone)}`} aria-label={`${p.who} ${p.name}에게 전화`}>전화</a>
            <a className="link" href={`sms:${phoneDigits(p.phone)}`} aria-label={`${p.who} ${p.name}에게 문자`}>문자</a>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function AlbumLink({ albumKey }: { albumKey: string }) {
  return (
    <section>
      <h2>결혼식 사진 모으기</h2>
      <p>그날 찍은 사진을 나눠 주세요. 다른 분들이 올린 사진도 함께 볼 수 있습니다.</p>
      <a className="button button-solid" href={albumUrl(albumKey)}>사진 올리고 보기</a>
    </section>
  )
}

export function Closing({ content: c, onReseal }: { content: Content; onReseal: () => void }) {
  const share = { title: `${c.groom.name}, ${c.bride.name} 결혼합니다`, url: inviteUrl() }
  return (
    <footer className="closing">
      <div className="bar">
        {'share' in navigator && (
          <button type="button" onClick={() => { navigator.share(share).catch(() => {}) }}>청첩장 보내기</button>
        )}
        <CopyButton text={share.url} label="청첩장 주소 복사" className="" />
      </div>
      <button type="button" className="text-button" onClick={onReseal}>다시 봉투에 넣기</button>
    </footer>
  )
}
