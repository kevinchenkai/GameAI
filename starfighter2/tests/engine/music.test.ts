import { afterEach, expect, it, vi } from 'vitest'
import { BattleMusic } from '../../src/audio/music'
import type { SimEvent } from '../../src/contract'

afterEach(() => vi.unstubAllGlobals())

function rig() {
  const start = vi.fn(),
    stop = vi.fn(),
    target = vi.fn()
  const ctx = {
    destination: {},
    currentTime: 0,
    decodeAudioData: vi.fn(async () => ({ duration: 60 })),
    createBufferSource: () => ({ connect: vi.fn(), disconnect: vi.fn(), context: ctx, start, stop }),
    createGain: () => ({
      connect: vi.fn(),
      disconnect: vi.fn(),
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
        setTargetAtTime: target,
      },
    }),
  }
  const fetch = vi.fn(async () => new Response(new Uint8Array([1])))
  vi.stubGlobal('fetch', fetch)
  return {
    ctx: ctx as unknown as AudioContext,
    clock: ctx,
    start,
    stop,
    target,
    fetch,
    music: new BattleMusic(),
  }
}

it('waits for sound, decodes once, joins a late replay and stops immediately on pause', async () => {
  const { ctx, clock, start, stop, fetch, music } = rig()
  music.step(undefined, 1, [])
  music.enabled = false
  music.step(ctx, 2, [])
  expect(fetch).not.toHaveBeenCalled()
  music.enabled = true
  music.step(ctx, 3, [])
  music.step(ctx, 4, [])
  music.stop()
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  expect(start).not.toHaveBeenCalled()
  music.step(ctx, 2100, [])
  expect(start).toHaveBeenCalledWith(0, 35)
  music.step(ctx, 2101, [])
  expect(start).toHaveBeenCalledTimes(1)
  music.stop()
  expect(stop).toHaveBeenCalledTimes(1)
  clock.currentTime = 5
  music.step(ctx, 2103, [])
  expect(start).toHaveBeenLastCalledWith(5, 35.05)
  music.reset()
  music.step(ctx, 1, [])
  expect(start).toHaveBeenLastCalledWith(5, 1 / 60)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1)
})

it('ducks once for overlapping warnings, never for ordinary shots, and fades at level end', async () => {
  const { ctx, target, music, stop } = rig()
  music.step(ctx, 1, [])
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  music.step(ctx, 2, [{ t: 'spawn', kind: 'shot' } as SimEvent])
  expect(target).not.toHaveBeenCalled()
  music.step(ctx, 3, [{ t: 'flakSolid' }, { t: 'lockGained' }] as SimEvent[])
  expect(target.mock.calls).toEqual([
    [0.54, 0, 0.007],
    [1, 0.1, 0.06],
  ])
  music.stop(true)
  expect(stop).toHaveBeenCalledWith(0.29)
  expect(music.status).toBe('idle')
})

it('falls back to effects after a missing file and retries only after reset', async () => {
  const { ctx, fetch, music, start } = rig()
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }))
  music.step(ctx, 1, [])
  await vi.waitFor(() => expect(music.status).toBe('unavailable'))
  music.step(ctx, 2, [])
  expect(start).not.toHaveBeenCalled()
  expect(fetch).toHaveBeenCalledTimes(1)
  music.reset()
  music.step(ctx, 3, [])
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  music.step(ctx, 4, [])
  expect(start).toHaveBeenCalledOnce()
})

it('shares one compressed prefetch and waits for an unlocked context before decoding', async () => {
  const { music, ctx, fetch, start } = rig()
  music.enabled = false
  music.prefetch()
  expect(fetch).not.toHaveBeenCalled()
  music.enabled = true
  music.prefetch()
  music.prefetch()
  music.step(undefined, 2, [])
  expect(ctx.decodeAudioData).not.toHaveBeenCalled()
  expect(music.status).toBe('idle')
  music.step(ctx, 10, [])
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  music.step(ctx, 12, [])
  expect(fetch).toHaveBeenCalledOnce()
  expect(start).toHaveBeenCalledWith(0, 0.2)
  expect(music.report()).toEqual({ starts: 1, startTicks: [12], failures: 0, resyncs: 0 })
})

