// Saved choice wins over the system language. ?lang= overrides both for this visit.
;(() => {
  const choice = new URLSearchParams(location.search).get('lang')?.toLowerCase()
  let lang = choice === 'cn' || choice?.startsWith('zh-') ? 'zh' : choice?.startsWith('en-') ? 'en' : choice
  try {
    if (lang !== 'zh' && lang !== 'en') lang = localStorage.getItem('sf2.lang')
  } catch {
    /* Storage is optional. */
  }
  if (lang !== 'zh' && lang !== 'en') lang = /^zh\b/i.test(navigator.language) ? 'zh' : 'en'
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
  if (lang === 'en' && document.title.includes('断环突袭')) document.title = 'Star Fighter 2 · Ring Assault'

  // Deferred modules settle before DOMContentLoaded, even when a dependency fails.
  // Keep recovery independent of the bundle and never time out a slow connection.
  document.addEventListener('DOMContentLoaded', () => {
    if (document.documentElement.hasAttribute('data-ready')) return
    const retry = document.querySelector('#boot-error button')
    if (!retry) return
    document.getElementById('boot-message').textContent =
      lang === 'en' ? 'Could not load the game. Check your connection and try again.' : '游戏加载失败，请检查网络后重试。'
    retry.textContent = lang === 'en' ? 'Retry' : '重新加载'
    retry.onclick = () => location.reload()
    document.querySelector('main').hidden = true
    document.getElementById('boot-error').hidden = false
  })
})()
