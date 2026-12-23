import { connectAuthEmulator, getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { firebaseApp, useEmulator } from './firebase'

/** 관리 화면에서만 부른다. 플래너와 같은 공용 계정을 쓴다. */
const auth = getAuth(firebaseApp())
if (useEmulator) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })

export const watchLogin = (f: (loggedIn: boolean) => void) => onAuthStateChanged(auth, (u) => f(u !== null))
export const logOut = () => signOut(auth)

export async function logIn(password: string) {
  try {
    await signInWithEmailAndPassword(auth, import.meta.env.VITE_LOGIN_EMAIL ?? '', password)
  } catch (e) {
    const code = (e as { code?: string }).code ?? ''
    if (/wrong-password|invalid-credential|missing-password/.test(code)) throw new Error('비밀번호가 맞지 않습니다.')
    if (code.includes('too-many-requests')) throw new Error('여러 번 틀려서 잠시 막혔습니다. 몇 분 뒤에 다시 해 주세요.')
    throw new Error('로그인하지 못했습니다. 인터넷 연결을 확인해 주세요.')
  }
}
