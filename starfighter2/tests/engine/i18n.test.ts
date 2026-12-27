import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, expect, it } from 'vitest'
import { PROMPTS } from '../../src/sim'
import { DesktopFeedback } from '../../src/ui/desktop'
import { COPY, setLang, t, teachingPrompt, type CopyKey } from '../../src/ui/i18n'

const entries = Object.entries(COPY) as [CopyKey, readonly [string, string]][]
const han = /[\u3400-\u9fff\uff00-\uffef、。]/
afterEach(() => setLang('zh'))

it('has both languages with the same values for every entry', () => {
  const slots = (text: string) => [...new Set([...text.matchAll(/\{(\d)\}/g)].map((m) => m[1]))].sort()
  for (const [key, [zh, en]] of entries) {
    expect(zh.trim() && en.trim(), key).toBeTruthy()
    expect(en, key).not.toMatch(han)
    expect(slots(en), key).toEqual(slots(zh))
    expect(zh, key).not.toMatch(/\{\ds\}/)
  }
})

it('leaves no Chinese copy outside the dictionary and names only existing entries in the markup', () => {
  const files = ['src/main.ts', ...['src/ui', 'src/render'].flatMap((d) => readdirSync(d).map((f) => d + '/' + f))]
  for (const file of files) {
    if (file.endsWith('i18n.ts')) continue
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*/g, '')
    expect(code, file).not.toMatch(/['"`][^'"`\n]*[\u3400-\u9fff]/)
  }
  const html = readFileSync('index.html', 'utf8')
  const used = [...html.matchAll(/data-t(?:-label|-title)?="([^"]+)"/g)].map((m) => m[1])
  expect(used.length).toBeGreaterThan(45)
  for (const key of used) expect(COPY).toHaveProperty([key])
  // Every Chinese text node or attribute must be replaceable.
  for (const [, tag, text] of html.matchAll(/<(\w+[^<>]*)>\s*([^<>]*[\u3400-\u9fff][^<>]*)</g))
    if (!tag.startsWith('title')) expect(tag, text).toContain('data-t=')
})

it('maps every teaching prompt for both touch and desktop without changing simulation copy', () => {
  for (const [id, prompt] of Object.entries(PROMPTS)) {
    expect(teachingPrompt(id, true), id).toBe(prompt.touch)
    expect(teachingPrompt(id, false), id).toBe(prompt.desktop)
  }
  setLang('en')
  expect(teachingPrompt('lift-to-fire', true)).toBe('Lift to fire salvo')
  expect(teachingPrompt('lift-to-fire', false)).toBe('Release or press Space to fire salvo')
  expect(teachingPrompt('lock-core', false)).toBe(teachingPrompt('lock-core', true))
})

it('leaves unknown teaching IDs to the normal HUD prompt', () => {
  expect(teachingPrompt('new-prompt', true)).toBeUndefined()
  expect(teachingPrompt('new-prompt', false)).toBeUndefined()
})

it('fits the fixed tags beside the sight and the 320 px prompt line', () => {
  // 14 px bold monospace is about 8.4 px per letter. The box is 112 px for a combo, otherwise 96.
  setLang('en')
  for (const gain of [450, 800, 1000]) expect(t('combo', gain).length * 8.43).toBeLessThan(112 - 12)
  for (const tag of [t('fullLock'), t('breakCore'), t('toClear', 24)]) expect(tag.length * 8.43).toBeLessThan(96 - 6)
  for (const key of ['iceFourth', 'hollow', 'holdCombo', 'flagshipNear', 'coreApproach', 'coreFull', 'coreMore', 'coreReturn', 'coreParts', 'upgradeKills', 'breakTouch', 'turretCombo'] as const)
    expect(t(key, 12, 28, 45).length, key).toBeLessThanOrEqual(39)
})

it('switches language at once and handles English plurals', () => {
  const entity = { kind: 'core', hp: 3, locks: 2, targetable: true } as const
  const status = (locks: number) =>
    new DesktopFeedback().describe({
      tick: 0,
      player: { lockTotal: locks, lockCap: 4 },
      entities: [{ ...entity, locks }],
    }).prompt
  expect(status(2)).toBe('供能器还差 1 锁 · 持续瞄准')
  setLang('en')
  expect(status(2)).toBe('Core: 1 more lock · Keep aiming')
  expect(status(1)).toBe('Core: 2 more locks · Keep aiming')
})
