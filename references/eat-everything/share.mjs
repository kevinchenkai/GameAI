import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

// Social crawlers need the metadata before the inline styles and JavaScript.
// Keep the native app and offline download independent of a website address.
export function writeGamePages(input, out, site) {
  const base = new URL(site)
  if (base.protocol !== 'https:' || base.pathname !== '/' || base.search || base.hash || base.username || base.password)
    throw new Error('SITE_URL must be an HTTPS origin, such as https://game.example')
  const game = readFileSync(input, 'utf8')
  const marker = '<meta charset="utf-8">'
  if (!game.includes(marker)) throw new Error('Game head not found')
  const title = 'Eat Everything | Snack Dash'
  const description = 'You have 45 seconds to eat a city. The last burger runs away. Play free in your browser, no sign-in needed.'
  const alt = 'Munch, a pink monster, opens wide for a slice of pizza in Snack City beside the Eat Everything logo.'
  const file = 'snack-city-v1.png'
  const image = new URL(file, base).href
  mkdirSync(out + '/play', { recursive: true })
  copyFileSync(new URL('./docs/images/' + file, import.meta.url), out + '/' + file)
  for (const path of ['', 'play/']) {
    const meta = `<meta name="description" content="${description}">
<link rel="canonical" href="${base.href}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Eat Everything">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${new URL(path, base).href}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${alt}">`
    writeFileSync(out + '/' + path + 'index.html', game.replace(marker, () => marker + '\n' + meta))
  }
}
