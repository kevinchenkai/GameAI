import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeGamePages } from '../share.mjs'

test('both public game URLs expose the full preview before any scripts or styles', t => {
  const dir = mkdtempSync(join(tmpdir(), 'eat-everything-share-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const base = 'https://game.example/'
  writeGamePages(new URL('../src/index.html', import.meta.url), dir, base)
  for (const path of ['', 'play/']) {
    const html = readFileSync(join(dir, path, 'index.html'), 'utf8')
    const head = html.split(/<style|<script/)[0]
    const tags = Object.fromEntries([...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]+)"/g)].map(m => [m[1], m[2]]))
    assert.equal(tags['og:url'], base + path)
    assert.ok(tags['og:title'] && tags['og:description'] && tags['og:image:alt'])
    assert.equal(tags['twitter:card'], 'summary_large_image')
    assert.equal(tags['twitter:image'], tags['og:image'])
    const image = new URL(tags['og:image'])
    assert.equal(image.origin, new URL(base).origin)
    const png = readFileSync(join(dir, image.pathname))
    assert.equal(png.readUInt32BE(0), 0x89504e47)
    assert.equal(png.readUInt32BE(16), Number(tags['og:image:width']))
    assert.equal(png.readUInt32BE(20), Number(tags['og:image:height']))
  }
})
