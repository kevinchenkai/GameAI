import './pack.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { rolldown } from 'rolldown'
import { catalog } from '../source/iii/fx/catalog.mjs'

const read = (path) => readFileSync(path, 'utf8')
mkdirSync('dist', { recursive: true })
await import('./export-markers.mjs')

async function bundle(input, format) {
  const viewer = format === 'iife'
  const build = await rolldown({ input, external: viewer ? [] : ['three'] })
  try {
    const { output } = await build.generate({ format, codeSplitting: false, minify: viewer })
    if (output.length !== 1) throw new Error('Expected a single output for ' + input)
    return output[0].code
  } finally {
    await build.close()
  }
}

const cards = catalog
  .map(({ id, title, index }) => {
    const jpeg = readFileSync('source/iii/stills/' + id + '.jpg', 'base64')
    return `<button data-id="${id}" aria-label="Play ${title}">
    <img alt="" src="data:image/jpeg;base64,${jpeg}"><kbd>${index + 1}</kbd><b>${title}</b>
  </button>`
  })
  .join('')
const parts = {
  switcher: read('source/collection.css'),
  styleII: read('source/style.css'),
  viewerII: read('source/template.html'),
  styleIII: read('source/iii/style.css'),
  viewerIII: read('source/iii/template.html').replace('{{cards}}', () => cards),
  licenses: ['LICENSE', 'docs/Three-LICENSE.txt'].map(read).join('\n'),
  script: (await bundle('source/index.mjs', 'iife')).replaceAll('</script', '<\\/script')
}

function write(path, contents) {
  writeFileSync('dist/' + path, contents)
  console.log(path, Buffer.byteLength(contents), 'bytes')
}
write(
  'index.html',
  read('source/index.html').replace(/{{(\w+)}}/g, (_, name) => parts[name])
)
write('afterstrike-ii.mjs', await bundle('source/fx/kit.mjs', 'esm'))
write('afterstrike-iii.mjs', await bundle('source/iii/fx/kit.mjs', 'esm'))
