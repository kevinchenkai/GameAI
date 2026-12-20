// 用法：npm run sim:replay -- <回放.json> [--until <tick>] [--events] [--analyze] [--json]
// --analyze：主动拆核统计；--json：把统计结果以 JSON 输出（便于汇总多名试玩者）。
// 在 Node 中重放浏览器或机器人录制的回放，逐 60 tick 比对状态哈希与最终结果。不一致时以非零状态退出。
import { readFileSync } from 'node:fs'
import { HASH_INTERVAL, type Replay, type SimEvent } from '../../src/contract'
import { ReplayFormatError, runReplay } from '../../src/sim'
import { analyzeReplay, formatEngagements } from './analyze'
import { countEvents, fmtTime, parseArgs } from './common'

const { flags, positional } = parseArgs(process.argv.slice(2))
const file = positional[0]
if (!file) {
  console.error('用法：npm run sim:replay -- <回放.json> [--until <tick>] [--events]')
  process.exit(2)
}

const replay = JSON.parse(readFileSync(file, 'utf8')) as Replay & { diagnostics?: unknown }
const untilTick = typeof flags.until === 'string' ? Number(flags.until) : undefined
if (flags.until !== undefined && (!Number.isSafeInteger(untilTick) || untilTick! < 0)) {
  console.error('--until 需要非负整数 tick')
  process.exit(2)
}
const events: SimEvent[] = []
let result: ReturnType<typeof runReplay>
try {
  result = runReplay(replay, {
    untilTick,
    onStep: (sim) => {
      sim.drainEvents(events)
    },
  })
} catch (e) {
  if (!(e instanceof ReplayFormatError)) throw e
  console.error(`✗ 回放格式错误：${e.message}`)
  process.exit(1)
}
const s = result.sim.snapshot

const complete = s.tick === replay.ticks
const checkedHashes = Math.floor(s.tick / HASH_INTERVAL)
if (flags.json) {
  // A partial run never verifies the final result or later engagements.
  console.log(
    JSON.stringify({
      file,
      pilot: replay.meta?.pilot ?? null,
      ok: result.ok,
      tick: s.tick,
      checkedHashes,
      mismatches: result.mismatches,
      errors: result.errors,
      warnings: result.warnings,
      finalOk: complete ? result.finalOk : null,
      stats: s.result,
      engagements: complete && result.ok ? analyzeReplay(replay) : null,
      diagnostics: replay.diagnostics,
      events: flags.events ? countEvents(events) : undefined,
    }),
  )
  process.exit(result.ok ? 0 : 1)
}
console.log(`回放 ${file}`)
console.log(
  `  关卡 ${replay.init.levelId}  种子 ${replay.init.seed}  录入 ${replay.ticks} tick  ${replay.meta?.pilot ?? ''} ${replay.meta?.device ?? ''}`,
)
for (const w of result.warnings) console.log(`  ⚠ ${w}`)
console.log(
  `  重放到 ${fmtTime(s.tick)}，状态 ${s.status}，得分 ${s.score}，拆核 ${s.coresBroken}，清弹 ${s.cancels}`,
)
if (s.result) console.log(`  结算 ${JSON.stringify(s.result)}`)
console.log(
  `  哈希比对 ${checkedHashes} 个，不一致 ${result.mismatches.length} 个；最终结果 ${!complete ? '未校验' : result.finalOk ? '一致' : '不一致'}`,
)
for (const m of result.mismatches.slice(0, 5))
  console.log(`   tick ${m.tick}: 期望 ${m.expected} 实际 ${m.actual}`)
for (const err of result.errors) console.log(`   ${err}`)
if (flags.analyze && complete && result.ok)
  console.log('主动拆核统计\n' + formatEngagements(analyzeReplay(replay)))
if (replay.diagnostics) console.log('  设备实测（独立于哈希） ' + JSON.stringify(replay.diagnostics))
if (flags.events) console.log(`  事件计数 ${JSON.stringify(countEvents(events))}`)
console.log(result.ok ? (complete ? '✓ 复现一致' : '✓ 已检查前缀一致') : '✗ 复现失败')
process.exit(result.ok ? 0 : 1)
