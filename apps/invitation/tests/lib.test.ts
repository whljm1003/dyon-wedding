import { describe, expect, it } from 'vitest'
import { missingFields, normalize, parentsLine, replyTotals, type Reply, type SavedReply } from '../src/lib/content'
import { repliesCsv } from '../src/lib/csv'
import { dateLabel, daysLeft, googleCalendarUrl, icsFile, monthGrid, timeLabel, utcStamp } from '../src/lib/dates'
import { fit } from '../src/lib/image'
import { arrange } from '../src/lib/gallery'
import { mapLinks, parseVideo, recipient, safeUrl } from '../src/lib/links'
import { SAMPLE } from '../src/lib/sample'
import { randomId } from '../src/lib/store'
import { curl, lineAt, STEP, tearLine } from '../src/lib/tear'

describe('내용', () => {
  it('빈 값이나 망가진 값도 화면에 쓸 수 있는 모양으로 맞춘다', () => {
    for (const bad of [null, undefined, 'x', [], { accounts: 'x', guides: [null, 3], groom: null, date: '내일', photoIds: [1, 'a'] }]) {
      const c = normalize(bad)
      expect(c.groom.name).toBe('')
      expect(c.date).toBe('')
      expect(c.accounts).toEqual([])
      expect(c.guides).toEqual([])
    }
    expect(normalize({ photoIds: [1, 'a'] }).photoIds).toEqual(['a'])
  })
  it('올바른 내용은 바꾸지 않는다', () => expect(normalize(SAMPLE)).toEqual(SAMPLE))
  it('꼭 필요한 항목 중 빠진 것을 알려 준다', () => {
    expect(missingFields(SAMPLE)).toEqual([])
    expect(missingFields(normalize({ groom: { name: '이몽룡' } }))).toEqual(['신부 이름', '날짜', '시간', '예식장 이름'])
  })
  it('부모님 줄', () => {
    expect(parentsLine(SAMPLE.bride)).toBe('故 성참판, 김월매의 딸')
    expect(parentsLine({ ...SAMPLE.groom, father: '' })).toBe('김남원의 아들')
    expect(parentsLine({ ...SAMPLE.groom, father: '', mother: '' })).toBe('')
  })
})

describe('날짜 (한국 시간)', () => {
  it('글자', () => {
    expect(dateLabel('2027-09-18')).toBe('2027년 9월 18일 토요일')
    expect([timeLabel('13:00'), timeLabel('12:00'), timeLabel('12:30'), timeLabel('00:10'), timeLabel('11:05')])
      .toEqual(['오후 1시', '낮 12시', '오후 12시 30분', '오전 12시 10분', '오전 11시 5분'])
  })
  it('남은 날은 한국 자정에 바뀐다', () => {
    expect(daysLeft('2027-09-18', Date.parse('2027-09-17T23:59:00+09:00'))).toBe(1)
    expect(daysLeft('2027-09-18', Date.parse('2027-09-18T00:00:00+09:00'))).toBe(0)
    expect(daysLeft('2027-09-18', Date.parse('2027-09-19T00:00:00+09:00'))).toBe(-1)
  })
  it('달력', () => {
    const g = monthGrid('2027-09-18')
    expect(g[0]).toEqual([null, null, null, 1, 2, 3, 4])
    expect(g.at(-1)).toEqual([26, 27, 28, 29, 30, null, null])
    expect(monthGrid('2028-02-01').flat().filter(Boolean)).toHaveLength(29)
  })
  it('캘린더 파일은 UTC로, 특수문자는 풀어서 적는다', () => {
    expect(utcStamp('2027-09-18', '13:00')).toBe('20270918T040000Z')
    expect(utcStamp('2027-01-01', '08:00')).toBe('20261231T230000Z')
    const e = { title: '이몽룡, 성춘향; 결혼식', date: '2027-09-18', time: '13:00', place: '광한루원', url: 'https://a.b/' }
    const ics = icsFile(e, new Date('2027-01-02T03:04:05.678Z'))
    expect(ics).toContain('DTSTAMP:20270102T030405Z')
    expect(ics).toContain('DTEND:20270918T060000Z')
    expect(ics).toContain('SUMMARY:이몽룡\\, 성춘향\\; 결혼식')
    expect(new URL(googleCalendarUrl(e)).searchParams.get('dates')).toBe('20270918T040000Z/20270918T060000Z')
  })
})

describe('주소', () => {
  it('받는 분', () => {
    expect(recipient(null).label).toBe('소중한 분께')
    expect(recipient(' 홍길동 ').label).toBe('홍길동 님께')
    expect(recipient('김철수 부장님').label).toBe('김철수 부장님께')
    expect(recipient('할머니께').label).toBe('할머니께')
    expect(recipient('가'.repeat(100)).name).toHaveLength(16)
  })
  it('https가 아닌 송금 주소는 링크로 만들지 않는다', () => {
    expect(safeUrl(' https://qr.kakaopay.com/abc ')).toBe('https://qr.kakaopay.com/abc')
    expect([safeUrl('javascript:alert(1)'), safeUrl('http://a.b'), safeUrl('')]).toEqual(['', '', ''])
  })
  it('지도 주소는 한글과 특수문자를 안전하게 담는다', () => {
    for (const { url } of mapLinks('A&B 홀/1층')) expect(url).toContain('A%26B%20%ED%99%80%2F1%EC%B8%B5')
  })
  it('열쇠는 보안 규칙이 받는 모양이고 겹치지 않는다', () => {
    const ids = Array.from({ length: 500 }, () => randomId())
    expect(ids.every((x) => /^[a-z0-9]{20}$/.test(x))).toBe(true)
    expect(new Set(ids).size).toBe(500)
  })
})

