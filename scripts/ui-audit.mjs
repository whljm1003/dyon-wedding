#!/usr/bin/env node
/**
 * UI 깨짐 자동 점검 (Playwright, 설치된 Chrome 사용 — 브라우저 다운로드 없음)
 *
 * 로컬 에뮬레이터로 띄운 앱(README '로컬 화면 확인')에 접속해 모든 화면·탭·시트·날짜/월 선택기·드롭다운을
 * 여러 폭에서 열고 다음을 검사한다. 데이터는 바꾸지 않는다(열기·닫기만).
 *   1. 가로 스크롤: 페이지가 화면보다 넓음
 *   2. 넘침: 요소가 화면 밖으로 나감 (가로 스크롤 영역 안은 제외)
 *   3. 글자 잘림: 말줄임(truncate/line-clamp) 의도 없이 내용이 칸보다 넓음
 *   4. 클릭 영역 겹침: 버튼·입력·링크끼리 서로 겹침
 *   5. 작은 터치 영역: 높이나 너비가 32px 미만인 버튼
 *   6. 바꾼 것 없이 편집 시트를 닫을 때 '저장하지 않고 닫을까요?' 확인이 뜨면 문제(오탐 방지)
 *   7. 단어 중간 줄바꿈: 띄어쓰기 없이 이어진 글자(한글·영문·숫자) 사이에서 줄이 나뉨 ("확인해 주 / 세요")
 *   8. 한두 글자 줄: 여러 줄 글의 마지막 줄에 한두 글자만 남음 ("…커 / 요")
 *  10. 날짜 고르기: 달력 머리(‹ 월 ›)와 아래 줄까지 달력 전체가 화면 안에 있는지 (칸이 위·아래 어디에 있든)
 *   9. (경고) 긴 화면: 페이지 높이가 화면 높이의 --max-screens배(기본 5)를 넘음 — 종료 코드에는 반영하지 않음
 *
 * 사용: node scripts/ui-audit.mjs [--base http://localhost:5199] [--password wedding1234] [--widths 320,375,1280] [--out ui-audit-report.json]
 *   CHROME_PATH 환경변수로 Chrome 경로를 바꿀 수 있다. 문제가 있으면 종료 코드 1.
 */
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d }
const BASE = arg('base', 'http://localhost:5199/')
const PASSWORD = arg('password', 'wedding1234') // 에뮬레이터 전용 계정
const WIDTHS = arg('widths', '320,375,414,768,1024,1280,1440').split(',').map(Number)
const OUT = arg('out', 'ui-audit-report.json')
const MAX_SCREENS = Number(arg('max-screens', '5'))
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/** 브라우저 안에서 실행되는 검사 */
function inspect(scope) {
  const vw = document.documentElement.clientWidth
  const root = scope === 'dialog' ? [...document.querySelectorAll('[data-slot=dialog-content]')].pop() : scope === 'sheet' ? document.querySelector('[data-slot=sheet-content]') : scope === 'popover' ? document.querySelector('[data-slot=popover-content], [data-slot=select-content], [data-slot=dropdown-menu-content]') : document.body
  if (!root) return { missing: true, issues: [] }
  const issues = []
  const visible = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('[aria-hidden=true]') && !e.closest('.sr-only') }
  const scrollParent = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return p } return null }
  const label = (e) => `${e.tagName.toLowerCase()}${e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : ''} "${(e.textContent || e.value || '').trim().slice(0, 30)}"`
  if (scope === 'page' && document.documentElement.scrollWidth > vw + 1) issues.push({ type: '가로 스크롤', detail: `${document.documentElement.scrollWidth} > ${vw}` })
  // 스크롤·overflow 조상에 잘려 실제로 보이는 영역 (안 보이면 null)
  const visibleRect = (e) => {
    const r = e.getBoundingClientRect()
    let l = r.left, t = r.top, rr = r.right, b = r.bottom
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p)
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const q = p.getBoundingClientRect()
        l = Math.max(l, q.left); t = Math.max(t, q.top); rr = Math.min(rr, q.right); b = Math.min(b, q.bottom)
      }
    }
    return rr - l > 1 && b - t > 1 ? { left: l, top: t, right: rr, bottom: b, width: rr - l, height: b - t } : null
  }
  const all = [...root.querySelectorAll('*')].filter((e) => visible(e) && e.getBoundingClientRect().width > 1)
  for (const e of all) {
    const r = visibleRect(e)
    if (!r) continue
    if ((r.right > vw + 1 || r.left < -1) && !scrollParent(e)) {
      issues.push({ type: '화면 밖으로 넘침', el: label(e), detail: `${Math.round(r.left)}~${Math.round(r.right)} / ${vw}` })
    }
    const cs = getComputedStyle(e)
    const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    // 부모 상자 밖으로 나감 (가로 스크롤 영역·절대 위치 요소는 제외)
    const par = e.parentElement
    if (hasText && par && cs.position !== 'absolute' && cs.position !== 'fixed' && !scrollParent(e)) {
      const pr = par.getBoundingClientRect(), er = e.getBoundingClientRect()
      if (er.right > pr.right + 2 || er.left < pr.left - 2) issues.push({ type: '부모 밖으로 나감', el: label(e), detail: `${Math.round(er.left)}~${Math.round(er.right)} ⊄ ${Math.round(pr.left)}~${Math.round(pr.right)}` })
    }
    const clipped = (cs.overflowX === 'hidden' || cs.overflow === 'hidden' || cs.overflowX === 'clip') && e.scrollWidth > e.clientWidth + 1
    if (hasText && clipped && cs.textOverflow !== 'ellipsis' && cs.webkitLineClamp === 'none' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName)) {
      issues.push({ type: '글자 잘림', el: label(e), detail: `${e.scrollWidth} > ${e.clientWidth}` })
    }
  }
  // ── 글자 줄바꿈 (사람 눈 기준) ──
  // 같은 블록 안의 글자를 순서대로 따라가며 줄이 바뀌는 지점을 본다
  const isWord = (ch) => /[가-힣A-Za-z0-9]/.test(ch)
  const blockOf = (el) => { for (let p = el; p && p !== root.parentElement; p = p.parentElement) { const d = getComputedStyle(p).display; if (!d.startsWith('inline') && d !== 'contents') return p } return root }
  const blocks = new Map()
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const el = n.parentElement
    // 띄어쓰기만 있는 글자 마디(JSX의 '</b> 남아요' 사이 공백)도 넣어야 그 자리 줄바꿈을 단어 사이로 본다
    if (!el || !n.textContent || el.closest('input, textarea, select, svg, script, style, [aria-hidden=true], .sr-only')) continue
    if (!visible(el)) continue
    const cs = getComputedStyle(el)
    if (cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none') continue
    const b = blockOf(el)
    if (!blocks.has(b)) blocks.set(b, [])
    blocks.get(b).push(n)
  }
  const range = document.createRange()
  for (const [b, nodes] of blocks) {
    const lines = []
    let cur = '', prevTop = null, prev = ''
    for (const n of nodes) {
      // <br>로 나눈 줄은 띄어쓰기와 같게 본다
      if (n.previousSibling?.nodeName === 'BR' || n.parentElement.previousSibling?.nodeName === 'BR') { if (prev !== ' ') { cur += ' '; prev = ' ' } }
      const t = n.textContent
      for (let i = 0; i < t.length; i++) {
        const ch = t[i]
        if (/\s/.test(ch)) { if (prev !== ' ') { cur += ' '; prev = ' ' } continue }
        range.setStart(n, i); range.setEnd(n, i + 1)
        const r = range.getClientRects()[0]
        if (!r || r.width === 0) continue
        const top = Math.round(r.top + r.height / 2)
        if (prevTop !== null && top > prevTop + r.height * 0.6) {
          if (isWord(prev) && isWord(ch)) issues.push({ type: '단어 중간 줄바꿈', el: label(b), detail: `"${cur.slice(-6)} / ${t.slice(i, i + 6)}"` })
          lines.push(cur.trim()); cur = ''
        }
        cur += ch; prev = ch; prevTop = top
      }
    }
    lines.push(cur.trim())
    const last = lines[lines.length - 1].replace(/[.,!?)…]+$/, '')
    if (lines.length >= 2 && last.length > 0 && last.length <= 2 && isWord(last[0])) issues.push({ type: '한두 글자 줄', el: label(b), detail: `"…${lines[lines.length - 2].slice(-8)} / ${lines[lines.length - 1]}"` })
  }

  // 화면에 고정된 하단 탭 바 등은 페이지 요소와 겹쳐 보이는 게 정상이라 겹침 검사에서 뺀다
  const inFixed = (e) => { if (scope !== 'page') return false; for (let p = e; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return true; return false }
  const hits = all.filter((e) => e.matches('button, a[href], input:not([type=hidden]), [role=button], [role=tab], [role=combobox], [role=checkbox]') && !e.disabled && visibleRect(e) && !inFixed(e))
  // 체크박스처럼 label로 감싼 것은 label 영역이 실제 터치 영역
  const target = (e) => { const lab = e.closest('label'); return lab ? lab.getBoundingClientRect() : e.getBoundingClientRect() }
  for (const e of hits) {
    const r = target(e)
    if ((r.height < 32 || r.width < 32) && !e.matches('input') && !e.closest('[data-slot=calendar] table')) issues.push({ type: '작은 터치 영역', el: label(e), detail: `${Math.round(r.width)}x${Math.round(r.height)}` })
  }
  const adornment = (a, b) => a.parentElement === b.parentElement && (a.matches('input') !== b.matches('input'))
  for (let i = 0; i < hits.length; i++) {
    for (let j = i + 1; j < hits.length; j++) {
      const a = hits[i], b = hits[j]
      if (a.contains(b) || b.contains(a) || a.closest('label')?.contains(b) || b.closest('label')?.contains(a) || adornment(a, b)) continue
      const ra = visibleRect(a), rb = visibleRect(b)
      if (!ra || !rb) continue
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
      if (w > 2 && h > 2) issues.push({ type: '클릭 영역 겹침', el: `${label(a)} ↔ ${label(b)}`, detail: `${Math.round(w)}x${Math.round(h)}` })
    }
  }
  return { issues }
}

