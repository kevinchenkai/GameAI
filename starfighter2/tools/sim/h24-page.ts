// H2.4 尾声触发的页面级复核（Claude Opus 5.6）。真实 h2.html + Chrome，只在内存里给 main.ts、scenery.ts 加读数，不改源码、不写 dist。
//   npx tsx tools/sim/h24-page.ts [ice|corona|flow]   不带参数时全部运行，每份录像一个页面，同时最多 6 个
// 口径：回放事件里的旗舰 kill 拍由模拟单独算出，页面里的 defeatedAt、release 必须与它一致。
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { createServer, type Plugin } from 'vite'
import type { InputIntent, Replay, SimEvent, StageId } from '../../src/contract'
import { sampleStage } from '../../src/h1/stage-sample'
import { createSim, runReplay } from '../../src/sim'
import { fingerprint } from './h2-review'
import { RELEASE, tape, tapes, viewprint } from './h24-review'

interface Env { t: number; defeatedAt?: number; release: number; menu: boolean }
type Win = typeof globalThis & { __env?: Env; __sf2: { tick: number; at?: number; watching: boolean }; __tape?: InputIntent[] }

function must(code: string, from: string, to: string) { if (code.split(from).length !== 2) throw Error('源码已变，读数点失效：' + from); return code.replace(from, to) }
const probe: Plugin = {
  name: 'h24-probe', enforce: 'pre',
  transform(code, file) {
    if (file.endsWith('/src/h1/scenery.ts')) return must(code, 'uniforms.release.value = release\n', 'uniforms.release.value = release\n    ;(globalThis as any).__env = { t, defeatedAt, release, menu }\n')
    if (!file.endsWith('/src/h1/main.ts')) return
    // 现场操作改由 __tape 供给，才能在页面里真实打完一局。
    return must(code, 'step(controls.read(flight.sim.tuning))', 'step((globalThis as any).__tape?.[flight.sim.snapshot.tick] ?? controls.read(flight.sim.tuning))')
      + '\nObject.defineProperty(globalThis, "__sf2", { get: () => ({ tick: flight.sim.snapshot.tick, at: defeatedAt, watching: flight.watching }) })\n'
  },
}

