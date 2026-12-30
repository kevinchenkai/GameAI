// Codex Games homepage hero: a floating archipelago, one islet per game, at dusk.
// Models and light are authored in Blender (scripts/home-3d) and baked, so nothing here
// needs lights or shadows. Progressive enhancement only: the static poster stays in the
// DOM, and this module never owns navigation; it renders, reports picks, and cleans up.
import * as THREE from "three";
import { MeshoptDecoder } from "three/addons/meshopt_decoder.module.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { HorizontalTiltShiftShader } from "three/addons/shaders/HorizontalTiltShiftShader.js";
import { VerticalTiltShiftShader } from "three/addons/shaders/VerticalTiltShiftShader.js";

const TAU = Math.PI * 2;
const BAKE_GAIN = 2; // build.py stores radiance * 0.5.
const UNPACK = 65535 / 4095; // pack.mjs keeps 12 bits of each normalised u16.
const WORLDS = [
  { id: "star", accent: 0x6fe4ff },
  { id: "soul", accent: 0xff9dbd },
  { id: "tavern", accent: 0xffb75e },
  { id: "journey", accent: 0x8fd0ff },
  { id: "garden", accent: 0xb4f08a },
  { id: "stack", accent: 0xffc48f }
];
// Islets sit on an amphitheatre: the selected one comes forward and low, the far ones
// rise behind the core so all six stay readable. a = 0 is the front.
const VIEWS = {
  wide: {
    pos: [0, 3.9, 17.4], target: [0, 0.55, 0], fov: 29,
    place: a => [5.35 * Math.sin(a) + 0.75 * Math.sin(2 * a), -1.35 + 1.95 * (1 - Math.cos(a)), 3.9 * Math.cos(a) - 0.6],
    core: [0, 0.35, -1.6, 0.92]
  },
  close: {
    pos: [0, 3.5, 14.6], target: [0, 0.3, 0], fov: 32,
    place: a => [3.9 * Math.sin(a) + 0.5 * Math.sin(2 * a), -1.5 + 1.72 * (1 - Math.cos(a)), 4.4 * Math.cos(a) - 1],
    core: [0, 0.7, -2.6, 0.8]
  }
};
const QUALITY = {
  high: { dpr: 1.75, post: true, detail: 1, frameMs: 0, slowMs: 26 },
  low: { dpr: 1.75, post: false, detail: 0.55, frameMs: 31, slowMs: 45 }
};

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));
const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

// archipelago-*.bin, gzipped: u32 header length, JSON header, meshopt-compressed buffers (see pack.mjs).
async function loadGeometry(url) {
  const [response] = await Promise.all([fetch(url, { priority: "low" }), MeshoptDecoder.ready]);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const buffer = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const headerLength = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength)));
  const body = new Uint8Array(buffer, 4 + headerLength);
  for (const node of header.nodes) {
    const vertexData = new Uint8Array(node.vertices * 12);
    MeshoptDecoder.decodeVertexBuffer(vertexData, node.vertices, 12, body.subarray(node.v[0], node.v[0] + node.v[1]));
    const indexData = new Uint8Array(node.indices * 4);
    MeshoptDecoder.decodeIndexBuffer(indexData, node.indices, 4, body.subarray(node.i[0], node.i[0] + node.i[1]));
    const interleaved = new THREE.InterleavedBuffer(new Uint16Array(vertexData.buffer), 6);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(interleaved, 3, 0, true));
    geometry.setAttribute("uv", new THREE.InterleavedBufferAttribute(interleaved, 2, 4, true));
    const wide = new Uint32Array(indexData.buffer);
    geometry.setIndex(new THREE.BufferAttribute(node.vertices < 65536 ? new Uint16Array(wide) : wide, 1));
    node.geometry = geometry;
  }
  return header;
}

