import { normalize, type Content } from '../lib/content'
import { getStore } from '../lib/store'

const same = (a: Content, b: Content) => JSON.stringify(a) === JSON.stringify(b)

/**
 * 저장하기 전에, 내가 연 뒤로 다른 사람이 먼저 고쳤는지 확인한다. 고쳤다면 덮어쓸지 묻는다.
 * 저장했으면 저장된 내용을, 취소했으면 null을 돌려준다.
 */
export async function saveContent(next: Content, base: Content): Promise<Content | null> {
  const store = await getStore()
  const now = normalize(await store.getContent())
  if (!same(now, normalize(base)) && !window.confirm('그사이 다른 기기에서 내용을 고쳤습니다. 지금 화면의 내용으로 덮어쓸까요?')) return null
  const clean = normalize(next)
  await store.saveContent(clean)
  return clean
}
