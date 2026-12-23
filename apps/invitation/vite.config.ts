import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// 글꼴 CSS에서 옛 브라우저용 woff를 뺀다. 요즘 휴대폰은 모두 woff2를 읽으므로 받을 CSS만 절반으로 준다
const woff2Only = {
  postcssPlugin: 'woff2-only',
  Declaration: { src: (d: { value: string }) => { const v = d.value.replace(/,\s*url\([^)]+\)\s*format\((['"])woff\1\)/g, ''); if (v !== d.value) d.value = v } },
}

// 화면 세 개(청첩장·사진 모으기·관리)를 각각의 HTML로 만든다. 하객이 관리 화면 코드를 받지 않게 하기 위해서다.
// base는 GitHub Pages 주소 '/<저장소>/<앱>/'에 맞춘다. (도메인 연결 후에는 '/invitation/'로 변경)
export default defineConfig(({ command, isPreview }) => ({
  appType: 'mpa',
  plugins: [react()],
  css: { postcss: { plugins: [woff2Only] } },
  build: {
    // 글꼴 조각을 CSS에 박아 넣지 않고, 화면에 나온 글자의 조각만 따로 받게 한다
    assetsInlineLimit: 0,
    rollupOptions: {
      input: { guest: page('index.html'), album: page('album/index.html'), admin: page('admin/index.html'), designs: page('designs/index.html') },
    },
  },
  base: command === 'build' || isPreview ? process.env.VITE_BASE ?? '/dyon-wedding/invitation/' : '/',
}))
