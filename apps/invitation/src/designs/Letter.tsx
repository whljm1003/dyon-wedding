import { forwardRef, type CSSProperties } from 'react'
import type { Content } from '../lib/content'
import { dateLabel, timeLabel } from '../lib/dates'
import { INVITATION, type Photo } from '../lib/store'
import { useBlobUrl, useFull } from '../ui/PhotoGrid'
import { useDesign } from './design'

/** 첫 화면 한 장. 글자는 위아래에만 두어 접힌 자국에 걸리지 않게 한다 */
function Sheet({ content: c, url }: { content: Content; url: string }) {
  const design = useDesign()
  const picture = <div className="sheet-photo">{url && <img src={url} alt="" draggable={false} />}</div>
  const names = (
    <h1 className="names" style={{ '--len': Math.max(3, c.groom.name.length, c.bride.name.length) } as CSSProperties}>
      <span>{c.groom.name}</span> <span>{c.bride.name}</span>
    </h1>
  )
  const when = `${dateLabel(c.date)} ${timeLabel(c.time)}`
  const where = [c.venue.name, c.venue.hall].filter(Boolean).join(' ')
  if (design === 1) {
    return (
      <>
        <p className="title">서로에게<br />가장 오래<br />읽고 싶은 이야기</p>
        {names}
        {picture}
        <p className="letter-when">{when}<br />{where}</p>
      </>
    )
  }
  if (design === 3) {
    const [, month, day] = c.date.split('-').map(Number)
    return (
      <>
        <div className="numerals" aria-hidden="true"><span>{month}</span><span>{day}</span></div>
        {picture}
        {names}
        <p className="letter-when">{when}<br />{where}</p>
      </>
    )
  }
  return <>{picture}{names}<p className="letter-when">{when}<br />{where}에서 결혼합니다</p></>
}

/**
 * 봉투에서 나오는 것: 세 번 접은 첫 화면. 펼치면 화면을 가득 채운다.
 * 접힌 칸마다 같은 첫 화면을 겹쳐 놓고 자기 몫만 보여 준다. 다 펼치면 뒤에 깔린 한 장이 칸 사이의 틈을 메운다.
 */
export const Letter = forwardRef<HTMLElement, { content: Content; photo: Photo | undefined; mono: boolean }>(function Letter({ content, photo, mono }, ref) {
  const { blob } = useFull(INVITATION, photo, true)
  const url = useBlobUrl(blob ?? photo?.thumb)
  const sheet = <Sheet content={content} url={url} />
  const fold = (back: boolean) => (
    <div className="fold" aria-hidden="true">
      <div className="fold-face"><div className="sheet">{sheet}</div></div>
      {back && <div className="fold-back" />}
    </div>
  )
  return (
    <article ref={ref} className={mono ? 'letter letter-mono' : 'letter'} data-photo={Boolean(photo)} tabIndex={-1} aria-label="초대장">
      <div className="letter-whole sheet">{sheet}</div>
      {fold(true)}{fold(false)}{fold(true)}
    </article>
  )
})
