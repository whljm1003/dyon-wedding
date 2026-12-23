import { SIDE_LABEL, type SavedReply } from './content'

/** 하객이 쓴 글이 엑셀에서 수식으로 실행되지 않게 앞에 '를 붙인다 */
const cell = (v: string | number) => {
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const MEAL = { yes: '식사함', no: '식사 안 함', unsure: '미정' }

export function repliesCsv(replies: SavedReply[]) {
  const rows = replies.map((r) => [
    SIDE_LABEL[r.side], r.name, r.attending ? '참석' : '불참', r.count, r.attending ? MEAL[r.meal] : '', r.message,
    r.at ? new Date(r.at).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }) : '',
  ])
  // 맨 앞의 BOM은 엑셀이 한글을 제대로 읽게 한다
  return '\uFEFF' + [['구분', '이름', '참석', '인원', '식사', '남긴 말', '받은 시각'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
}