describe('답장', () => {
  const r = (v: Partial<Reply>): SavedReply => ({ id: 'a', at: 0, side: 'groom', name: '홍길동', attending: true, count: 1, meal: 'yes', message: '', ...v })
  it('인원을 센다', () => {
    expect(replyTotals([r({ count: 3 }), r({ side: 'bride', count: 2, meal: 'unsure' }), r({ meal: 'no' }), r({ attending: false, count: 0, meal: 'no' })]))
      .toEqual({ people: 6, groom: 4, bride: 2, meals: 3, mealsUnsure: 2, declined: 1 })
  })
  it('엑셀 파일: 수식은 막고 쉼표·따옴표·줄바꿈은 감싼다', () => {
    const csv = repliesCsv([r({ name: '=1+1', message: '축하해, "정말"\n고마워' })])
    expect(csv.startsWith('\uFEFF구분,')).toBe(true)
    expect(csv).toContain(`신랑,'=1+1,참석,1,식사함,"축하해, ""정말""\n고마워",`)
  })
})

describe('봉투 뜯기', () => {
  it('찢긴 선은 늘 같고 기준선에서 크게 벗어나지 않는다', () => {
    const line = tearLine(358, 7)
    expect(tearLine(358, 7)).toEqual(line)
    expect(line.length * STEP).toBeGreaterThanOrEqual(358)
    expect(Math.max(...line.map(Math.abs))).toBeLessThan(6)
    expect(lineAt(line, STEP * 1.5)).toBeCloseTo((line[1] + line[2]) / 2)
    expect(Number.isFinite(lineAt(line, 9999))).toBe(true)
  })
  it('말려 올라간 띠는 길이가 늘거나 줄지 않는다', () => {
    const s = curl(300, 1.2)
    let length = 0
    for (let i = 1; i < s.length; i++) length += Math.hypot(s[i].dx - s[i - 1].dx, s[i].dy - s[i - 1].dy)
    expect(length).toBeCloseTo((s.length - 1) * STEP)
    expect(s.at(-1)!.dy).toBeGreaterThan(100)
    expect(curl(0, 1)).toEqual([])
  })
})

it('사진 크기는 비율을 지키며 줄이고, 작은 사진은 키우지 않는다', () => {
  expect(fit(4000, 3000, 2000)).toEqual({ w: 2000, h: 1500 })
  expect(fit(300, 200, 2000)).toEqual({ w: 300, h: 200 })
  expect(fit(10000, 1, 100)).toEqual({ w: 100, h: 1 })
})

describe('사진 배치', () => {
  const tall = { w: 2, h: 3 }
  const wide = { w: 3, h: 2 }
  it('모든 사진이 한 번씩, 순서대로 나온다', () => {
    for (let bits = 0; bits < 256; bits++) {
      const sizes = Array.from({ length: 8 }, (_, i) => ((bits >> i) & 1 ? tall : wide))
      expect(arrange(sizes).flatMap((r) => r.items)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    }
    expect(arrange([])).toEqual([])
  })
  it('같은 모양이 이어지지 않게 섞는다', () => {
    expect(arrange([tall, tall, wide, tall, tall, wide, wide]).map((r) => r.kind)).toEqual(['full', 'right', 'full', 'pair', 'left', 'full'])
    expect(arrange([tall, tall, tall, tall]).map((r) => r.kind)).toEqual(['full', 'pair', 'right'])
  })
})

it('동영상 주소를 알아보고, 모르는 주소는 막는다', () => {
  const here = 'https://a.b'
  expect(parseVideo('https://www.youtube.com/watch?v=abcDEF_12-3&t=5', here)).toEqual({ kind: 'youtube', id: 'abcDEF_12-3', tall: false })
  expect(parseVideo(' https://youtu.be/abcDEF_12-3?si=x ', here)).toMatchObject({ id: 'abcDEF_12-3' })
  expect(parseVideo('https://m.youtube.com/shorts/abcDEF_12-3', here)).toMatchObject({ tall: true })
  expect(parseVideo('https://vimeo.com/123456/abc', here)).toMatchObject({ kind: 'vimeo', id: '123456' })
  expect(parseVideo('https://x.y/a.mp4', here)).toEqual({ kind: 'file', url: 'https://x.y/a.mp4' })
  for (const bad of ['', '영상', 'javascript:alert(1)', 'http://x.y/a.mp4', 'https://x.y/', 'https://youtube.com/watch?v="><script>', 'https://notyoutube.com/watch?v=abcDEF_12-3']) expect(parseVideo(bad, here)).toBeNull()
})
