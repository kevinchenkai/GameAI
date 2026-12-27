import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: './',
  // Inline the same pre-paint locale and recovery logic, including offline WebViews.
  plugins: [{
    name: 'sf2-boot',
    transformIndexHtml(html) {
      const boot = readFileSync(new URL('./src/boot.js', import.meta.url), 'utf8')
      return html.replace('<!-- sf2-boot -->', () => '<script>' + boot + '</script>')
    },
  }],
  build: {
    rollupOptions: {
      input: mode === 'h1' ? 'h1.html' : mode === 'h2' ? 'h2.html' : undefined,
      output: {
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
          if (id.endsWith('/three/build/three.module.js')) return 'three-webgl'
        },
      },
    },
  },
  server: { port: 5174 },
}))
