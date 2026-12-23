/** 청첩장에 들어가는 내용. Firestore `invitation/main` 문서 하나에 저장한다. */
export type Side = 'groom' | 'bride'
export const SIDES: Side[] = ['groom', 'bride']
export const SIDE_LABEL: Record<Side, string> = { groom: '신랑', bride: '신부' }

export interface Person {
  name: string
  /** 부모님 이름 뒤에 붙는 관계: 아들, 장남, 딸, 차녀 … */
  relation: string
  /** YYYY-MM-DD. 비어 있으면 하객에게 보이지 않는다 */
  birth: string
  phone: string
  father: string
  fatherLate: boolean
  fatherPhone: string
  mother: string
  motherLate: boolean
  motherPhone: string
}

export interface Account {
  side: Side
  /** 신랑, 신부 어머니 … */
  who: string
  bank: string
  number: string
  holder: string
  /** 카카오페이 송금 링크 (선택) */
  payUrl: string
}

export interface Guide { title: string; body: string }

export interface Parking {
  name: string
  /** 내비게이션에 넣을 주소. 예식장과 주차장 입구가 다를 때가 많아 따로 둔다 */
  address: string
  fee: string
  /** 만차일 때 갈 곳처럼 미리 알면 좋은 것 */
  note: string
}

export interface Content {
  groom: Person
  bride: Person
  /** YYYY-MM-DD / HH:mm, 한국 시간 */
  date: string
  time: string
  venue: { name: string; hall: string; address: string; tel: string }
  greeting: string
  /** 유튜브·비메오 주소나 mp4 주소. 비어 있으면 하객에게 보이지 않는다 */
  video: { url: string; title: string }
  /** 가장 편하게 오는 방법 한마디 */
  travelTip: string
  /** 지하철, 버스, 셔틀 … 교통편마다 하나씩 */
  ways: Guide[]
  parking: Parking
  /** 옷차림, 화환, 비 올 때 같은 그 밖의 안내 */
  guides: Guide[]
  /** 보여 줄 순서대로 적은 사진 id. 첫 번째가 대표 사진 */
  photoIds: string[]
  /** 청첩장 사진을 흑백으로 보여 준다. 저장된 사진은 원래 색 그대로다 */
  mono: boolean
  accounts: Account[]
  rsvpOpen: boolean
  /** 사진 모으기 열쇠. 비어 있으면 청첩장에 링크를 보여 주지 않는다 */
  albumKey: string
  tearSound: boolean
}

const text = (v: unknown, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '')
const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(text(v)) ? text(v) : '')
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x) => x !== null && typeof x === 'object') : []
const record = (v: unknown) => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {})

function person(v: unknown, relation: string): Person {
  const r = record(v)
  return {
    name: text(r.name, 20), relation: text(r.relation, 10) || relation, birth: day(r.birth), phone: text(r.phone, 20),
    father: text(r.father, 20), fatherLate: r.fatherLate === true, fatherPhone: text(r.fatherPhone, 20),
    mother: text(r.mother, 20), motherLate: r.motherLate === true, motherPhone: text(r.motherPhone, 20),
  }
}

/** 저장된 값에 빠지거나 잘못된 칸이 있어도 화면이 깨지지 않도록 모양을 맞춘다. */
export function normalize(raw: unknown): Content {
  const r = record(raw)
  const venue = record(r.venue)
  const video = record(r.video)
  const parking = record(r.parking)
  const guides = (v: unknown) => list(v).map((g) => ({ title: text(g.title), body: text(g.body, 1000) }))
  return {
    groom: person(r.groom, '아들'),
    bride: person(r.bride, '딸'),
    date: day(r.date),
    time: /^\d{2}:\d{2}$/.test(text(r.time)) ? text(r.time) : '',
    venue: { name: text(venue.name), hall: text(venue.hall), address: text(venue.address, 200), tel: text(venue.tel, 20) },
    greeting: text(r.greeting, 2000),
    video: { url: text(video.url, 300), title: text(video.title) },
    travelTip: text(r.travelTip, 500),
    ways: guides(r.ways),
    parking: { name: text(parking.name), address: text(parking.address, 200), fee: text(parking.fee, 200), note: text(parking.note, 500) },
    guides: guides(r.guides),
    photoIds: Array.isArray(r.photoIds) ? r.photoIds.filter((x): x is string => typeof x === 'string') : [],
    mono: r.mono !== false,
    accounts: list(r.accounts).map((a) => ({
      side: a.side === 'bride' ? 'bride' : 'groom',
      who: text(a.who, 30), bank: text(a.bank, 30), number: text(a.number, 40), holder: text(a.holder, 30), payUrl: text(a.payUrl, 300),
    })),
    rsvpOpen: r.rsvpOpen !== false,
    albumKey: text(r.albumKey, 40),
    tearSound: r.tearSound !== false,
  }
}

/** 하객에게 보여 주려면 꼭 있어야 하는 항목 중 빠진 것 */
export function missingFields(c: Content): string[] {
  return ([
    ['신랑 이름', c.groom.name], ['신부 이름', c.bride.name], ['날짜', c.date], ['시간', c.time], ['예식장 이름', c.venue.name],
  ] as const).filter(([, v]) => !v.trim()).map(([k]) => k)
}

/** 부모님 줄: '故 이한림, 김남원의 아들' */
export function parentsLine(p: Person): string {
  const names = [[p.father, p.fatherLate], [p.mother, p.motherLate]] as const
  const shown = names.filter(([n]) => n.trim()).map(([n, late]) => (late ? `故 ${n}` : n))
  return shown.length ? `${shown.join(', ')}의 ${p.relation}` : ''
}

export interface Reply {
  side: Side
  name: string
  attending: boolean
  /** 본인을 포함한 인원. 참석하지 않으면 0 */
  count: number
  meal: 'yes' | 'no' | 'unsure'
  message: string
}
export interface SavedReply extends Reply { id: string; at: number }

export function replyTotals(replies: Reply[]) {
  const people = (xs: Reply[]) => xs.reduce((sum, x) => sum + x.count, 0)
  const coming = replies.filter((r) => r.attending)
  return {
    people: people(coming),
    groom: people(coming.filter((r) => r.side === 'groom')),
    bride: people(coming.filter((r) => r.side === 'bride')),
    meals: people(coming.filter((r) => r.meal === 'yes')),
    mealsUnsure: people(coming.filter((r) => r.meal === 'unsure')),
    declined: replies.length - coming.length,
  }
}
