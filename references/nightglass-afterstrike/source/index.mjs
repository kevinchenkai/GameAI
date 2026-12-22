const set = new URLSearchParams(location.search).get('set') === 'ii' ? 'ii' : 'iii'
document.title += ' ' + set.toUpperCase()
document.body.append(document.getElementById(set).content)
document.querySelector('.collection').append(document.getElementById('switcher').content)
document.querySelector('[data-set="' + set + '"]').setAttribute('aria-current', 'page')

if (set === 'ii') {
  document.body.dataset.mode = 'live'
  import('./viewer.mjs')
} else {
  import('./iii/viewer.mjs')
}
