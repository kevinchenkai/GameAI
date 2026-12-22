import { catalog } from './catalog.mjs'
import { kit } from './core.mjs'
import { silk } from './silk.mjs'
import { rail } from './rail.mjs'
import { paper } from './paper.mjs'
import { fault } from './fault.mjs'
import { thorns } from './thorn.mjs'
import { manta } from './manta.mjs'

export { catalog }

const attacks = {
  'silk-reaver': silk,
  'choir-rail': rail,
  'paper-tempest': paper,
  'fault-engine': fault,
  'thorn-rush': thorns,
  'star-manta': manta
}

export function createAttack(id, options = {}) {
  const spec = catalog.find((effect) => effect.id === id)
  if (!spec) throw new RangeError('Unknown attack ' + id)
  const fx = kit(id, options, spec)
  attacks[id](fx)
  return fx.seek(0)
}
