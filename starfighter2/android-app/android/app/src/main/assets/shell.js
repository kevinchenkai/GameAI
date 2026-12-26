// Injected by Sf2Shell at document start, on every load. Web side of the contract with the H5 build.
// It runs before Capacitor defines its bridge, so the bridge is only looked up when a message is sent.
(() => {
  if (window.top !== window || window.__sf2Back) return

  const post = (method, data) => {
    const cap = window.Capacitor
    return cap && cap.nativePromise ? cap.nativePromise('Sf2Shell', method, data) : Promise.reject(Error('No bridge'))
  }
  const read = () => {
    const root = document.documentElement
    const main = document.querySelector('main')
    const restoring = document.getElementById('graphics-status')
    return {
      page: performance.timeOrigin,
      state: (main && main.dataset.screen) || '',
      ready: !!root && root.hasAttribute('data-ready') && !!main && !main.hidden,
      lost: !!restoring && !restoring.hidden,
      lang: root && root.lang === 'en' ? 'en' : 'zh',
    }
  }
  // The notice page has no game. One report replaces whatever the page before it said last.
  if (location.pathname === '/webview.html') {
    document.addEventListener('DOMContentLoaded', () => post('screen', read()).catch(() => {}))
    return
  }

  // Vendors number their WebViews differently. Check what the layout needs instead.
  const supports = (...query) => !!window.CSS && !!CSS.supports && CSS.supports(...query)
  if (!supports('height', '1dvh') || !supports('width', '1cqw') || !supports('selector(:has(a))')) {
    location.replace('/webview.html')
    return
  }

  // Time of the first back press on the pause screen. Zero would arm it during the first two seconds.
  let armed = -Infinity
  let last = ''
  const report = () => {
    const now = read()
    const key = JSON.stringify(now)
    if (key === last) return
    last = key
    if (now.state !== 'paused') armed = -Infinity
    post('screen', now).catch(() => {
      last = ''
    })
  }
  new MutationObserver(report).observe(document, {
    subtree: true,
    attributes: true,
    attributeFilter: ['data-screen', 'data-ready', 'lang', 'hidden'],
  })
  document.addEventListener('DOMContentLoaded', report)
  window.addEventListener('blur', () => {
    armed = -Infinity
  })

  const press = (id, next) => {
    const button = document.getElementById(id)
    if (!button || button.disabled) return 'none'
    button.click()
    return read().state === next ? 'done' : 'none'
  }
  // Says what one back press did. For 'none' the shell leaves the app, so back is never swallowed.
  // A call that runs after its deadline does nothing: the shell has already left.
  window.__sf2Back = (deadline = Infinity) => {
    const { state, ready, lost } = read()
    if (!ready || Date.now() > deadline) return 'none'
    if (lost) return state === 'paused' ? 'lost-run' : 'lost'
    if (state === 'playing') return press('pause', 'paused')
    if (state !== 'paused' && state !== 'result') return 'none'
    if (state === 'paused' && performance.now() - armed > 2000) {
      armed = performance.now()
      return 'again'
    }
    armed = -Infinity
    return press('home', 'title')
  }

  // A WebView ignores blob downloads. Take over before the page revokes the URL.
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element && event.target.closest('a[download]')
      if (!link || !link.href.startsWith('blob:' + location.origin + '/')) return
      event.preventDefault()
      const name = link.download
      fetch(link.href)
        .then((response) => response.text())
        .catch(() => '') // The shell refuses an empty replay and tells the player.
        .then((json) => post('saveReplay', { name, json }))
        .catch(() => {})
    },
    true,
  )
})()
