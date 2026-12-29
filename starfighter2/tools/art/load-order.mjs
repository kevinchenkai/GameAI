// Run with two production dist directories. One shared 192 KiB/s link for all
// resources (including workers), 80 ms per request, gzip for text and GLBs.
import { strict as assert } from 'node:assert'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, extname } from 'node:path'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.m4a': 'audio/mp4', '.webp': 'image/webp' }
const files = new Map()
for (const [index, name] of ['old', 'new'].entries()) {
  const dir = process.argv[index + 2]
  assert(dir, 'node tools/art/load-order.mjs <baseline-dist> <candidate-dist>')
  for (const file of ['index.html', ...readdirSync(join(dir, 'assets')).map(f => 'assets/' + f)]) {
    const ext = extname(file)
    const headers = { 'Content-Type': types[ext], 'Cache-Control': 'no-store' }
    let data = readFileSync(join(dir, file))
    if (/^\.(html|js|css|glb)$/.test(ext)) {
      data = gzipSync(data, {level: 9})
      headers['Content-Encoding'] = 'gzip'
    }
    files.set('/' + name + '/' + file, { data, headers })
  }
}
const active = new Set()
const server = createServer((req, res) => {
  const file = files.get(req.url)
  if (!file) return res.writeHead(404).end()
  const task = { res, data: file.data }
  const timer = setTimeout(() => {
    res.writeHead(200, file.headers)
    active.add(task)
  }, 80)
  res.on('close', () => { clearTimeout(timer); active.delete(task) })
})
const browser = await chromium.launch({channel: 'chrome'})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const interval = setInterval(() => {
  const share = Math.floor(3932 / active.size)
  for (const task of active) {
    task.res.write(task.data.subarray(0, share))
    task.data = task.data.subarray(share)
    if (!task.data.length) { task.res.end(); active.delete(task) }
  }
}, 20)
try {
  console.log('Chrome', browser.version(), 'ms since navigation')
  for (const launch of [false, true]) for (let run = 1; run <= 3; run++) for (const version of ['old', 'new']) {
    const page = await browser.newPage({viewport: { width: 390, height: 844 }, hasTouch: true})
    await page.addInitScript(() => {
      const proto = AudioBufferSourceNode.prototype
      const start = proto.start
      proto.start = function (...args) {
        start.apply(this, args)
        if (Math.abs(this.buffer?.duration - 180) < .15) window.scoreStart ??= performance.now()
      }
      document.addEventListener('click', e => {
        if (e.target.id === 'start') window.launch = performance.now()
      }, true)
    })
    await page.goto('http://127.0.0.1:' + server.address().port + '/' + version + '/index.html',
      {waitUntil: 'domcontentloaded'})
    if (launch) await page.tap('#start')
    await page.waitForFunction(play => (!play || window.scoreStart) &&
      performance.getEntriesByType('resource').some(e => e.name.endsWith('.m4a')), launch)
    const times = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource')
      const swift = resources.find(e => e.name.includes('/swift-v2-'))
      const bgm = resources.filter(e => e.name.endsWith('.m4a'))
      return [swift.startTime, swift.responseEnd, bgm[0].startTime, bgm[0].responseEnd,
        window.launch, window.scoreStart, bgm.length].map(n => n && Math.round(n))
    })
    const [modelReq, modelEnd, musicReq, musicEnd, click, play, count] = times
    console.log(JSON.stringify({launch, run, version, modelReq, modelEnd, musicReq, musicEnd, click, play, count}))
    assert.equal(count, 1)
    if (version === 'new') assert(launch ? musicReq < modelEnd : musicReq >= modelEnd)
    await page.close()
  }
} finally {
  clearInterval(interval)
  server.close()
  await browser.close()
}