const T0 = Date.now()
const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const report = []
const warnings = []
const heights = []
let total = 0
const record = (w, where, res) => {
  if (!res || res.missing) return
  for (const i of res.issues) { report.push({ width: w, where, ...i }); total++ }
}

for (const w of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 812 : 900 }, isMobile: w < 768, hasTouch: w < 768, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  // 어떤 단계도 무한정 기다리지 않게(멈추면 그 단계만 실패로 남기고 다음으로)
  page.setDefaultTimeout(10000)
  const LOG = !!process.env.AUDIT_LOG
  page.on('pageerror', (e) => { report.push({ width: w, where: 'console', type: '페이지 오류', detail: e.message }); total++ })
  await page.goto(BASE)
  if (w === WIDTHS[0] || true) {
    await page.waitForSelector('input[type=password], nav', { timeout: 30000 })
    record(w, '로그인', await page.evaluate(inspect, 'page'))
    const pw = page.locator('input[type=password]')
    if (await pw.count()) { await pw.fill(PASSWORD); await pw.press('Enter') }
  }
  await page.waitForFunction(() => document.querySelectorAll('nav button').length > 3, null, { timeout: 30000 })
  await page.waitForTimeout(1500)
  const go = async (hash) => { await closeAll(); await page.evaluate((h) => { location.hash = h }, hash); await page.waitForTimeout(600) }
  const check = async (where, scope = 'page') => {
    if (LOG) console.log(`  [${w}] ${where} +${((Date.now() - T0) / 1000).toFixed(1)}s`)
    // 검사 한 번이 10초를 넘으면 멈춘 것으로 보고 기록
    const res = await Promise.race([page.evaluate(inspect, scope), new Promise((r) => setTimeout(() => r('timeout'), 10000))])
    if (res === 'timeout') { report.push({ width: w, where, type: '검사 시간 초과', detail: '10초 안에 끝나지 않음' }); total++; return }
    record(w, where, res)
  }
  const esc = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(350) }
  /** 열린 시트·팝오버를 모두 닫는다 */
  const closeAll = async () => {
    for (let i = 0; i < 5 && (await page.locator('[role=dialog], [role=alertdialog], [data-slot=popover-content], [role=listbox], [role=menu]').count()); i++) await esc()
  }
  /** 바꾼 것 없는 편집 시트는 Esc 한 번에 확인 없이 닫혀야 한다 */
  const escClean = async (where) => {
    await esc()
    if (await page.locator('[role=alertdialog]').count()) { report.push({ width: w, where, type: '변경 없이 닫기 확인', detail: '바꾼 것이 없는데 확인창이 뜸' }); total++ }
  }
  /** 열린 날짜 고르기의 머리·전체가 화면 안에 있는지 */
  const checkDatePicker = async (where) => {
    const r = await page.evaluate(() => {
      const c = document.querySelector('[data-date-picker]'); if (!c) return null
      const b = c.getBoundingClientRect(), h = c.querySelector('[data-date-picker-head]').getBoundingClientRect()
      return { top: b.top, bottom: b.bottom, head: h.top, vh: innerHeight, vw: innerWidth, left: b.left, right: b.right }
    })
    if (!r) { report.push({ width: w, where, type: '열기 실패', detail: '날짜 고르기가 열리지 않음' }); total++; return }
    if (r.head < 0 || r.top < 0 || r.bottom > r.vh + 1 || r.left < 0 || r.right > r.vw + 1) {
      report.push({ width: w, where, type: '달력이 화면 밖', detail: `머리 y=${Math.round(r.head)}, 상자 ${Math.round(r.top)}~${Math.round(r.bottom)} / 화면 ${r.vh}` }); total++
    }
  }
  const clickFirst = async (sel) => {
    const l = page.locator(sel).first()
    if (!(await l.count()) || !(await l.isVisible())) return false
    try { await l.click({ timeout: 5000 }); await page.waitForTimeout(700); return true }
    catch { report.push({ width: w, where: sel, type: '열기 실패', detail: '클릭할 수 없음(다른 요소가 가림)' }); total++; return false }
  }

  // 메뉴 4개: 누른 메뉴와 열린 화면(주소·제목·강조된 메뉴)이 같은지 (사이드바 / 휴대폰 아래 탭)
  const MENU = [['overview', '#overview', '오늘의 준비 현황'], ['wedding', '#wedding', '결혼식 준비'], ['honeymoon', '#honeymoon', '신혼여행 준비'], ['home', '#home', '신혼집 준비']]
  const navCount = await page.locator('nav button[data-view]:visible').count()
  if (navCount !== MENU.length) { report.push({ width: w, where: '메뉴', type: '메뉴 개수 틀림', detail: `${MENU.length}개 기대, ${navCount}개` }); total++ }
  for (const [key, hash, title] of MENU) {
    await closeAll()
    const side = page.locator(`aside nav button[data-view=${key}]`)
    const tab = page.locator(`nav button[data-view=${key}]:visible`)
    let ok = false
    try {
      if (await side.isVisible()) { await side.click(); ok = true }
      else if (await tab.count()) { await tab.first().click(); ok = true }
    } catch { ok = false }
    await page.waitForTimeout(400)
    const [got, h2, cur] = await page.evaluate(() => [location.hash, document.querySelector('main h2')?.textContent ?? '', [...document.querySelectorAll('nav button[aria-current=page]')].filter((b) => b.offsetParent).map((b) => b.dataset.view)])
    if (!ok || got !== hash || h2 !== title || cur.length !== 1 || cur[0] !== key) { report.push({ width: w, where: `메뉴 ${key}`, type: '메뉴 이동 틀림', detail: `${hash}·${title} 기대, ${got}·${h2}·강조 ${cur.join(',')}` }); total++ }
  }
  // 예전 주소는 맞는 화면으로
  for (const [old, want] of [['#monthly', '#overview'], ['#budget', '#wedding'], ['#vendors', '#wedding'], ['#funds', '#money'], ['#money-fund', '#money']]) {
    await go(old)
    const got = await page.evaluate(() => location.hash)
    if (got !== want) { report.push({ width: w, where: `예전 주소 ${old}`, type: '예전 주소 이동 틀림', detail: `${want} 기대, ${got}` }); total++ }
  }
  // 화면·탭마다 열어 검사 (탭은 주소에 남는다: #wedding/cost 등). 영역 화면 탭은 1280에서 2,200px 넘으면 경고
  const PAGES = ['overview', 'wedding', 'wedding/cost', 'wedding/vendors', 'honeymoon', 'honeymoon/todo', 'honeymoon/cost',
    'home', 'home/loan', 'home/furniture', 'home/move', 'money', 'money/spent', 'money/todo']
  for (const h of PAGES) {
    await go(h)
    const got = await page.evaluate(() => location.hash)
    if (got !== `#${h}`) { report.push({ width: w, where: `탭 ${h}`, type: '탭 주소 틀림', detail: `#${h} 기대, ${got}` }); total++ }
    if (h.includes('/') || ['wedding', 'honeymoon', 'home', 'money'].includes(h)) {
      const sel = await page.evaluate(() => document.querySelector('[role=tab][aria-selected=true]')?.textContent ?? '')
      if (!sel) { report.push({ width: w, where: `탭 ${h}`, type: '탭 없음', detail: '선택된 탭이 없음' }); total++ }
    }
    await check(h)
    const [ph, vh] = await page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight])
    heights.push({ width: w, where: h, height: ph, screens: +(ph / vh).toFixed(1) })
    if (ph > vh * MAX_SCREENS) warnings.push({ width: w, where: h, type: '긴 화면', detail: `${ph}px = 화면 ${(ph / vh).toFixed(1)}배 (기준 ${MAX_SCREENS}배)` })
    if (w === 1280 && h !== 'overview' && ph > 2200) warnings.push({ width: w, where: h, type: '영역 화면 2,200px 넘음', detail: `${ph}px` })
  }
  // 탭 누르기 → 주소에 남고, 휴대폰에서 탭 줄은 머리 아래 고정
  await go('wedding')
  if (await clickFirst('[role=tab]:has-text("비용")')) {
    const got = await page.evaluate(() => location.hash)
    if (got !== '#wedding/cost') { report.push({ width: w, where: '탭 누르기', type: '탭 주소 틀림', detail: `#wedding/cost 기대, ${got}` }); total++ }
  }
  const tabH = await page.evaluate(() => { const t = document.querySelector('[role=tab]'); return t ? [t.getBoundingClientRect().height, parseFloat(getComputedStyle(t).fontSize)] : null })
  if (tabH && (tabH[0] < 44 || tabH[1] < 15)) { report.push({ width: w, where: '탭 줄', type: '탭 크기', detail: `${tabH[0]}px · 글자 ${tabH[1]}px` }); total++ }

  // 할 일: 일정 한 목록, '추가' 모달(제목 + 일정)
  await go('wedding')
  if (await clickFirst('main [data-slot=card]:has(h3:has-text("할 일")) button:has-text("추가")')) { await check('할 일 추가', 'dialog'); await escClean('할 일 추가 닫기') }
  // 할 일 줄 → 시트 → 편집 → 일정 날짜 고르기
  await go('wedding')
  if (await clickFirst('main [data-slot=card] li button.flex-1')) {
    await check('할 일 시트', 'sheet')
    if (await clickFirst('[data-slot=sheet-content] button:has-text("편집")')) {
      await check('할 일 편집', 'sheet')
      if (await clickFirst('[data-slot=sheet-content] button[aria-label="일정 (날짜)"]')) { await checkDatePicker('날짜 고르기(할 일 일정)'); await esc() }
      if (await clickFirst('[data-slot=sheet-content] button[data-month-trigger]')) { await check('달 고르기(할 일 편집)', 'popover'); await esc() }
      await escClean('할 일 편집 닫기')
    }
    await esc()
  }
  // 체크리스트 묶음 줄 → 시트
  await go('wedding')
  if (await clickFirst('main button[data-group="vendor-checks"]')) { await check('체크리스트 묶음 시트', 'sheet'); await closeAll() }
  await go('home')
  if (await clickFirst('main button[data-group="contract"]')) { await check('신혼집 체크리스트 묶음 시트', 'sheet'); await closeAll() }

  // 비용: 대분류 줄 → 시트 → 항목 시트 → 편집, '추가' 모달
  await go('wedding/cost')
  if (await clickFirst('main button[data-category="c-sdm"]')) {
    await check('비용 대분류 시트', 'sheet')
    if (await clickFirst('[data-slot=sheet-content] li button')) {
      await check('비용 항목 시트', 'sheet')
      if (await clickFirst('[role=dialog] button:has-text("편집")')) {
        await check('비용 항목 편집', 'sheet')
        const money = page.locator('[role=dialog] input.num[inputmode=text]').last()
        if (await money.count()) { await money.focus(); await page.waitForTimeout(300); await check('금액 칸 단위 버튼', 'sheet') }
        await escClean('비용 항목 편집 닫기')
      }
    }
    await closeAll()
  }
  await go('wedding/cost')
  if (await clickFirst('main [data-slot=card]:has(h3:has-text("비용")) button:has-text("추가")')) { await check('비용 추가', 'dialog'); await escClean('비용 추가 닫기') }
  // 결제 추가 모달(낸 사람 고르기 포함)의 '결제 예정일' → 6주짜리 달로 넘겨도 달력 전체가 화면 안
  await go('wedding/cost')
  if (await clickFirst('main button[data-category="c-ceremony"]')) {
    if (await clickFirst('[data-slot=sheet-content] li button:has-text("문학의집")')) {
      if (await clickFirst('[role=dialog] button:has-text("결제 추가")')) {
        await check('결제 추가 모달', 'dialog')
        if (await clickFirst('[data-slot=dialog-content] button[aria-label="결제 예정일"]')) {
          await clickFirst('[data-date-picker-head] button[aria-expanded]')
          await clickFirst('[data-date-picker] button[aria-label="다음 해"]')
          await clickFirst('[data-date-picker] [data-month="2027-05"]')
          await checkDatePicker('날짜 고르기(결제 모달, 6주 달)')
          await esc()
        }
      }
    }
    await closeAll()
  }
  await go('wedding/cost')
  if (await clickFirst('main button[data-category="c-ceremony"]')) {
    if (await clickFirst('[data-slot=sheet-content] button:has-text("예식장 계약서 세부")')) await check('예식장 계약서 시트', 'sheet')
    await closeAll()
  }
  // 체크리스트 묶음이 없는 탭은 빈 카드 대신 할 일 카드 아래 작은 링크
  await go('home/furniture')
  if (await page.locator('main [data-slot=card]:has(h3:text-is("체크리스트"))').count()) { report.push({ width: w, where: '신혼집 가구·가전', type: '빈 카드', detail: '묶음 없는 체크리스트 카드가 보임' }); total++ }
  if (!(await page.locator('main button[data-add-group]').count())) { report.push({ width: w, where: '신혼집 가구·가전', type: '링크 없음', detail: '체크리스트 묶음 추가 링크가 없음' }); total++ }
  // 영역 머리 요약: 줄 끝에 '·'가 남지 않게(항목 단위 줄바꿈)
  await go('home')
  const dotEnd = await page.evaluate(() => [...document.querySelectorAll('[data-area-summary] > span')].some((e) => getComputedStyle(e).whiteSpace !== 'nowrap'))
  if (dotEnd) { report.push({ width: w, where: '영역 머리', type: '항목 중간 줄바꿈', detail: '요약 항목이 nowrap이 아님' }); total++ }
  // 대시보드 모은 돈 → 자금 현황
  await go('overview')
  if (await clickFirst('main button[data-money-detail]')) {
    const got = await page.evaluate(() => location.hash)
    if (got !== '#money') { report.push({ width: w, where: '모은 돈 카드', type: '열기 실패', detail: `#money 기대, ${got}` }); total++ }
  }
  // 자금 할 일은 자금 현황 탭에만, 대시보드 할 일 줄에는 우선순위 칩 없음(최우선은 빨간 점)
  await go('overview')
  if (await page.locator('main h3:has-text("자금 할 일")').count()) { report.push({ width: w, where: '대시보드', type: '중복 섹션', detail: '자금 할 일이 대시보드에 있음' }); total++ }
  if (await page.locator('main [data-slot=card] span:text-is("높음"), main [data-slot=card] span:text-is("최우선")').count()) { report.push({ width: w, where: '대시보드', type: '우선순위 칩', detail: '높음·최우선 칩이 남아 있음' }); total++ }
  await go('money/todo')
  if (!(await page.locator('main h3:has-text("자금 할 일")').count())) { report.push({ width: w, where: '자금 현황', type: '섹션 없음', detail: '자금 할 일이 없음' }); total++ }
  // 대시보드 영역 카드 → 그 영역
  for (const [area, hash] of [['wedding', '#wedding'], ['trip', '#honeymoon'], ['home', '#home']]) {
    await go('overview')
    await clickFirst(`main button[data-area=${area}]`)
    const got = await page.evaluate(() => location.hash)
    if (got !== hash) { report.push({ width: w, where: `영역 카드 ${area}`, type: '열기 실패', detail: `${hash} 기대, ${got}` }); total++ }
  }
  // 자금 현황: 저축 칸 기록 모달, 처음 가진 돈·저축 계획·축의금 수정
  await go('money')
  if (await clickFirst('main table button')) { await check('저축 칸 기록', 'dialog'); await escClean('저축 칸 닫기') }
  for (const t of ['처음 가진 돈 수정', '저축 계획 수정']) {
    if (await clickFirst(`main button:has-text("${t}")`)) {
      await check(t, 'sheet')
      if (t === '저축 계획 수정' && await clickFirst('[data-slot=sheet-content] button[data-month-trigger]')) { await check('달 고르기(저축 계획)', 'popover'); await esc() }
      await escClean(`${t} 닫기`)
    }
  }
  if (await clickFirst('button[aria-label="자금 현황 도구"]')) {
    if (await clickFirst('[role=menuitem]:has-text("대출·월별 흐름·시뮬레이션")')) await check('대출·월별 흐름·시뮬레이션', 'sheet')
    await closeAll()
  }
  // 대시보드: 이번 달 '추가' 모달(쓸 돈)
  await go('overview')
  if (await clickFirst('main button:has-text("추가")')) {
    await check('추가 모달', 'dialog')
    if (await clickFirst('[role=dialog] [role=radio]:has-text("쓸 돈")')) await check('추가 모달(쓸 돈)', 'dialog')
    await closeAll()
  }
  // 신혼여행: 여행지 줄 → 후보 시트 → 후보 추가 모달
  await go('honeymoon')
  if (await clickFirst('main button[data-trip-candidates]')) {
    await check('여행지 후보 시트', 'sheet')
    if (await clickFirst('[data-slot=sheet-content] button:has-text("후보 추가")')) { await check('여행지 후보 추가', 'dialog'); await escClean('후보 추가 닫기') }
    await closeAll()
  }
  await go('honeymoon/cost')
  if (await clickFirst('main [data-slot=card]:has(h3:has-text("비용")) button:has-text("추가")')) { await check('신혼여행 비용 추가', 'dialog'); await escClean('신혼여행 비용 추가 닫기') }
  // 신혼집: 전세 고치기 시트, 대출 고치기 시트, 가구·가전 비용 추가
  await go('home')
  if (await clickFirst('main button:has-text("고치기")')) { await check('신혼집 정보 수정', 'sheet'); await escClean('신혼집 정보 닫기') }
  await go('home/loan')
  if (await clickFirst('main button:has-text("고치기")')) { await check('전세대출 수정', 'sheet'); await escClean('전세대출 닫기') }
  await go('home/furniture')
  if (await clickFirst('main [data-slot=card]:has(h3:has-text("비용")) button:has-text("추가")')) { await check('가구·가전 비용 추가', 'dialog'); await escClean('가구·가전 비용 추가 닫기') }
  // 업체 상세 (결혼식 준비 업체 탭)
  await go('wedding/vendors')
  if (await clickFirst('main button:has-text("IMHS")')) { await check('업체 시트', 'sheet'); await esc() }
  // 앱 메뉴: 휴대폰은 위 머리, PC는 사이드바 아래 한 곳
  if (await clickFirst('button[aria-label="앱 메뉴"]:visible')) { await check('앱 메뉴', 'popover'); await esc() }
  // 예산 도구 → 초기값 가져오기·이전 예산표 시트
  for (const t of ['초기값 가져오기', '이전 예산표 보기', '결혼 비용 목표']) {
    await go('wedding')
    if (await clickFirst('button[aria-label="결혼식 준비 도구"]')) {
      if (await clickFirst(`[role=menuitem]:has-text("${t}")`)) await check(t, 'sheet')
      await closeAll()
    }
  }
  await ctx.close()
}
await browser.close()

writeFileSync(OUT, JSON.stringify({ issues: report, warnings, heights }, null, 2))
const byType = report.reduce((m, r) => ((m[r.type] = (m[r.type] ?? 0) + 1), m), {})
console.log(`UI 점검: ${WIDTHS.join('/')}px · 문제 ${total}건`, byType)
for (const r of report.slice(0, 40)) console.log(`- [${r.width}] ${r.where} · ${r.type} · ${r.el ?? ''} ${r.detail ?? ''}`)
if (report.length > 40) console.log(`… 전체는 ${OUT}`)
console.log(`경고(종료 코드 미반영) ${warnings.length}건`)
for (const r of warnings) console.log(`- [${r.width}] ${r.where} · ${r.type} · ${r.detail}`)
process.exit(total ? 1 : 0)
