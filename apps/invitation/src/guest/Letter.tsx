import { forwardRef, type CSSProperties } from 'react'
import { parentsLine, SIDE_LABEL, SIDES, type Content } from '../lib/content'
import { birthLabel, dateLabel, timeLabel } from '../lib/dates'

/** 세 번 접은 편지. 칸 세 개의 높이가 같아야 접었을 때 겹친다(guest.css의 grid-auto-rows: 1fr). */
export const Letter = forwardRef<HTMLElement, { content: Content; to: string }>(function Letter({ content: c, to }, ref) {
  return (
    <article ref={ref} className="letter" tabIndex={-1} aria-label="초대 편지">
      <div className="fold">
        <div className="fold-face">
          <p className="hand">{to}</p>
          <h1>
            {/* 옛 청첩장처럼 이름을 세로로 쓴다. 오른쪽부터 읽으므로 신랑이 오른쪽에 온다 */}
            <span className="names" style={{ '--len': Math.max(3, c.groom.name.length, c.bride.name.length) } as CSSProperties}>
              <span>{c.groom.name}</span> <span>{c.bride.name}</span>
            </span>{' '}
            결혼합니다
          </h1>
          <p className="letter-when">
            {dateLabel(c.date)} <span className="nowrap">{timeLabel(c.time)}</span><br />
            {[c.venue.name, c.venue.hall].filter(Boolean).join(' ')}
          </p>
        </div>
        <div className="fold-back" aria-hidden="true" />
      </div>
      <div className="fold">
        <div className="fold-face fold-body"><p>{c.greeting}</p></div>
      </div>
      <div className="fold">
        <div className="fold-face fold-sign">
          {SIDES.map((s) => (
            <p key={s}>{parentsLine(c[s]) || SIDE_LABEL[s]} <strong>{c[s].name}</strong>{c[s].birth && <span className="birth">{birthLabel(c[s].birth)}</span>}</p>
          ))}
          <p className="hand">{c.groom.name}, {c.bride.name} 올림</p>
        </div>
        <div className="fold-back" aria-hidden="true" />
      </div>
    </article>
  )
})
