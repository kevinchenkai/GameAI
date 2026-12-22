// Standalone playback using the game renderer and real simulation. No save, timer HUD or unlocks.
import { Run, levels, biteDuration } from '../src/island.js'
import { makeWorld } from '../src/world.js'

const app = document.getElementById('app')
document.title = 'Building bites · Eat Everything'
app.innerHTML = `
  <style>
    nav { position:absolute; inset:auto 0 max(5vh,env(safe-area-inset-bottom)); display:flex;
          justify-content:center; gap:clamp(6px,1vw,14px); }
    nav button, #example { font:400 clamp(15px,4.5vmin,23px) Lucky,sans-serif;
        padding:.68em .72em .53em; border:3px solid #221843; border-radius:18px;
        background:#fff; box-shadow:0 4px #221843; }
    nav button:first-child {background:#ffda38}
    nav button[aria-pressed=true] {background:#b1ff45}
    #example { position:absolute; left:50%; top:max(4vh,env(safe-area-inset-top));
        transform:translateX(-50%); white-space:nowrap; }
  </style>
  <canvas id="stage" aria-label="Monster eating a building"></canvas>
  <div id="example"></div>
  <nav><button id="next">Next bite</button><button id="slow" aria-pressed="false">Slow motion</button>
  <button id="pauseBite">Pause</button></nav>`

const examples = [
  ['Donut shop', 'donutShop'],
  ['Tower', 'aqua'],
  ['Burger shop', 'burgerShop'],
  ['Pizza shop', 'pizzaShop'],
  ['Fries shop', 'friesShop'],
  ['Soda shop', 'sodaShop'],
]
async function preview() {
  await document.fonts.load('100px Lucky')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const stage = document.getElementById('stage')
  const world = makeWorld(stage, reduced)
  const pause = document.getElementById('pauseBite')
  const slow = document.getElementById('slow')
  let run, target, elapsed, index = 0, speed = 1, paused = reduced
  const look = { x: 0, y: 0 }
  function reset() {
    const [label, kind] = examples[index]
    document.getElementById('example').textContent = label
    run = new Run(847)
    target = run.items.find(it => it.kind === kind)
    const level = target.tier
    const radius = levels[level].size
    Object.assign(run, { x: -1.7, z: -1.7, r: radius, level, mass: levels[level].mass, t: 2 })
    run.items = run.items.filter(it => it !== target && (it.x < -11 || it.z > 9 || it.z < -16 || it.x > 13))
    target.x = 7.65
    target.z = -7.65
    run.items.push(target)
    world.reset()
    elapsed = 0
    stage.setAttribute('aria-label', 'Munch approaching the ' + label.toLowerCase())
    world.render(run, 0, 1, 1, look)
  }
  function next() {
    index = (index + 1) % examples.length
    reset()
  }
  function toggle() {
    paused = !paused
    pause.textContent = paused ? 'Play' : 'Pause'
  }
  if (paused) pause.textContent = 'Play'
  pause.onclick = toggle
  slow.onclick = () => {
    speed = speed === 1 ? 0.25 : 1
    slow.setAttribute('aria-pressed', speed !== 1)
  }
  document.getElementById('next').onclick = next
  window.addEventListener('resize', () => {
    world.resize()
    world.render(run, elapsed, 0, 1, look)
  })
  reset()
  let then = performance.now()
  function tick(now) {
    const dt = Math.min(0.055, (now - then) / 1000) * speed
    then = now
    if (!paused && !document.hidden) {
      elapsed += dt
      if (elapsed > 2.05) next()
      const move = elapsed > 0.42 && elapsed < (run.level === 4 ? 0.78 : 1.01)
      const steps = Math.ceil(dt * 100)
      for (let i = 0; i < steps; i++)
        run.step(dt / steps, move ? 1 : 0, move ? -0.63 : 0)
      for (const event of run.events) world.effect(run, event)
      run.events.length = 0
      world.render(run, elapsed, dt, 1, look)
      if (target.state === 1) {
        const late = target.age > biteDuration(target.tier) * 0.5
        const action = late ? (target.tier === 4 ? 'swallowing the roof' : 'eating the rooftop snack')
          : (target.tier === 4 ? 'pulling the floors apart' : 'taking a bite of the shop')
        stage.setAttribute('aria-label', 'Munch ' + action)
      } else if (target.state === 2) stage.setAttribute('aria-label', 'Munch finished the bite')
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
preview()