it('recovers from speculative download failure and reuses decoded audio across ten restarts', async () => {
  const { music, ctx, fetch, clock } = rig()
  fetch.mockRejectedValueOnce(new Error('offline'))
  music.prefetch()
  await new Promise((resolve) => setTimeout(resolve, 0))
  music.step(ctx, 1, [])
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  for (let game = 0; game < 10; game++) {
    music.reset()
    music.step(ctx, 1, [])
    expect(music.report().starts).toBe(1)
    clock.currentTime += 2
    music.step(ctx, 2, [])
    expect(music.report()).toMatchObject({ starts: 2, startTicks: [1, 2], resyncs: 1 })
    music.step(undefined, 3, [])
    expect(music.status).toBe('idle')
    music.step(ctx, 4, [])
    expect(music.startTick).toBe(1)
    music.stop(true)
  }
  expect(ctx.decodeAudioData).toHaveBeenCalledOnce()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('retires only the current natural ending and never retriggers its last few ticks', async () => {
  const { ctx, music, start } = rig()
  const sources: AudioBufferSourceNode[] = []
  const create = ctx.createBufferSource.bind(ctx)
  ctx.createBufferSource = () => {
    const source = create()
    sources.push(source)
    return source
  }
  music.step(ctx, 3590, [])
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  music.step(ctx, 3591, [])
  music.stop(true)
  music.step(ctx, 3592, [])
  sources[0].onended!.call(sources[0], new Event('ended'))
  expect(music.status).toBe('playing')
  sources[1].onended!.call(sources[1], new Event('ended'))
  expect(music.status).toBe('idle')
  for (let tick = 3593; tick <= 3600; tick++) music.step(ctx, tick, [])
  expect(start).toHaveBeenCalledTimes(2)
  music.reset()
  music.step(ctx, 1, [])
  expect(music.status).toBe('playing')
  expect(start).toHaveBeenCalledTimes(3)
})

it('keeps one voice across both minute boundaries and seeks to the absolute position in M1', async () => {
  const { ctx, music, start, clock } = rig()
  const sources: AudioBufferSourceNode[] = []
  const create = ctx.createBufferSource.bind(ctx)
  ctx.createBufferSource = () => {
    const source = create()
    sources.push(source)
    return source
  }
  music.select('m1b')
  clock.decodeAudioData.mockResolvedValue({ duration: 180 })
  music.step(ctx, 1, [], 10800)
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  music.step(ctx, 3540, [], 10800)
  expect(sources[0]).toMatchObject({ loop: false })
  clock.currentTime = 2
  music.step(ctx, 3660, [], 10800)
  clock.currentTime = 62
  music.step(ctx, 7260, [], 10800)
  expect(start).toHaveBeenCalledOnce()
  music.stop()
  music.step(ctx, 9720, [], 10800)
  expect(start).toHaveBeenLastCalledWith(62, 162)
  expect(music.report().resyncs).toBe(0)
})

it('starts decoding on unlock, never starts a voice before the first simulation tick', async () => {
  const { ctx, music, fetch, start } = rig()
  music.prefetch()
  music.warm(ctx)
  music.warm(ctx)
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1)
  expect(start).not.toHaveBeenCalled()
  music.step(ctx, 1, [])
  expect(start).toHaveBeenCalledWith(0, 1 / 60)
  expect(music.startTick).toBe(1)
})

it('requests only the selected stage, cancels old fetches and reuses a score across M1 versions', async () => {
  const { ctx, music, clock, fetch, stop } = rig()
  clock.decodeAudioData.mockResolvedValue({ duration: 180 })
  for (const [id, score] of [['m1b', 'ring'], ['m1', 'ring'], ['ice', 'rift'], ['corona', 'corona']] as const) {
    music.select(id)
    expect(music.trackId).toBe('sf2-' + score)
    music.prefetch()
    music.step(ctx, 60, [], 10800)
    await vi.waitFor(() => expect(music.status).not.toBe('loading'))
    music.step(ctx, 60, [], 10800)
    expect(music.status).toBe('playing')
  }
  expect(stop).toHaveBeenCalledTimes(2)
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(clock.decodeAudioData).toHaveBeenCalledTimes(3)
  const requests = vi.mocked(globalThis.fetch).mock.calls
  expect(requests.map(([, init]) => init!.signal!.aborted)).toEqual([true, true, false])
  expect(requests.map(([url]) => String(url).split('/').pop()?.split('?')[0]))
    .toEqual(['sf2-ring.mp3', 'sf2-rift.mp3', 'sf2-corona.mp3'])
})

it('does not let an abandoned decode overwrite the next mission or mark it unavailable', async () => {
  const { ctx, music, clock, start } = rig()
  let finish!: (data: { duration: number }) => void
  clock.decodeAudioData.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    .mockResolvedValue({ duration: 180 })
  music.select('ice')
  music.warm(ctx)
  await vi.waitFor(() => expect(finish).toBeDefined())
  music.select('corona')
  music.warm(ctx)
  await vi.waitFor(() => expect(music.status).toBe('idle'))
  music.step(ctx, 9900, [], 10800)
  finish({ duration: 60 })
  await Promise.resolve()
  expect(music.status).toBe('playing')
  expect(music.report().failures).toBe(0)
  expect(start).toHaveBeenCalledWith(0, 165)
})

it('rejects an incomplete stage track instead of looping or replaying a previous cue', async () => {
  const { ctx, music, start } = rig()
  music.select('ice')
  music.step(ctx, 1, [], 10800)
  await vi.waitFor(() => expect(music.status).toBe('unavailable'))
  expect(start).not.toHaveBeenCalled()
})
