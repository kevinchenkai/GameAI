// 用法：npm run sim:bot -- [--bot locker|shooter|idle|locker-greedy|all] [--level m0] [--seed 1] [--out dir] [--events] [--analyze]
//       npm run sim:bot -- --reach [--level m0] [--beam 24] [--decision 6] [--out dir]
// 每个机器人跑完一局，打印结算，并把回放经 JSON 往返后重放校验哈希。校验失败时以非零状态退出。
// --reach：束搜索证明存在全程不受伤的路线，并导出该路线回放；找不到路线时以非零状态退出。
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { LevelId, Replay } from '../../src/contract'
import { runReplay } from '../../src/sim'
import { analyzeReplay, formatEngagements } from './analyze'
import { BOTS } from './bots'
import { countEvents, fmtTime, parseArgs, runBot } from './common'
import { searchSafePath } from './reach'

const { flags } = parseArgs(process.argv.slice(2))
const level = (typeof flags.level === 'string' ? flags.level : 'm0') as LevelId
const seed = typeof flags.seed === 'string' ? Number(flags.seed) : 1

function save(replay: Replay, name: string) {
  if (typeof flags.out !== 'string') return
  mkdirSync(flags.out, { recursive: true })
  const file = join(flags.out, `${level}-${name}-s${seed}.json`)
  writeFileSync(file, JSON.stringify(replay))
  console.log(`  已保存 ${file}`)
}

if (flags.reach) {
  const beam = typeof flags.beam === 'string' ? Number(flags.beam) : undefined
  const decision = typeof flags.decision === 'string' ? Number(flags.decision) : undefined
  const r = searchSafePath({ seed, levelId: level }, { beam, decision })
  console.log(`\n[reach] ${level} 可达性搜索：${r.ok ? '找到全程无伤路线 ✓' : '未找到 ✗'}  展开 ${r.expanded} 分支，${(r.ms / 1000).toFixed(1)}s`)
  if (!r.ok) console.log(`  束在 ${fmtTime(r.failTick)} 全部受伤淘汰。请扩大 --beam 或人工复查该时刻的弹幕。`)
  console.log(`  最窄处 ${fmtTime(r.narrowest.tick)}，只剩 ${r.narrowest.alive} 个安全网格`)
  if (r.replay) {
    const check = runReplay(JSON.parse(JSON.stringify(r.replay)) as Replay)
    console.log(`  路线回放 ${r.replay.ticks} tick，受伤 ${r.replay.final.stats?.hitsTaken ?? '-'}，重放 ${check.ok ? '一致 ✓' : '不一致 ✗'}`)
    save(r.replay, 'reach')
    if (!check.ok) process.exit(1)
  }
  process.exit(r.ok ? 0 : 1)
}
const which = typeof flags.bot === 'string' ? flags.bot : 'all'
const names = which === 'all' ? Object.keys(BOTS) : which.split(',')
let failed = false

for (const name of names) {
  const make = BOTS[name]
  if (!make) {
    console.error(`未知机器人：${name}（可选：${Object.keys(BOTS).join(', ')}）`)
    process.exit(2)
  }
  const bot = make()
  const { replay, events } = runBot(bot, { seed, levelId: level })
  const check = runReplay(JSON.parse(JSON.stringify(replay)) as Replay)
  const st = replay.final.stats
  console.log(`\n[${name}] ${bot.describe}`)
  console.log(`  结果 ${replay.final.status} @ ${fmtTime(replay.final.tick)}  得分 ${st?.score ?? '-'}  拆核 ${st?.coresBroken ?? '-'}  清弹 ${st?.cancels ?? '-'}  击杀 ${st?.kills ?? '-'}  机体 ${st?.hullLeft ?? '-'}  受击 ${st?.hitsTaken ?? '-'}`)
  if (st) console.log(`  齐射来源 ${JSON.stringify(st.volleys)}`)
  console.log(`  回放 ${replay.ticks} tick，${replay.hashes.length} 个哈希，重放 ${check.ok ? '一致 ✓' : '不一致 ✗'}${check.warnings.length ? '  ' + check.warnings.join('; ') : ''}`)
  if (!check.ok) {
    failed = true
    console.log(`  首个不一致：${JSON.stringify(check.mismatches[0] ?? 'final')}`)
  }
  if (flags.events) {
    console.log(`  事件计数 ${JSON.stringify(countEvents(events))}`)
    for (const e of events) {
      if (e.t === 'volley') console.log(`   ${fmtTime(e.tick)} volley ${e.cause} ×${e.locks} → ${e.hits.map(h => h.kind + (h.locks > 1 ? '×' + h.locks : '')).join(', ')}`)
      else if (e.t === 'coreBreak' || e.t === 'playerHit') console.log(`   ${fmtTime(e.tick)} ${e.t}${e.t === 'playerHit' ? ' hull=' + e.hull : ''}`)
      else if (e.t === 'kill' && e.kind === 'gunship') console.log(`   ${fmtTime(e.tick)} kill gunship by ${e.by} +${e.score}`)
      else if (e.t === 'cancel') console.log(`   ${fmtTime(e.tick)} cancel ${e.shards} 弹 +${e.score}`)
    }
  }
  if (flags.analyze) console.log(formatEngagements(analyzeReplay(replay)))
  save(replay, name)
}

process.exit(failed ? 1 : 0)
