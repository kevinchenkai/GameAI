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

  // The app opens in Chinese whatever the system language. The switch in the hangar saves the player's choice.
  try {
    if (!localStorage.getItem('sf2.lang')) localStorage.setItem('sf2.lang', 'zh')
  } catch {
    /* Storage is optional. */
  }

  // The hangar already shows the web version. Sf2Shell sets __sf2Apk to the version Android has installed.
  // Styles only, so the page keeps its own text. The line sits in the free strip under the best score,
  // because both versions do not fit beside it on a 320 px screen.
  const versions = new CSSStyleSheet()
  versions.replaceSync(`
    #intro #version { inset: calc(100% + 0.6cqw) 0 auto; text-align: center; white-space: nowrap; }
    #version::before { content: 'H5 '; }
    #version::after { content: ${JSON.stringify(' · APK ' + window.__sf2Apk)}; }
  `)
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, versions]

  // A silent AudioContext still holds the CPU awake. Let it sleep while the page cannot be seen.
  let contexts = []
  let asleep = []
  if (window.AudioContext) {
    window.AudioContext = class extends window.AudioContext {
      constructor(...options) {
        super(...options)
        contexts = contexts.filter((context) => context.state !== 'closed').concat(this)
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    const [from, to] = document.hidden ? [contexts.filter((c) => c.state === 'running'), 'suspend'] : [asleep, 'resume']
    asleep = document.hidden ? from : []
    for (const context of from) if (context.state !== 'closed') context[to]().catch(() => {})
  })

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
  // Recents and the notification shade take the window focus, but the page stays visible and hears nothing.
  window.__sf2Blur = () => {
    armed = -Infinity
    if (read().state === 'playing') press('pause', 'paused')
  }
  // Says what one back press did. For 'none' the shell leaves the app, so back is never swallowed.
  // A call that runs after its deadline does nothing: the shell has already left.
  window.__sf2Back = (deadline = Infinity) => {
    const { state, ready, lost } = read()
    if (!ready || Date.now() > deadline) return 'none'
    if (lost) return state === 'paused' ? 'lost-run' : 'lost'
    if (state === 'playing') return press('pause', 'paused')
    if (state === 'levels') return press('close-levels', 'title')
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
