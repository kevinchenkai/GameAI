import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { startRun, type Capture } from './artifacts'

// Own only this check's browser and temporary Vite server, including on cache I/O failures.
export async function startSession(label: string, mode: Capture) {
  const run = startRun(label, mode)
  const server = await createServer({
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
  })
  try {
    await server.listen()
    const browser = await chromium.launch({ channel: 'chrome', headless: true })
    return {
      run,
      browser,
      base: server.resolvedUrls!.local[0],
      async close(passed: boolean) {
        try {
          run.finish(passed)
        } finally {
          await Promise.all([browser.close(), server.close()])
        }
      },
    }
  } catch (error) {
    await server.close()
    run.finish(false)
    throw error
  }
}