export async function createStage({ host, tier = "high", assets, onPick, onHover }) {
  const quality = { ...QUALITY[tier] };
  const detail = quality.detail;
  const random = seeded(20261225);
  const disposables = new Set();
  const track = item => (disposables.add(item), item);

  // ---------------------------------------------------------------- assets
  const loader = new THREE.TextureLoader();
  const names = ["core", ...WORLDS.map(w => w.id)];
  const [model, sky, ...atlases] = await Promise.all([
    loadGeometry(assets.geometry), loader.loadAsync(assets.sky), ...names.map(name => loader.loadAsync(assets.atlas(name)))
  ]);

  // ---------------------------------------------------------------- renderer
  const renderer = new THREE.WebGLRenderer({ antialias: !quality.post, alpha: false, powerPreference: "default" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.dpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 2, 0.5, 90);
  scene.fog = new THREE.Fog(0x4d5f80, 17, 62);
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = track(sky);

  const atlasOf = {};
  names.forEach((name, i) => {
    const texture = track(atlases[i]);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = 4;
    texture.repeat.setScalar(UNPACK);
    atlasOf[name] = texture;
  });
  const bakedMaterial = name => {
    const material = track(new THREE.MeshBasicMaterial({ map: atlasOf[name] }));
    material.color.setScalar(BAKE_GAIN);
    return material;
  };

  // One group per world; every animated part hangs from a pivot named after its Blender part.
  function assemble(name) {
    const group = new THREE.Group();
    const material = bakedMaterial(name);
    const parts = {};
    for (const node of model.nodes) {
      if (node.world !== name) continue;
      const pivot = new THREE.Group();
      pivot.position.fromArray(node.pivot);
      const mesh = new THREE.Mesh(track(node.geometry), material);
      mesh.position.fromArray(node.min);
      mesh.scale.setScalar(node.size * UNPACK);
      pivot.add(mesh);
      pivot.userData = { mesh, rest: pivot.position.clone() };
      group.add(pivot);
      parts[node.name] = pivot;
    }
    const locators = {};
    for (const [key, value] of Object.entries(model.locators[name] ?? {})) locators[key] = new THREE.Vector3().fromArray(value);
    return { group, parts, locators, material };
  }

  // ---------------------------------------------------------------- effects kit
  const canvasTexture = (width, height, paint) => {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    paint(c.getContext("2d"), width, height);
    const texture = track(new THREE.CanvasTexture(c));
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  const glowTexture = canvasTexture(64, 64, (g, s) => {
    const gradient = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.2, "rgba(255,255,255,0.5)");
    gradient.addColorStop(0.5, "rgba(255,255,255,0.13)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, s, s);
  });
  function glow(color, size, opacity = 1, at) {
    const material = track(new THREE.SpriteMaterial({
      map: glowTexture, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(size, size, 1);
    if (at) sprite.position.copy(at);
    sprite.userData.opacity = opacity;
    return sprite;
  }

  const clock = { value: 0 };
  function shader(fragment, uniforms = {}, options = {}) {
    return track(new THREE.ShaderMaterial({
      uniforms: { time: clock, ...uniforms }, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...options,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform float time; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        ${fragment}`
    }));
  }

  // A brook that leaves the verge, bends over the lip and frays into mist.
  const fallMaterial = shader(`
    void main() {
      float y = vUv.y * 9.0 - time * 1.5;
      float streaks = noise(vec2(vUv.x * 9.0, y * 0.55)) * 0.6 + noise(vec2(vUv.x * 21.0, y * 0.9)) * 0.4;
      float edge = smoothstep(0.0, 0.2 + vUv.y * 0.25, vUv.x) * smoothstep(1.0, 0.8 - vUv.y * 0.25, vUv.x);
      float fade = smoothstep(0.0, 0.03, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y + streaks * 0.25));
      vec3 color = mix(vec3(0.24, 0.62, 0.78), vec3(1.05, 1.02, 0.98), smoothstep(0.38, 0.78, streaks));
      gl_FragColor = vec4(color, edge * fade * (0.55 + 0.45 * streaks));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`);
  function waterfall(world, width, drop) {
    const lip = world.locators.fall;
    if (!lip) return;
    const outward = new THREE.Vector3(lip.x, 0, lip.z).normalize();
    const side = new THREE.Vector3(outward.z, 0, -outward.x);
    const rows = 22, positions = [], uvs = [], index = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const out = t < 0.12 ? -0.3 + (t / 0.12) * 0.36 : 0.06 + 0.16 * Math.sqrt((t - 0.12) / 0.88);
      const down = t < 0.12 ? 0.055 - t * 0.2 : 0.03 - ((t - 0.12) / 0.88) ** 1.5 * drop;
      for (const s of [-0.5, 0, 0.5]) {
        const w = s * width * (0.8 + t * 0.7);
        positions.push(lip.x + outward.x * (out + (s ? 0 : 0.03)) + side.x * w, lip.y + down, lip.z + outward.z * (out + (s ? 0 : 0.03)) + side.z * w);
        uvs.push(s + 0.5, t);
      }
      if (j) for (const k of [0, 1]) { const a = (j - 1) * 3 + k; index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
    }
    const geometry = track(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    world.group.add(new THREE.Mesh(geometry, fallMaterial));
    const mist = glow(0xcfe9f2, width * 4.5, 0.16, new THREE.Vector3(lip.x + outward.x * 0.22, lip.y - drop * 0.82, lip.z + outward.z * 0.22));
    world.group.add(mist);
  }

  // Loose points: petals, sparks, embers. step(i, t) returns [x, y, z].
  function motes(count, color, size, opacity, step, additive = true) {
    const geometry = track(new THREE.BufferGeometry());
    const attribute = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", attribute);
    const points = new THREE.Points(geometry, track(new THREE.PointsMaterial({
      color, size, opacity, map: glowTexture, transparent: true, depthWrite: false, fog: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    })));
    points.frustumCulled = false;
    points.userData.update = t => {
      for (let i = 0; i < count; i++) attribute.setXYZ(i, ...step(i, t));
      attribute.needsUpdate = true;
    };
    points.userData.update(0);
    return points;
  }

  // ---------------------------------------------------------------- worlds
  const animate = {
    star({ group, parts, locators, material }) {
      const { ship, dish } = parts;
      const flames = ["jet0", "jet1"].filter(k => locators[k]).map(key => {
        const at = locators[key].clone().sub(ship.position);
        const flame = new THREE.Group();
        flame.position.copy(at);
        flame.add(glow(0x4fdcff, 0.62, 0.95), glow(0xffffff, 0.24, 0.9));
        ship.add(flame);
        return flame;
      });
      const portal = new THREE.Mesh(track(new THREE.CircleGeometry(0.76, 48)), shader(`
        uniform float power;
        void main() {
          vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
          float swirl = noise(vec2(r * 5.0 - time * 0.9, sin(a * 2.0 + r * 5.0 - time * 0.7) * 1.6 + 4.0));
          float arms = pow(0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - time * 1.4), 3.0);
          float light = 0.62 * swirl * swirl + 0.5 * arms * r;
          vec3 color = mix(vec3(0.015, 0.05, 0.2), vec3(0.16, 0.72, 1.0), light) * (0.6 + power) + vec3(0.5, 0.85, 1.0) * smoothstep(0.42, 0.0, r) * 0.7;
          gl_FragColor = vec4(color, 0.9 * smoothstep(1.0, 0.9, r));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`, { power: { value: 0.7 } }));
      portal.position.copy(locators.gate);
      group.add(portal);
      // The Swift gets its own exposure, so the silver hull reads against the bright gate.
      const hull = track(material.clone());
      hull.color.setScalar(BAKE_GAIN * 1.4);
      ship.userData.mesh.material = hull;
      const rocks = [0, 1, 2, 3].map(i => parts[`rock${i}`]);
      return (t, dt, focus) => {
        ship.position.y = ship.userData.rest.y + Math.sin(t * 1.5) * 0.05 + focus * 0.1;
        ship.rotation.set(Math.sin(t * 0.8) * 0.04, Math.sin(t * 0.5) * 0.06, Math.sin(t * 1.1) * 0.07);
        flames.forEach((flame, i) => flame.scale.setScalar(0.85 + Math.sin(t * 23 + i * 2) * 0.09 + focus * 0.35));
        dish.rotation.y = Math.sin(t * 0.45) * 0.5;
        portal.material.uniforms.power.value = 0.55 + focus * 0.4;
        rocks.forEach((rock, i) => {
          rock.position.y = rock.userData.rest.y + Math.sin(t * 0.6 + i * 1.9) * 0.08;
          rock.rotation.y += dt * (0.12 + i * 0.04);
        });
      };
    },
    soul({ group, parts, locators }) {
      const lamp = glow(0xffb46b, 1.5, 0.34, locators.lamp);
      group.add(lamp);
      const steam = motes(Math.round(18 * detail) + 6, 0xffffff, 0.13, 0.22, (i, t) => {
        const cup = i % 2 ? locators.mug0 : locators.mug1;
        const p = (t * 0.28 + i * 0.137) % 1;
        return [cup.x + Math.sin(t * 1.6 + i + p * 5) * 0.03 * p, cup.y + p * 0.32, cup.z];
      });
      group.add(steam);
      const { heart, cathead, cattail, bubble0, bubble1 } = parts;
      return (t, dt, focus) => {
        steam.userData.update(t);
        lamp.material.opacity = 0.3 + focus * 0.14 + Math.sin(t * 3) * 0.01;
        cathead.rotation.set(Math.sin(t * 1.3) * 0.02, Math.sin(t * 0.45) * 0.12, Math.sin(t * 0.7) * 0.05);
        cattail.rotation.y = Math.sin(t * 1.2) * 0.12;
        heart.position.y = heart.userData.rest.y + Math.sin(t * 1.4) * 0.06 + focus * 0.06;
        heart.rotation.y = Math.sin(t * 0.8) * 0.55;
        heart.scale.setScalar(1 + Math.max(0, Math.sin(t * 4.4)) ** 6 * (0.07 + focus * 0.1));
        [bubble0, bubble1].forEach((bubble, i) => {
          // Two chat bubbles take turns, like a conversation.
          const p = (t / 5.2 + i * 0.42) % 1;
          const s = ease(p / 0.09) * (1 - ease((p - 0.8) / 0.1));
          bubble.visible = s > 0.01;
          bubble.scale.setScalar(Math.max(0.01, s));
          bubble.position.y = bubble.userData.rest.y + p * 0.1;
        });
      };
    },
    tavern({ group, parts, locators }) {
      const halos = [0, 1].map(i => {
        const lantern = parts[`lantern${i}`];
        const halo = glow(0xff7a35, 1.15, 0.5, locators[`lamp${i}`].clone().sub(lantern.position));
        lantern.add(halo);
        return halo;
      });
      group.add(glow(0xffa552, 0.6, 0.45, locators.lamp2));
      const steam = motes(12, 0xfff2dd, 0.17, 0.2, (i, t) => {
        const p = (t * 0.24 + i / 12) % 1;
        return [locators.pot.x + Math.sin(t + i * 2 + p * 4) * 0.05 * p, locators.pot.y + p * 0.42, locators.pot.z];
      });
      const embers = motes(Math.round(22 * detail), 0xffa04a, 0.05, 0.9, (i, t) => {
        const p = (t * (0.05 + (i % 5) * 0.012) + i * 0.618) % 1;
        return [Math.sin(i * 2.4 + t * 0.3) * 1.5, 0.4 + p * 2.3, 0.3 + Math.cos(i * 2.4 + t * 0.24) * 1.2];
      });
      group.add(steam, embers);
      return (t, dt, focus) => {
        steam.userData.update(t);
        embers.userData.update(t);
        halos.forEach((halo, i) => {
          parts[`lantern${i}`].rotation.set(Math.sin(t * 1.1 + i) * 0.04, 0, Math.sin(t * 1.3 + i * 2.2) * 0.09);
          halo.material.opacity = 0.42 + Math.sin(t * 6 + i * 3) * 0.03 + focus * 0.18;
        });
        parts.banner.rotation.set(Math.sin(t * 1.5) * 0.09, Math.sin(t * 0.9) * 0.08, 0);
      };
    },
    journey({ parts }) {
      const { staff, dice } = parts;
      const shine = glow(0xffd36b, 1.7, 0.2);
      staff.add(shine);
      return (t, dt, focus) => {
        [0, 1, 2].forEach(i => { const cloud = parts[`cloud${i}`]; cloud.position.x = cloud.userData.rest.x + Math.sin(t * 0.3 + i * 2.1) * 0.16; });
        staff.position.y = staff.userData.rest.y + Math.sin(t * 1.2) * 0.07;
        staff.rotation.z = Math.sin(t * 0.7) * 0.12 - focus * ease((Math.sin(t * 0.55) - 0.55) / 0.4) * 0.45;
        shine.material.opacity = 0.14 + focus * 0.2;
        // The die hops and lands on another quarter turn.
        const beat = t / 3.4, p = beat % 1, hop = ease(p / 0.3);
        dice.position.y = dice.userData.rest.y + Math.sin(Math.min(1, p / 0.3) * Math.PI) * 0.42;
        dice.rotation.y = (Math.floor(beat) + hop) * Math.PI * 0.5;
        dice.rotation.x = Math.sin(hop * Math.PI) * 0.7;
      };
    },
    garden({ group, parts }) {
      const { doghead, dogtail } = parts;
      const flies = motes(Math.round(16 * detail) + 4, 0xf4ff9c, 0.075, 0.95, (i, t) => {
        const p = t * 0.32 + i * 2.3;
        return [Math.sin(p) * (0.7 + (i % 4) * 0.28), 0.65 + Math.sin(p * 2.1 + i) * 0.3 + (i % 3) * 0.2, Math.cos(p * 0.8 + i) * 1.2];
      });
      group.add(flies);
      const wingGeometry = track(new THREE.CircleGeometry(0.055, 7, -0.9, 2.6));
      const butterflies = [0xffd45e, 0xff9ec4, 0x9fdcff].map((color, i) => {
        const butterfly = new THREE.Group();
        const material = track(new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
        const wings = [1, -1].map(side => {
          const wing = new THREE.Mesh(wingGeometry, material);
          wing.rotation.x = -Math.PI / 2;
          const hinge = new THREE.Group();
          hinge.scale.x = side;
          hinge.add(wing);
          butterfly.add(hinge);
          return hinge;
        });
        group.add(butterfly);
        return { butterfly, wings, phase: i * 2.1 };
      });
      return (t, dt, focus) => {
        flies.userData.update(t);
        [0, 1, 2].forEach(i => {
          const sprout = parts[`sprout${i}`];
          sprout.scale.setScalar(0.94 + Math.sin(t * 1.1 + i * 1.7) * 0.05 + focus * 0.1);
          sprout.rotation.z = Math.sin(t * 0.9 + i) * 0.07;
        });
        dogtail.rotation.y = Math.sin(t * (6 + focus * 6)) * 0.45;
        doghead.rotation.set(Math.sin(t * 0.8) * 0.05, Math.sin(t * 0.5) * 0.22, Math.sin(t * 0.9) * 0.1);
        for (const { butterfly, wings, phase } of butterflies) {
          const p = t * 0.42 + phase;
          butterfly.position.set(Math.sin(p) * 1.05 + 0.2, 0.95 + Math.sin(p * 2.7) * 0.22, 0.35 + Math.cos(p * 1.3) * 0.75);
          butterfly.rotation.y = p * 1.2;
          const flap = Math.sin(t * 13 + phase) * 0.9;
          wings[0].rotation.z = flap;
          wings[1].rotation.z = -flap;
        }
      };
    },
    stack({ group, parts, locators, material }) {
      const { top, bunny, kitten } = parts;
      const mids = [0, 1, 2, 3].map(i => {
        const own = track(material.clone());
        parts[`mid${i}`].userData.mesh.material = own;
        return own;
      });
      const colors = [0xffd76b, 0xff9dbd, 0x87ddf0, 0xffffff];
      const sparkles = Array.from({ length: 12 }, (_, i) => {
        const sparkle = glow(colors[i % 4], 0.24, 0);
        sparkle.userData.dir = new THREE.Vector3(Math.cos((i / 12) * TAU), 0.5 + (i % 3) * 0.35, Math.sin((i / 12) * TAU)).normalize();
        group.add(sparkle);
        return sparkle;
      });
      return (t, dt, focus) => {
        // The top tile lifts, pops, and drops back in, revealing the layer underneath.
        const p = (t % 4.4) / 4.4;
        const lift = ease((p - 0.45) / 0.22), vanish = ease((p - 0.7) / 0.06), back = ease((p - 0.88) / 0.12);
        const returning = p >= 0.88;
        top.position.y = top.userData.rest.y - 0.627 + (returning ? (1 - back) * 0.7 : lift * (0.5 + focus * 0.12));
        top.rotation.y = returning ? 0 : lift * Math.PI * 0.5;
        const scale = returning ? Math.min(1, back * 1.4) : (1 + lift * 0.14) * (1 - vanish);
        top.visible = scale > 0.01;
        top.scale.setScalar(Math.max(scale, 0.01));
        const exposed = ease((p - 0.5) / 0.15) * (1 - ease((p - 0.9) / 0.08));
        for (const mid of mids) mid.color.setScalar(BAKE_GAIN * (0.84 + exposed * 0.3));
        const burst = (p - 0.72) / 0.2;
        for (const sparkle of sparkles) {
          const on = burst > 0 && burst < 1;
          sparkle.visible = on;
          if (!on) continue;
          sparkle.position.copy(sparkle.userData.dir).multiplyScalar(0.15 + ease(burst) * 0.85).add(locators.burst);
          sparkle.material.opacity = Math.sin(burst * Math.PI);
        }
        const cheer = Math.max(0, Math.sin((p - 0.7) * TAU * 2)) * (p > 0.7 && p < 0.95 ? 1 : 0);
        [bunny, kitten].forEach((friend, i) => {
          friend.position.y = friend.userData.rest.y - 0.02 + cheer * 0.06;
          friend.rotation.z = Math.sin(t * 1.3 + i * 2) * 0.035;
        });
      };
    }
  };

  const pickables = [];
  const archipelago = new THREE.Group();
  scene.add(archipelago);
  const ringGeometry = track(new THREE.TorusGeometry(1.965, 0.014, 6, 128).rotateX(Math.PI / 2));
  const proxyGeometry = track(new THREE.CylinderGeometry(1.75, 1.95, 2.3, 16).translate(0, 1.0, 0));
  const undersideGeometry = track(new THREE.ConeGeometry(1.9, 2.3, 12).rotateX(Math.PI).translate(0, -1.1, 0));
  const hidden = track(new THREE.MeshBasicMaterial({ visible: false }));
  const worlds = WORLDS.map((def, index) => {
    const world = { ...def, ...assemble(def.id), angle: (index / WORLDS.length) * TAU, focus: index === 0 ? 1 : 0, hover: 0 };
    world.update = animate[def.id](world);
    waterfall(world, 0.3, 2.6);
    world.ringMaterial = track(new THREE.MeshBasicMaterial({ color: def.accent, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    world.ring = new THREE.Mesh(ringGeometry, world.ringMaterial);
    world.ring.position.y = 0.27;
    world.accentColor = new THREE.Color(def.accent);
    world.group.add(world.ring);
    for (const geometry of [proxyGeometry, undersideGeometry]) {
      const proxy = new THREE.Mesh(geometry, hidden);
      proxy.userData.world = index;
      world.group.add(proxy);
      pickables.push(proxy);
    }
    archipelago.add(world.group);
    return world;
  });

  // ---------------------------------------------------------------- core
  const core = assemble("core");
  waterfall(core, 0.26, 2.7);
  archipelago.add(core.group);
  const chunks = [0, 1, 2].map(i => core.parts[`chunk${i}`]);
  for (const chunk of chunks) core.group.remove(chunk);
  const coreGlow = glow(0x52e8e0, 3.4, 0.34, new THREE.Vector3(0, 0.95, 0));
  core.group.add(coreGlow);
  const orbitGeometry = track(new THREE.TorusGeometry(0.62, 0.011, 6, 96));
  const orbitMaterial = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7ffcf0).multiplyScalar(1.6), fog: false }));
  const orbits = [0, 1].map(() => {
    const ring = new THREE.Mesh(orbitGeometry, orbitMaterial);
    ring.position.y = 1.12;
    core.group.add(ring);
    return ring;
  });
  const petals = motes(Math.round(46 * detail), 0xffb3cb, 0.075, 0.95, (i, t) => {
    const p = (t * (0.035 + (i % 7) * 0.006) + i * 0.618) % 1;
    const a = i * 2.4 + p * 2.2;
    const r = 1.0 + (i % 5) * 0.28 + p * 1.1;
    return [Math.sin(a) * r + Math.sin(t * 0.8 + i) * 0.12, 1.6 - p * 3.4, Math.cos(a) * r];
  }, false);
  core.group.add(petals);

  // Light threads run from the core to every world, brightest toward the selected one.
  const threadLength = tier === "low" ? 16 : 30;
  const threadCount = worlds.length * threadLength;
  const threadGeometry = track(new THREE.BufferGeometry());
  const threadPosition = new THREE.BufferAttribute(new Float32Array(threadCount * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const threadColor = new THREE.BufferAttribute(new Float32Array(threadCount * 3), 3).setUsage(THREE.DynamicDrawUsage);
  threadGeometry.setAttribute("position", threadPosition);
  threadGeometry.setAttribute("color", threadColor);
  const threads = new THREE.Points(threadGeometry, track(new THREE.PointsMaterial({
    size: 0.13, map: glowTexture, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
  })));
  threads.frustumCulled = false;
  archipelago.add(threads);

  // ---------------------------------------------------------------- atmosphere
  const drifters = [];
  const drifterSpots = [
    [-8.7, 1.3, -5, 1.1, 0], [7.7, 0.1, -1.5, 1.1, 1], [-2.7, -2.3, 2.3, 0.75, 2], [2.9, 3.9, -7, 1.1, 0], [8.4, 4.4, -7, 1.2, 2],
    [-6.6, -2.7, 1, 0.9, 1], [2.6, -1.3, 0.6, 0.6, 2], [-3.4, 4.6, -9, 1.2, 1]
  ].slice(0, tier === "low" ? 6 : 8);
  for (const [x, y, z, s, kind] of drifterSpots) {
    const drifter = new THREE.Group();
    const mesh = new THREE.Mesh(chunks[kind].userData.mesh.geometry, core.material);
    mesh.position.copy(chunks[kind].userData.mesh.position);
    mesh.scale.copy(chunks[kind].userData.mesh.scale);
    drifter.add(mesh);
    drifter.position.set(x, y, z);
    drifter.scale.setScalar(s);
    drifter.userData = { y, phase: random() * TAU };
    archipelago.add(drifter);
    drifters.push(drifter);
  }

  const cloudTextures = [0, 1, 2].map(() => canvasTexture(256, 128, (g, w, h) => {
    for (let i = 0; i < 26; i++) {
      const u = random(), r = (0.1 + random() * 0.2) * h * (1.3 - Math.abs(u - 0.5) * 1.5);
      const x = w * (0.17 + u * 0.66), y = h * (0.62 - random() * 0.3 * (1 - Math.abs(u - 0.5) * 2));
      const gradient = g.createRadialGradient(x, y - r * 0.25, 0, x, y, r);
      gradient.addColorStop(0, "rgba(255,255,255,0.5)");
      gradient.addColorStop(0.55, "rgba(244,240,248,0.24)");
      gradient.addColorStop(1, "rgba(225,225,245,0)");
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
    }
  }));
  const clouds = [];
  const cloudCount = Math.round(26 * detail) + 4;
  for (let i = 0; i < cloudCount; i++) {
    const front = i % 4 === 0;
    const x = ((i + random()) / cloudCount - 0.5) * 30;
    // Clouds on the sunset side pick up the warm horizon.
    const tint = new THREE.Color(0xb8cbe6).lerp(new THREE.Color(0xffb998), Math.min(1, Math.abs(x) / 11) * 0.85);
    const cloud = new THREE.Sprite(track(new THREE.SpriteMaterial({
      map: cloudTextures[i % 3], color: tint, transparent: true, depthWrite: false, fog: false, opacity: front ? 0.34 : 0.5
    })));
    const s = 3.2 + random() * 3.4;
    cloud.scale.set(s * 2, s, 1);
    cloud.position.set(x, front ? -4.6 - random() * 0.8 : -3.6 - random() * 2.2, front ? 4 + random() * 2 : -9 + random() * 9);
    cloud.userData = { x, speed: 0.05 + random() * 0.09 };
    scene.add(cloud);
    clouds.push(cloud);
  }

  const dust = motes(tier === "low" ? 60 : 130, 0xffdcb0, 0.065, 0.6, (i, t) => {
    const a = i * 2.4 + t * 0.012, r = 2 + (i * 0.618 % 1) * 9;
    return [Math.sin(a) * r, -2.5 + ((i * 0.377 + t * 0.006 * (1 + i % 3)) % 1) * 8, Math.cos(a) * r * 0.7];
  });
  scene.add(dust);

  // ---------------------------------------------------------------- state
  let selected = 0;
  let hovered = -1;
  let spin = 0;
  let view = VIEWS.wide;
  let time = 0;
  const pointer = new THREE.Vector2();
  const parallax = new THREE.Vector2();
  const lookAt = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const skyFit = { x: 0, y: 0, slackX: 0, slackY: 0 };

  function coverBackground(aspect) {
    // Slight overscan leaves room for the sky to drift against the islands.
    const imageAspect = sky.image.width / sky.image.height, zoom = 0.94;
    if (aspect < imageAspect) sky.repeat.set(aspect / imageAspect * zoom, zoom);
    else sky.repeat.set(zoom, imageAspect / aspect * zoom);
    skyFit.slackX = (1 - zoom) / 2;
    skyFit.slackY = (1 - zoom) / 2;
    skyFit.x = (1 - sky.repeat.x) / 2;
    skyFit.y = (1 - sky.repeat.y) * 0.4;
  }

  let composer = null;
  let bloom = null, tiltH = null, tiltV = null;
  if (quality.post) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.55, 1.25);
    composer.addPass(bloom);
    tiltH = new ShaderPass(HorizontalTiltShiftShader);
    tiltV = new ShaderPass(VerticalTiltShiftShader);
    composer.addPass(tiltH);
    composer.addPass(tiltV);
    composer.addPass(new OutputPass());
  }
  function disposeComposer() {
    if (!composer) return;
    for (const pass of composer.passes) pass.dispose?.();
    composer.dispose();
    composer = null;
  }
  const draw = () => (composer ? composer.render() : renderer.render(scene, camera));

  function resize() {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    view = camera.aspect < 1.45 ? VIEWS.close : VIEWS.wide;
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    coverBackground(camera.aspect);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
      // Sharp band across the islands, softening only the clouds at the very edges.
      tiltH.uniforms.h.value = 0.55 / width;
      tiltV.uniforms.v.value = 0.55 / height;
      tiltH.uniforms.r.value = tiltV.uniforms.r.value = 0.45;
    }
  }

  const from = new THREE.Vector3(), to = new THREE.Vector3(), point = new THREE.Vector3();
  function update(dt) {
    time += dt;
    clock.value = time;
    spin = smooth(spin, spin + wrap(-worlds[selected].angle - spin), 2.4, dt);

    parallax.x = smooth(parallax.x, pointer.x, 2.5, dt);
    parallax.y = smooth(parallax.y, pointer.y, 2.5, dt);
    camera.position.set(view.pos[0] + parallax.x * 0.9, view.pos[1] - parallax.y * 0.45, view.pos[2]);
    camera.lookAt(lookAt.set(...view.target));
    sky.offset.set(skyFit.x + skyFit.slackX * parallax.x * 0.5, skyFit.y - skyFit.slackY * parallax.y * 0.4);

    const [cx, cy, cz, cs] = view.core;
    core.group.position.set(cx, cy + Math.sin(time * 0.5) * 0.06, cz);
    core.group.scale.setScalar(cs * (0.6 + 0.4 * ease(time / 0.9)));
    coreGlow.material.opacity = 0.3 + Math.sin(time * 1.4) * 0.05;
    orbits[0].rotation.set(Math.PI / 2 + Math.sin(time * 0.5) * 0.35, Math.sin(time * 0.3) * 0.3, 0);
    orbits[1].rotation.set(Math.PI / 2.5, 0.4 + Math.sin(time * 0.37) * 0.5, 0);
    petals.userData.update(time);

    worlds.forEach((world, index) => {
      world.focus = smooth(world.focus, index === selected ? 1 : 0, 3.2, dt);
      world.hover = smooth(world.hover, index === hovered ? 1 : 0, 6, dt);
      const a = wrap(world.angle + spin);
      const [x, y, z] = view.place(a);
      // Islands rise out of the clouds one after another while the collage fades out.
      const rise = 1 - ease((time - 0.08 * index) / 1.1);
      world.group.position.set(x, y + Math.sin(time * 0.55 + index * 1.7) * 0.07 + world.hover * 0.12 - rise * 2.6, z);
      world.group.scale.setScalar((0.98 + world.focus * 0.1 + world.hover * 0.03) * (1 - rise * 0.35));
      // Turn most of the way to the camera: the light is baked for a front view.
      world.group.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z) * 0.85;
      const pulse = 0.1 + world.focus * (0.78 + Math.sin(time * 2.2) * 0.14) + world.hover * 0.6;
      world.ringMaterial.color.copy(world.accentColor).multiplyScalar(pulse);
      world.update(time, dt, world.focus);

      from.set(0, 1.45, 0).multiplyScalar(cs).add(core.group.position);
      to.set(0, 0.3, 0).applyMatrix4(world.group.matrix.compose(world.group.position, world.group.quaternion, world.group.scale));
      to.lerp(from, 0.3);
      const bright = 0.16 + world.focus * 0.75 + world.hover * 0.4;
      for (let k = 0; k < threadLength; k++) {
        const p = (k / threadLength + time * 0.07) % 1;
        point.lerpVectors(from, to, p);
        point.y += Math.sin(p * Math.PI) * 0.75;
        const n = index * threadLength + k;
        threadPosition.setXYZ(n, point.x + Math.sin(p * 9 + index) * 0.05, point.y, point.z);
        const b = bright * Math.sin(p * Math.PI) * (0.5 + 0.5 * Math.sin(k * 2.7 + time * 3));
        threadColor.setXYZ(n, world.accentColor.r * b, world.accentColor.g * b, world.accentColor.b * b);
      }
    });
    threadPosition.needsUpdate = threadColor.needsUpdate = true;

    for (const drifter of drifters) {
      drifter.position.y = drifter.userData.y + Math.sin(time * 0.45 + drifter.userData.phase) * 0.14;
      drifter.rotation.y = Math.sin(time * 0.1 + drifter.userData.phase) * 0.35;
    }
    for (const cloud of clouds) {
      cloud.position.x = ((cloud.userData.x + time * cloud.userData.speed + 16) % 32 + 32) % 32 - 16;
    }
    dust.userData.update(time);
  }

  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects(pickables, false)[0]?.object.userData.world ?? -1;
  }

  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  function onPointerMove(event) {
    if (!finePointer) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1);
    const next = pick(event.clientX, event.clientY);
    if (next !== hovered) {
      hovered = next;
      canvas.style.cursor = hovered >= 0 ? "pointer" : "";
      onHover?.(hovered);
    }
  }
  function onPointerLeave() {
    pointer.set(0, 0);
    hovered = -1;
    canvas.style.cursor = "";
    onHover?.(-1);
  }
  function onClick(event) {
    const index = pick(event.clientX, event.clientY);
    if (index >= 0) onPick?.(index);
  }
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("click", onClick);

  // ---------------------------------------------------------------- lifecycle
  let raf = 0;
  let last = 0;
  let inView = true;
  let destroyed = false;
  let failHandler = null;
  const monitor = { frames: 0, sum: 0, warmup: 0, strikes: 0 };

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const elapsed = now - last;
    if (quality.frameMs && elapsed < quality.frameMs) return;
    last = now;
    const dt = Math.min(elapsed / 1000, 1 / 20);
    update(dt);
    draw();
    watchQuality(elapsed);
  }

  // Degrade only after sustained slow windows, and never count the warm-up.
  function watchQuality(elapsed) {
    if (monitor.warmup < 45) { monitor.warmup++; return; }
    monitor.frames++;
    monitor.sum += elapsed;
    if (monitor.frames < 90) return;
    const mean = monitor.sum / monitor.frames;
    monitor.frames = monitor.sum = 0;
    if (mean < quality.slowMs) { monitor.strikes = 0; return; }
    if (++monitor.strikes < 2) return;
    monitor.strikes = 0;
    monitor.warmup = 0;
    const ratio = renderer.getPixelRatio();
    if (composer) {
      disposeComposer();
    } else if (ratio > 1) {
      renderer.setPixelRatio(Math.max(1, ratio - 0.25));
      resize();
    } else if (!quality.frameMs) {
      quality.frameMs = 31;
      quality.slowMs = 45;
    } else {
      failHandler?.("slow");
    }
  }

  function play() {
    if (raf || destroyed || !inView || document.hidden) return;
    last = performance.now();
    monitor.warmup = 0;
    raf = requestAnimationFrame(frame);
  }
  function pause() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  const resizeObserver = new ResizeObserver(() => { resize(); if (!raf) draw(); });
  const intersection = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    inView ? play() : pause();
  }, { rootMargin: "80px" });
  const onVisibility = () => (document.hidden ? pause() : play());
  const onContextLost = event => {
    event.preventDefault();
    pause();
    failHandler?.("context-lost");
  };
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onContextLost);

  host.appendChild(canvas);
  resize();
  update(0);
  await renderer.compileAsync(scene, camera);
  for (const name of names) renderer.initTexture(atlasOf[name]);
  draw();
  resizeObserver.observe(host);
  intersection.observe(host);

  return {
    canvas,
    info: () => ({ ...renderer.info.render, pixelRatio: renderer.getPixelRatio(), post: Boolean(composer) }),
    get selected() { return selected; },
    select(index) { selected = ((index % WORLDS.length) + WORLDS.length) % WORLDS.length; },
    set onFail(handler) { failHandler = handler; },
    start: play,
    destroy() {
      destroyed = true;
      pause();
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      for (const item of disposables) item.dispose?.();
      disposeComposer();
      renderer.dispose();
      canvas.remove();
    }
  };
}
