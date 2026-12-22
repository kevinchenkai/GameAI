import { synth } from './synth.mjs'
import { describe } from './catalog.mjs'

const hz = 48000

function createWorker() {
  const program =
    'const generate=' +
    synth.toString() +
    `
 onmessage=({data})=>{
   const audio=generate(data,48000)
   postMessage(audio, audio.map(channel=>channel.buffer))
 }`
  const url = URL.createObjectURL(new Blob([program], { type: 'text/javascript' }))
  try {
    return new Worker(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function soundBank(context) {
  const sounds = new Map(),
    pending = [],
    voices = new Set()
  let worker,
    current,
    closed = false,
    disabled = false

  function next() {
    if (closed || current || !pending.length) return
    current = pending.shift()
    if (!disabled) {
      try {
        if (!worker) {
          worker = createWorker()
          worker.onmessage = ({ data }) => complete(data)
          worker.onerror = (event) => {
            event.preventDefault()
            worker?.terminate()
            worker = null
            disabled = true
            fallback()
          }
        }
        worker.postMessage(current.spec)
        return
      } catch {
        disabled = true
      }
    }
    fallback()
  }

  function fallback() {
    setTimeout(() => {
      if (closed) return
      try {
        complete(synth(current.spec, hz))
      } catch (error) {
        fail(error)
      }
    }, 0)
  }

  function fail(error) {
    if (!current) return
    sounds.delete(current.spec.id)
    current.reject(error)
    current = null
    next()
  }

  function complete(channels) {
    if (closed || !current) return
    current.channels = channels
    current.resolve()
    current = null
    if (!pending.length) {
      worker?.terminate()
      worker = null
    }
    next()
  }

  function prepare(id, first = false) {
    if (closed) throw Error('Sound bank disposed')
    const spec = describe(id)
    let item = sounds.get(spec.id)
    if (!item) {
      item = { spec }
      item.promise = new Promise((resolve, reject) => Object.assign(item, { resolve, reject }))
      sounds.set(spec.id, item)
      pending.push(item)
    }
    const i = pending.indexOf(item)
    if (first && i > 0) pending.unshift(...pending.splice(i, 1))
    next()
    return item.promise
  }

  function play(
    id,
    {
      offset = 0,
      rate = 1,
      volume = 0.82,
      destination = context.destination,
      when = context.currentTime
    } = {}
  ) {
    if (closed) throw Error('Sound bank disposed')
    const spec = describe(id)
    const item = sounds.get(spec.id)
    if (!item?.buffer && !item?.channels) throw Error('Await prepare(id) before playing a sound')
    if (
      !Number.isFinite(rate) ||
      rate <= 0 ||
      !Number.isFinite(offset) ||
      offset < 0 ||
      offset >= spec.duration
    )
      throw RangeError('Invalid sound time or rate')
    if (!item.buffer) {
      const channels = item.channels
      item.buffer = context.createBuffer(2, channels[0].length, hz)
      channels.forEach((channel, c) => item.buffer.copyToChannel(channel, c))
      item.channels = null
    }
    const source = context.createBufferSource(),
      node = context.createGain()
    source.buffer = item.buffer
    source.playbackRate.value = rate
    source.connect(node).connect(destination)
    const start = Math.max(context.currentTime, when),
      duration = (spec.duration - offset) / rate
    const end = start + duration,
      level = volume * spec.volume
    const gain = node.gain
    gain.setValueAtTime(0, start)
    gain.linearRampToValueAtTime(level, start + Math.min(0.006, duration * 0.25))
    gain.setValueAtTime(level, end - Math.min(0.142 / rate, duration * 0.55))
    gain.linearRampToValueAtTime(0, end)
    let stopping = false
    const handle = {
      start,
      stop() {
        if (stopping || !voices.has(handle)) return
        stopping = true
        const t = context.currentTime
        if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t)
        else {
          const v = gain.value
          gain.cancelScheduledValues(t)
          gain.setValueAtTime(v, t)
        }
        gain.linearRampToValueAtTime(0, t + 0.014)
        source.stop(t + 0.015)
      }
    }
    voices.add(handle)
    source.onended = () => {
      source.disconnect()
      node.disconnect()
      voices.delete(handle)
    }
    source.start(start, offset)
    source.stop(end + 0.003)
    return handle
  }

  function dispose() {
    if (closed) return
    closed = true
    for (const voice of voices) voice.stop()
    worker?.terminate()
    for (const item of sounds.values())
      if (!item.channels && !item.buffer) item.reject(new Error('Sound bank disposed'))
    sounds.clear()
    pending.length = 0
    current = null
  }
  return {
    prepare,
    play,
    dispose,
    ready(id) {
      const item = sounds.get(describe(id).id)
      return Boolean(item?.buffer || item?.channels)
    }
  }
}
