import { writeGamePages } from './share.mjs'
import { pages, contact, pageBody } from './src/legal.js'
import { mkdirSync, writeFileSync } from 'node:fs'

const out = process.argv[2] || 'dist/web'
mkdirSync(out, { recursive: true })
writeGamePages('dist/eat-everything.html', out, process.env.SITE_URL || 'https://eat-everything-two.vercel.app/')
for (const [key, [title]] of Object.entries(pages)) {
  const links = Object.keys(pages).filter(p => p !== key)
    .map(p => `<a href="/${p}/">${pages[p][0]}</a>`).join(' ')
  const article = pageBody(key).replaceAll(contact, `<a href="mailto:${contact}">${contact}</a>`)
  mkdirSync(out + '/' + key, { recursive: true })
  writeFileSync(out + '/' + key + '/index.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Eat Everything</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#e1f7ff;color:#22194a;font:17px/1.58 system-ui,sans-serif}
main{width:min(91%,740px);margin:clamp(22px,6vw,66px) auto;background:#fffdf5;border:4px solid #22194a;border-radius:32px;box-shadow:0 8px #22194a;padding:clamp(22px,6vw,56px);overflow-wrap:anywhere}
nav,footer{display:flex;align-items:center;gap:14px 24px;flex-wrap:wrap}nav{justify-content:space-between}
b{font-weight:1000;letter-spacing:-1px;font-size:1.25em;transform:rotate(-3deg);color:#c30e4d}
a{color:#4821ad;font-weight:750;text-underline-offset:3px}nav a{padding:6px 21px;background:#ffde52;border:3px solid #22194a;border-radius:22px;text-decoration:none;color:#22194a;box-shadow:0 3px}
h1{font-size:clamp(32px,7vw,52px);line-height:1.1;letter-spacing:-.045em;margin:38px 0 6px}h2{font-size:1.26em;margin:28px 0 6px;line-height:1.3}
p{margin:0 0 12px}.date{color:#685d7f;font-size:15px}footer{border-top:2px solid #ded7ed;padding-top:22px;margin-top:34px}
</style></head><body><main>
<nav><b>Eat Everything</b><a href="/">Play</a></nav>
<h1>${title}</h1>${article.replaceAll('h3>', 'h2>')}
${key === 'terms' ? '<a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Read Apple’s standard license agreement</a>' : ''}
<footer>${links}</footer></main></body></html>`)
}