const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x / RELEASE)); return k * k * (3 - 2 * k) }
let checks = 0
const bad: string[] = []
function expect(name: string, got: unknown, want: unknown) { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${name}：得到 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`) }
const state = (page: Page) => page.evaluate(() => new Promise<{ env?: Env; sf: Win['__sf2'] }>(done => requestAnimationFrame(() => requestAnimationFrame(() => { const w = globalThis as Win; done({ env: w.__env, sf: w.__sf2 }) }))))
async function verify(page: Page, name: string, kill: number | undefined) {
  const { env, sf } = await state(page), at = kill !== undefined && sf.tick >= kill ? kill : undefined
  expect(`${name} t${sf.tick} defeatedAt`, sf.at, at)
  expect(`${name} t${sf.tick} 场景`, [env?.defeatedAt, Math.round((env?.release ?? -1) * 1e6)], [at, Math.round((at === undefined ? 0 : smooth(env!.t - at)) * 1e6)])
  return sf.tick
}
async function seek(page: Page, t: number) {
  await page.locator('#seek').evaluate((e, v) => { (e as HTMLInputElement).value = String(v); e.dispatchEvent(new Event('change')) }, t)
}
async function load(page: Page, file: Replay) {
  await page.locator('#file').setInputFiles({ name: 'f.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await page.waitForFunction(() => !(document.querySelector('#hud') as HTMLElement).hidden)
  await page.click('#pause')
}
const ready = (page: Page) => page.waitForSelector('#space[data-scenery=ready]')

async function stage(page: Page, base: string, id: StageId, [name, t]: ReturnType<typeof tapes>[number]) {
  await page.goto(`${base}h2.html?lang=zh&level=${id}`); await ready(page)
  await load(page, t.file)
  const k = t.kill ?? t.cores[0] ?? Math.min(9500, t.end - 10), jumps = [k - 1, k, k + 1, k + 162, k + RELEASE, 10559, 10560, t.end, k - 1, 5000, k].filter(v => v > 0 && v <= t.end)
  for (const j of jumps) { await seek(page, j); await verify(page, `${id} ${name} 跳转`, t.kill) }
  // 击毁前一拍接管，不给操作：是否击毁由新局自己的事件决定。
  for (const from of [k - 1, k + 10].filter(v => v < t.end)) {
    await seek(page, from); await page.click('#resume')
    await page.waitForFunction(v => (globalThis as Win).__sf2.tick >= v, Math.min(t.end, from + 12))
    if (await page.locator('#pause').isVisible()) await page.click('#pause')
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#save')]), chunks: Buffer[] = []
    for await (const c of await d.createReadStream()) chunks.push(c as Buffer)
    const out = JSON.parse(Buffer.concat(chunks).toString()) as Replay, own = runReplay(out), ev: SimEvent[] = []
    own.sim.drainEvents(ev)
    const sim = createSim(own.sim.init); for (const i of own.inputs) sim.step(i); sim.drainEvents(ev)
    await verify(page, `${id} ${name} t${from} 接管`, ev.find(e => e.t === 'kill' && e.kind === 'gunship')?.tick)
    expect(`${id} ${name} 接管文件`, [own.ok, out.sim], [true, 'h2.3'])
    await page.click('#back'); await verifyMenu(page, `${id} ${name} 返回机库`)
    await load(page, t.file)
  }
  // 击毁之后重开：必须清空。
  await seek(page, Math.min(t.end, k + 200))
  const again = await page.locator('#retry').isVisible() ? '#retry' : '#resume'
  await page.click(again); await page.waitForFunction(() => { const s = (globalThis as Win).__sf2; return s.tick > 3 && s.tick < 2000 }); await page.click('#pause')
  await verify(page, `${id} ${name} 重开`, undefined)
  await page.click('#back')
  console.log(`${id} ${name}：${t.status} t${t.end}，旗舰 ${t.kill ? `t${t.kill} ${t.by}` : '未击毁'}${t.cores.length ? `，拆核 t${t.cores.join('/')}` : ''}`)
}
async function verifyMenu(page: Page, name: string) { const { env } = await state(page); expect(name, [env?.menu, env?.defeatedAt, env?.release], [true, undefined, 0]) }

/** 现场打完冰关，点“下一关”进日冕；加快帧时间，每帧推进 5 拍。 */
async function flow(page: Page, base: string) {
  await page.addInitScript(() => { let fake = 0; const real = globalThis.requestAnimationFrame.bind(globalThis); globalThis.requestAnimationFrame = cb => real(() => cb((globalThis as Win).__tape ? (fake = Math.max(fake, performance.now()) + 1000 / 12) : performance.now())) })
  const ice = runReplay(sampleStage('ice').replay), kill = tape(ice.sim.init, t => ice.inputs[t - 1]).kill!
  await page.goto(`${base}h2.html?lang=zh&level=ice`); await ready(page)
  await page.evaluate(l => { (globalThis as Win).__tape = l }, ice.inputs)
  await page.click('#launch')
  await page.waitForFunction(v => (globalThis as Win).__sf2.tick > v, kill - 200, { timeout: 90000 })
  const seen = new Set<string>()
  while ((await state(page)).sf.tick < 10800) { const { sf, env } = await state(page); if (env && env.t <= sf.tick) { const want = sf.tick >= kill ? kill : undefined; expect(`现场 t${sf.tick}`, sf.at, want); seen.add(want ? '后' : '前') } }
  expect('现场前后都取到', seen.size, 2)
  await verify(page, '现场终局', kill)
  expect('下一关按钮', await page.locator('#resume').textContent(), '下一关')
  await page.evaluate(() => { delete (globalThis as Win).__tape })
  await page.click('#resume'); await ready(page)
  await page.waitForFunction(() => (globalThis as Win).__sf2.tick < 5000 && (globalThis as Win).__sf2.tick > 5); await page.click('#pause')
  await verify(page, '切到日冕', undefined)
  // 场景资源晚到：击毁之后才加载完，应直接接上当时的进度。
  const t = tapes('corona')[0][1]
  let open = () => {}
  const gate = new Promise<void>(r => { open = r })
  await page.route('**/heliostat*', async r => { if (r.request().resourceType() === 'fetch') await gate; await r.continue() })
  await page.goto(`${base}h2.html?lang=zh&level=corona`); await load(page, t.file); await seek(page, t.kill! + 150)
  expect('晚到前', await page.getAttribute('#space', 'data-scenery'), 'loading')
  open(); await ready(page); await verify(page, '资源晚到', t.kill)
  // 旧场景与资源失败：没有尾声，但不能报错。
  await page.route('**/rift-v1*', r => r.request().resourceType() === 'fetch' ? r.abort() : r.continue())
  await page.goto(`${base}h2.html?lang=zh&level=ice&sample=1&at=9700`); await page.waitForSelector('#space[data-scenery=fallback]')
  expect('失败回退 tick', (await state(page)).sf.at, kill)
  await page.unroute('**/rift-v1*'); await page.goto(`${base}h2.html?lang=zh&level=ice&sample=1&at=9700&scenery=legacy`)
  expect('旧场景', [await page.getAttribute('#space', 'data-scenery'), (await state(page)).sf.at], ['off', kill])
  console.log(`流程：现场击毁 t${kill}、下一关、资源晚到、失败回退、旧场景`)
}

const only = process.argv[2], cache = await mkdtemp(join(tmpdir(), 'h24-vite-')), mark = `${fingerprint()} 表现层 ${viewprint()}`
console.log(`模拟指纹 ${mark}`)
const server = await createServer({ configFile: false, root: new URL('../../', import.meta.url).pathname, base: './', cacheDir: cache, plugins: [probe], logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } })
await server.listen()
const base = server.resolvedUrls!.local[0], browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
try {
  const errors: string[] = []
  const jobs: Array<(page: Page) => Promise<void>> = []
  if (!only || only === 'flow') jobs.push(page => flow(page, base))
  for (const id of ['ice', 'corona'] as const) if (!only || only === id) for (const t of tapes(id)) jobs.push(page => stage(page, base, id, t))
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const page = await (await browser.newContext({ viewport: { width: 320, height: 568 } })).newPage()
      page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message))
      await job(page); await page.close()
    }
  }))
  expect('页面报错', errors, [])
} finally { await browser.close(); await server.close(); await rm(cache, { recursive: true, force: true }) }
console.log(`共检查 ${checks} 项，不符 ${bad.length}${bad.map(b => '\n  ' + b).join('')}`)
if (`${fingerprint()} 表现层 ${viewprint()}` !== mark) console.log('⚠ 运行期间源码有改动，这次结果作废')
if (bad.length) process.exitCode = 1
