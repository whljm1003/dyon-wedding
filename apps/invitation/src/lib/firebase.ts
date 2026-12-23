import { initializeApp, type FirebaseApp } from 'firebase/app'

const env = import.meta.env

let app: FirebaseApp | undefined
/** 플래너와 같은 Firebase 프로젝트. 앱 이름도 기본값이라 플래너에서 로그인했다면 관리 화면도 로그인돼 있다. */
export function firebaseApp() {
  if (!env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_PROJECT_ID) {
    throw new Error('Firebase 환경변수가 없습니다. apps/invitation/README.md를 확인하세요.')
  }
  return (app ??= initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  }))
}
export const useEmulator = env.VITE_USE_EMULATOR === 'true'
