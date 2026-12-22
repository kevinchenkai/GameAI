import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

function pack(folder) {
  const base = new URL('../source/' + folder + '/', import.meta.url)
  const directory = new URL('glsl/', base)
  const files = readdirSync(directory)
    .filter((file) => file.endsWith('.glsl'))
    .sort()
  const shaders = Object.fromEntries(
    files.map((file) => [file.slice(0, -5), readFileSync(new URL(file, directory), 'utf8')])
  )
  writeFileSync(
    new URL('shaders.mjs', base),
    'export default ' + JSON.stringify(shaders, null, 2) + '\n'
  )
}

for (const directory of ['', 'iii/']) {
  pack(directory + 'fx')
  if (existsSync(new URL('../source/' + directory + 'stage/', import.meta.url))) {
    pack(directory + 'stage')
  }
}
