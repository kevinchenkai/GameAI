(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  // 手动选择的语言与站点首页、/apk 共用，打开页面本身不改这个设置
  document.querySelectorAll('.lang a').forEach((link) => link.addEventListener('click', () => {
    try { localStorage.setItem('codex-games-lang', link.dataset.lang) } catch { /* 存储被禁用时只切换当前页面 */ }
  }))

  if (/MicroMessenger/i.test(navigator.userAgent)) document.querySelectorAll('.wechat').forEach((tip) => { tip.hidden = false })

  // 剧情：按游戏里的按钮前进
  const reel = document.querySelector('.reel')
  const scenes = [...reel.children]
  const status = document.createElement('p')
  status.className = 'steps'
  status.innerHTML = '<i></i><i></i><i></i><i></i><span class="sr"></span>'
  reel.after(status)
  const show = (next, focus) => {
    scenes.forEach((scene, i) => { scene.classList.toggle('on', i === next || (next === 4 && i === 3)); scene.classList.toggle('last', next === 4 && i === 3) })
    ;[...status.querySelectorAll('i')].forEach((bar, i) => bar.classList.toggle('done', i <= next))
    status.lastChild.textContent = reel.dataset.progress.replace('{n}', Math.min(next + 1, 4))
    if (focus) {
      const line = scenes[next].querySelector('.panel')
      line.tabIndex = -1
      line.focus({ preventScroll: true })
    }
  }
  scenes.forEach((scene, i) => scene.querySelector('button').addEventListener('click', () => show((i + 1) % 5, true)))
  show(0)

  // 标题画面的火星，和游戏一样是小方块
  const canvas = document.querySelector('.embers')
  const pen = canvas.getContext('2d')
  let sparks = [], frame = 0, last = 0, seen = true
  const size = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2)
    canvas.width = canvas.clientWidth * ratio
    canvas.height = canvas.clientHeight * ratio
    pen.setTransform(ratio, 0, 0, ratio, 0, 0)
  }
  const spark = (fresh) => ({ x: Math.random() * canvas.clientWidth, y: canvas.clientHeight * (fresh ? 1.02 : 0.45 + Math.random() * 0.55), up: 14 + Math.random() * 26, side: 6 + Math.random() * 16, px: 2 + Math.random() * 3, phase: Math.random() * 6 })
  const tick = (now) => {
    const step = Math.min(now - last, 60) / 1000, w = canvas.clientWidth, h = canvas.clientHeight
    last = now
    pen.clearRect(0, 0, w, h)
    sparks.forEach((s, i) => {
      s.y -= s.up * step
      s.x += (s.side + Math.sin(now / 900 + s.phase) * 12) * step
      const life = (s.y / h - 0.4) / 0.6
      if (life <= 0 || s.x > w) { sparks[i] = spark(true); return }
      pen.globalAlpha = Math.min(1, life * 1.4) * (0.55 + 0.45 * Math.sin(now / 240 + s.phase))
      pen.fillStyle = i % 3 ? '#ffb04a' : '#ff7a3d'
      pen.fillRect(s.x, s.y, s.px, s.px)
    })
    frame = requestAnimationFrame(tick)
  }
  const run = () => {
    cancelAnimationFrame(frame)
    if (reduced.matches || !seen || document.hidden) { if (reduced.matches) pen.clearRect(0, 0, canvas.width, canvas.height); return }
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  size()
  sparks = Array.from({ length: canvas.clientWidth < 700 ? 16 : 34 }, () => spark(false))
  addEventListener('resize', size)
  document.addEventListener('visibilitychange', run)
  reduced.addEventListener('change', run)
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; run() }).observe(canvas)
})()
