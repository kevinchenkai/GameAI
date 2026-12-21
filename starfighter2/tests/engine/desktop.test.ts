import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { DRAG_UNIT } from '../../src/contract'
import { Flight, verifyReplay } from '../../src/engine/session'
import { Controls } from '../../src/input/controls'
import { DesktopFeedback } from '../../src/ui/desktop'

afterEach(() => {
  vi.unstubAllGlobals()
})

function pilot() {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('HTMLButtonElement', class {})
  const field = Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn(),
    getBoundingClientRect: () => ({ width: 480, height: 720 }),
  })
  const controls = new Controls()
  controls.bind(field as unknown as HTMLElement, () => true)
  const key = (code: string, down = true, repeat = false) =>
    window.dispatchEvent(Object.assign(new Event(down ? 'keydown' : 'keyup'), { code, repeat }))
  const pointer = (name: string, pointerType = 'mouse') =>
    field.dispatchEvent(
      Object.assign(new Event(name), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        clientX: 30,
        clientY: 40,
        pointerType,
      }),
    )
  const flight = new Flight({ levelId: 'm0', seed: 1 })
  const read = () => controls.read(flight.sim.tuning)
  return { controls, key, pointer, flight, read }
}

it('halves keyboard motion while Shift is held, leaving recorded direction and pointer semantics intact', () => {
  const { controls, key, flight, read } = pilot()
  const { keySpeed, dragSensitivity } = flight.sim.tuning
  const p = flight.sim.snapshot.player
  const x = p.x,
    y = p.y
  key('KeyD')
  key('ArrowUp')
  flight.step(read())
  key('ShiftLeft')
  for (let i = 0; i < 2; i++) {
    const input = read()
    expect(input).toMatchObject({
      axisX: 0,
      axisY: 0,
      dragDx: (DRAG_UNIT * keySpeed) / (2 * dragSensitivity),
      pointerDown: false,
    })
    flight.step(input)
  }
  expect(p.x).toBe(x + keySpeed * 2)
  expect(p.y).toBe(y - keySpeed * 2)
  key('ShiftLeft', false)
  expect(read()).toMatchObject({ axisX: 1, axisY: -1, dragDx: 0, dragDy: 0 })
  key('ShiftRight')
  controls.reset()
  expect(controls.precise).toBe(false)
  expect(read()).toMatchObject({ axisX: 0, axisY: 0, dragDx: 0, dragDy: 0 })
  expect(verifyReplay(flight.export()).inputs).toHaveLength(3)
})

it('suppresses only the release of a mouse drag that already fired with Space', () => {
  const { controls, key, pointer, read } = pilot()
  pointer('pointerdown')
  key('Space')
  expect(read().fire).toBe('key')
  controls.confirmKeyVolley()
  key('Space', true, true)
  expect(read().fire).toBeNull()
  pointer('pointerup')
  expect(read().fire).toBeNull()
  pointer('pointerdown')
  key('Space')
  expect(read().fire).toBe('key')
  pointer('pointerup')
  expect(read().fire).toBe('mouse')
  pointer('pointerdown', 'touch')
  controls.confirmKeyVolley()
  pointer('pointerup', 'touch')
  expect(read().fire).toBe('lift')
})

function fly(name: string) {
  const { replay, inputs } = verifyReplay(
    JSON.parse(readFileSync('tests/fixtures/replays/mac-01/' + name + '.json', 'utf8')),
  )
  const flight = new Flight(replay.init)
  const desk = new DesktopFeedback()
  const frames = inputs.map((input) => {
    flight.step(input)
    const s = flight.sim.snapshot
    desk.advance(s, flight.events, input)
    return { ...desk.describe(s), press: input.fire === 'key' }
  })
  expect(flight.export().final).toEqual(replay.final)
  return { at: (tick: number) => frames[tick - 1], presses: frames.filter((f) => f.press) }
}

it('distinguishes all 43 Mac presses, including same-tick acquisitions and partially damaged targets', () => {
  const { at, presses } = fly('keyboard')
  expect(presses).toHaveLength(43)
  expect(presses.filter((f) => f.prompt.includes('尚未锁定'))).toHaveLength(23)
  expect(presses.filter((f) => f.prompt.includes('已命中'))).toHaveLength(6)
  for (const tick of [495, 610, 3387]) expect(at(tick).prompt).toBe('齐射命中')
  expect(at(758).status).toBe('供能器还差 2 锁')
  expect(at(762).status).toContain('已命中')
  expect(at(771).status).toBe('供能器还差 1 锁')
  expect(at(908).state).toBe('ready')
  expect(at(1475).prompt).toContain('尚未锁定')
  expect(at(1476).status).toBe('炮台可击毁')
  expect(at(2223).status).toBe('可拆核清弹')
  expect(at(2270).status).toBe('拆核成功')
  expect(at(2330).prompt).toBe('')
})

it('shows grouped shots and automatic full lock without changing either recorded result', () => {
  expect(fly('simulated-grouped').at(1484).state).toBe('ready')
  expect(fly('simulated-four').at(2361).state).toBe('full')
})

it('does not promise two kills when only one of two targets is ready', () => {
  const s = {
    tick: 10,
    player: { lockTotal: 2, lockCap: 4 },
    entities: [
      { kind: 'mine', hp: 1, locks: 1, targetable: true },
      { kind: 'turret', hp: 2, locks: 1, targetable: true },
    ],
  } as const
  expect(new DesktopFeedback().describe(s).status).toBe('可击毁 1/2 个目标')
})
