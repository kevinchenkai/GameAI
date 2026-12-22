import { kit } from './core.mjs'
import { describe } from './catalog.mjs'
import { razor } from './razor.mjs'
import { slip } from './slip.mjs'
import { split } from './split.mjs'
import { afterbell } from './afterbell.mjs'
import { crown } from './crown.mjs'
export { catalog } from './catalog.mjs'
const builders = [crown, razor, slip, split, afterbell]
export function createAttack(id, options = {}) {
  const spec = describe(id)
  const fx = kit(spec, options)
  builders[spec.index](fx)
  fx.markers.sort((a, b) => a.time - b.time)
  return fx.seek(0)
}
