const pad = (n: number) => String(n).padStart(2, '0')
const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const DAY = 86_400_000
const KST = 9 * 3_600_000

const parts = (date: string) => date.split('-').map(Number) as [number, number, number]

export function dateLabel(date: string) {
  const [y, m, d] = parts(date)
  return `${y}년 ${m}월 ${d}일 ${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}요일`
}

export function birthLabel(date: string) {
  const [y, m, d] = parts(date)
  return `${y}년 ${m}월 ${d}일생`
}

export function timeLabel(time: string) {
  const [h, m] = time.split(':').map(Number)
  const name = h < 12 ? '오전' : h === 12 && m === 0 ? '낮' : '오후'
  return `${name} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`
}

/** 한국 날짜 기준으로 남은 날. 지났으면 음수 */
export function daysLeft(date: string, now = Date.now()) {
  const [y, m, d] = parts(date)
  return Math.round(Date.UTC(y, m - 1, d) / DAY - Math.floor((now + KST) / DAY))
}

/** 달력 한 달. 앞뒤 빈칸은 null, 한 줄은 일요일부터 7칸 */
export function monthGrid(date: string): (number | null)[][] {
  const [y, m] = parts(date)
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: last }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
}

/** 한국 시각을 달력 파일이 쓰는 UTC 표기(20270918T040000Z)로 바꾼다 */
export function utcStamp(date: string, time: string, plusHours = 0) {
  const [y, mo, d] = parts(date)
  const [h, mi] = time.split(':').map(Number)
  const t = new Date(Date.UTC(y, mo - 1, d, h + plusHours, mi) - KST)
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00Z`
}

export interface CalendarEvent { title: string; date: string; time: string; place: string; url: string }

const HOURS = 2
export function googleCalendarUrl(e: CalendarEvent) {
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: e.title, location: e.place, details: e.url,
    dates: `${utcStamp(e.date, e.time)}/${utcStamp(e.date, e.time, HOURS)}`,
  })
  return `https://calendar.google.com/calendar/render?${q}`
}

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`)
export function icsFile(e: CalendarEvent, now = new Date()) {
  const start = utcStamp(e.date, e.time)
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//dyon-wedding//invitation//KO', 'BEGIN:VEVENT',
    `UID:${start}@dyon-wedding`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${start}`, `DTEND:${utcStamp(e.date, e.time, HOURS)}`,
    `SUMMARY:${icsText(e.title)}`, `LOCATION:${icsText(e.place)}`, `DESCRIPTION:${icsText(e.url)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D', `DESCRIPTION:${icsText(e.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
}
