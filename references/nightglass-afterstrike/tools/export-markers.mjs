import { writeFileSync } from 'node:fs'
import { catalog, seconds } from '../source/fx/catalog.mjs'
import { catalog as collectionIII, createAttack } from '../source/iii/fx/index.mjs'

const attacks = catalog.map(({ id, title, hits }) => ({
  id,
  title,
  contacts: hits.map(({ at, x, z, radius, kind }, i) => ({
    frame: Math.round(at * 24),
    seconds: at,
    kind,
    position: [x, 0, z],
    radius,
    final: i === hits.length - 1
  }))
}))
writeFileSync(
  'dist/contacts.json',
  JSON.stringify({ upAxis: 'Y', space: 'attack-local', frameRate: 24, seconds, attacks }, null, 2) + '\n'
)

const stages = collectionIII.map(({ id, title, duration, rate }) => {
  const fx = createAttack(id)
  const contacts = fx.markers.map(({ time, kind, position, radius, waveSpeed }) => ({
    frame: Math.round(time * rate),
    seconds: time,
    kind,
    position: position.toArray(),
    radius,
    waveSpeed
  }))
  fx.dispose()
  return { id, title, seconds: duration, contacts }
})

writeFileSync(
  'dist/contacts-iii.json',
  JSON.stringify({ upAxis: 'Y', space: 'attack-local', frameRate: 24, attacks: stages }, null, 2) + '\n'
)
