/** 사진 배치: 화면을 꽉 채우는 사진, 한쪽으로 물린 사진, 어긋나게 놓은 두 장을 섞어 사진집처럼 만든다. */
export interface Row { kind: 'full' | 'left' | 'right' | 'pair'; items: number[] }

export function arrange(sizes: { w: number; h: number }[]): Row[] {
  const wide = (i: number) => i < sizes.length && sizes[i].w > sizes[i].h * 1.15
  const rows: Row[] = []
  let side: 'left' | 'right' = 'right'
  const aside = (i: number) => {
    rows.push({ kind: side, items: [i] })
    side = side === 'right' ? 'left' : 'right'
  }
  for (let i = 0; i < sizes.length; i++) {
    if (i === 0) rows.push({ kind: 'full', items: [i] })
    else if (wide(i)) {
      // 가로 사진이 이어지면 앞 장은 작게 물려서 똑같은 크기가 반복되지 않게 한다
      if (wide(i + 1)) aside(i)
      else rows.push({ kind: 'full', items: [i] })
    } else if (i + 1 < sizes.length && !wide(i + 1) && rows.at(-1)?.kind !== 'pair') rows.push({ kind: 'pair', items: [i, ++i] })
    else aside(i)
  }
  return rows
}
