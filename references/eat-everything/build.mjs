import { build } from 'esbuild'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'

const read = (path) => readFileSync(path, 'utf8')
const binary = (path) => readFileSync(path).toString('base64')
const serve = process.argv.includes('--serve')
const lan = process.argv.includes('--lan')
// A fork must explicitly supply its own receiver. Keep the CSP in sync.
const countsUrl = process.env.COUNTS_URL || ''
if (countsUrl && !/^https:\/\/[a-z0-9.-]+\/api\/counts$/.test(countsUrl)) {
  throw new Error('COUNTS_URL must be https://your-domain.example/api/counts')
}
const bites = process.argv.includes('--bites')

function localAddress() {
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((ip) => ip.family === 'IPv4' && !ip.internal)
    .map((ip) => ip.address)
    .filter((ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip))
  const host = process.env.LAN_HOST || addresses[0]
  if (!addresses.includes(host)) {
    throw new Error('Connect to Wi-Fi and choose a private IPv4 address on this computer.')
  }
  return host
}

async function bundle() {
  const pkg = (path) => 'node_modules/' + path
  const licenses = ['three', '@fontsource/luckiest-guy', '@fontsource-variable/nunito']
    .map((name) => name + '\n' + read(pkg(name + '/LICENSE')))
    .join('\n\n')
  const js = (
    await build({
      entryPoints: [bites ? 'tests/bite-preview.js' : 'src/game.js'],
      bundle: true,
      define: { COUNTS_URL: JSON.stringify(countsUrl), TEST_COUNTS: String(serve && process.argv.includes('--test-counts')) },
      format: 'iife',
      minify: !serve,
      legalComments: 'inline',
      write: false,
      target: 'es2020',
      loader: { '.wav': 'dataurl' },
    })
  ).outputFiles[0].text
  const css = read('src/game.css')
    .replace(
      'LUCKY_DATA',
      binary(pkg('@fontsource/luckiest-guy/files/luckiest-guy-latin-400-normal.woff2')),
    )
    .replace(
      'NUNITO_DATA',
      binary(pkg('@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2')),
    )
  return read('src/index.html')
    .replace('COUNTS_CSP', countsUrl || "'none'")
    .replace('/* STYLE */', () => css)
    .replace('/* SCRIPT */', () => js.replace(/<\/script/gi, '<\\/script'))
    .replace('LICENSE_NOTICES', () => read('LICENSE') + '\n' + licenses.replaceAll('--', '–'))
}

if (serve || lan) {
  const port = Number(process.env.PORT || (bites ? 4186 : 4174))
  const host = lan ? localAddress() : '127.0.0.1'
  // Share only a finished copy of the game. Keep the live development build on localhost.
  const game = lan ? await bundle() : null
  createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    }
    if (req.url !== '/' && req.url !== '/index.html') return res.writeHead(404).end()
    try {
      const html = game ?? (await bundle())
      res
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        .end(html)
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain' }).end(String(error))
    }
  }).listen(port, host, () => console.log(`Eat Everything ready at http://${host}:${port}/`))
} else {
  mkdirSync('dist', { recursive: true })
  const output = bites ? 'dist/building-bites.html' : 'dist/eat-everything.html'
  writeFileSync(output, await bundle())
  console.log('Built ' + output)
}
