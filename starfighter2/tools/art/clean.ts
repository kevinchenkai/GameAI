import { basename } from 'node:path'
import { cleanup, inventory, plan, root, size } from './artifacts'

const [command, ...flags] = process.argv.slice(2)
const all = flags.includes('--all-generated')
const expired = flags.includes('--expired')
const dry = flags.includes('--dry-run') || !(all || expired)
if (
  !['usage', 'clean'].includes(command) ||
  (command === 'usage' && flags.length) ||
  (all && expired) ||
  flags.some((flag) => !['--dry-run', '--expired', '--all-generated'].includes(flag))
) {
  throw Error('Use checks:usage or checks:clean -- [--dry-run] [--expired | --all-generated]')
}
const runs = inventory()
const items = plan(runs, all)
console.log(root)
for (const { run, action, reason, reclaim } of items) {
  console.log(
    basename(run.dir),
    run.status,
    run.mode,
    size(run.bytes),
    run.protected ? '(' + run.protected + ' untracked entries protected)' : '',
    action,
    reason,
    reclaim ? size(reclaim) : '',
  )
}
const sum = () => inventory().reduce((n, run) => n + run.bytes, 0)
const before = runs.reduce((n, run) => n + run.bytes, 0)
console.log('Managed:', size(before), 'Eligible:', size(items.reduce((n, i) => n + i.reclaim, 0)))
if (command === 'clean') {
  if (dry) console.log('Dry run. No changes.')
  else {
    cleanup(items)
    console.log('Managed after cleanup:', size(sum()))
  }
}
