import { describe, expect, it } from 'vitest'
import { createDefaults } from './defaults'
import { migrate } from './migrate'
import { editVendorChecks, newVendorChecklist, vendorCheckProgress, vendorChecks } from './vendorChecks'

const doc = () => {
  const d = createDefaults()
  d.vendors = [{ id: 'v1', category: '예식장', name: 'A', contact: '', quote: '', deposit: '', balance: '', due: '', status: '문의 중', notes: '' }]
  return d
}

describe('업체마다 계약 전 확인', () => {
  it('checklist가 없는 예전 업체는 틀(업체 계약 전 확인 4개)을 미체크로 보여 주고 데이터는 그대로', () => {
    const d = doc()
    const l = vendorChecks(d.vendors[0], d)
    expect(l.map((x) => x.text)).toEqual(d.checks)
    expect(l.every((x) => !x.done)).toBe(true)
    expect(d.vendors[0].checklist).toBeUndefined()
    expect(vendorCheckProgress(d.vendors[0], d)).toEqual({ done: 0, total: 4 })
  })
  it('처음 체크하면 틀을 그 업체에 저장, 예전 묶음(checks·checkDone)은 안 바뀜', () => {
    const d = doc()
    const before = JSON.stringify([d.checks, d.checkDone])
    editVendorChecks(d, 'v1', (l) => { l[0].done = true; l[1].done = true })
    expect(vendorCheckProgress(d.vendors[0], d)).toEqual({ done: 2, total: 4 })
    editVendorChecks(d, 'v1', (l) => { l.push({ id: 'x', text: '주차 확인', done: false }) })
    expect(vendorCheckProgress(d.vendors[0], d)).toEqual({ done: 2, total: 5 })
    expect(JSON.stringify([d.checks, d.checkDone])).toBe(before)
  })
  it('새 업체는 틀 4개를 미체크로', () => {
    const d = doc()
    expect(newVendorChecklist(d).map((x) => [x.text, x.done])).toEqual(d.checks.map((t) => [t, false]))
  })
  it('checklist가 있는 업체도 없는 업체도 migrate 뒤 그대로 읽힘', () => {
    const d = doc()
    editVendorChecks(d, 'v1', (l) => { l[2].done = true })
    d.vendors.push({ ...d.vendors[0], id: 'v2', checklist: undefined })
    const m = migrate(structuredClone(d))
    expect(vendorCheckProgress(m.vendors[0], m)).toEqual({ done: 1, total: 4 })
    expect(vendorCheckProgress(m.vendors[1], m)).toEqual({ done: 0, total: 4 })
  })
})
