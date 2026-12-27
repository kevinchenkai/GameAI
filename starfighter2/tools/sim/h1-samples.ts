import { H1, isH1 } from '../../src/sim'
import { sampleH1 } from '../../src/h1/sample'
const id = process.argv[2]
if (!isH1(id)) throw Error('Usage: npx tsx tools/sim/h1-samples.ts ' + Object.keys(H1).join('|'))
console.log(JSON.stringify(sampleH1(id).replay))
