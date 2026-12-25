import type { Replay, SimEvent, SimInit } from '../../src/contract'
import { createRecorder, createSim } from '../../src/sim'
import { botInit, type Bot } from './bots'

export interface BotRun {
  replay: Replay
  events: SimEvent[]
}

/** 用机器人跑完一局并录制回放。 */
export function runBot(bot: Bot, base: SimInit, maxTicks?: number): BotRun {
  const init = botInit(bot, base)
  const sim = createSim(init)
  const recorder = createRecorder(init, { pilot: `bot:${bot.name}`, note: bot.describe })
  const events: SimEvent[] = []
  bot.reset()
  for (let i = 0; i < (maxTicks ?? sim.snapshot.levelLength) && sim.snapshot.status === 'playing'; i++) {
    recorder.step(sim, bot.act(sim.snapshot))
    sim.drainEvents(events)
  }
  return { replay: recorder.finish(sim), events }
}

export function countEvents(events: readonly SimEvent[]) {
  const counts: Record<string, number> = {}
  for (const e of events) counts[e.t] = (counts[e.t] ?? 0) + 1
  return counts
}

export function parseArgs(argv: string[]) {
  const flags: Record<string, string | true> = {}
  const positional: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=')
      if (v !== undefined) flags[k] = v
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) flags[k] = argv[++i]
      else flags[k] = true
    } else positional.push(a)
  }
  return { flags, positional }
}

export const fmtTime = (tick: number) => (tick / 60).toFixed(2) + 's'
