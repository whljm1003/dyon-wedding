/** 종이 찢는 소리. 소리 파일 없이 잡음을 걸러 만들고, 손이 움직이는 빠르기에 맞춰 커진다. */
export function createTearSound() {
  const Ctx = window.AudioContext
  if (!Ctx) return null
  const ctx = new Ctx()
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let crackle = 0
  for (let i = 0; i < data.length; i++) {
    if (Math.random() < 0.004) crackle = 1
    crackle *= 0.992
    data[i] = (Math.random() * 2 - 1) * (0.25 + crackle)
  }
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 3200
  band.Q.value = 0.6
  const gain = ctx.createGain()
  gain.gain.value = 0
  noise.connect(band).connect(gain).connect(ctx.destination)
  noise.start()
  return {
    /** px: 이번 화면에서 더 뜯긴 길이 */
    rip: (px: number) => { gain.gain.setTargetAtTime(Math.min(0.16, px * 0.02), ctx.currentTime, 0.02) },
    close: () => { ctx.close().catch(() => {}) },
  }
}
