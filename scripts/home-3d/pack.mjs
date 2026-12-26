// Pack baked dioramas for the homepage.
// node pack.mjs BAKE_DIR OUT_DIR VERSION
// Writes archipelago-VERSION.bin (meshopt-compressed geometry, gzipped here because the
// server does not compress .bin) and <world>-VERSION-{1600,1024}.webp.
// The server uplink is only about 2 Mbit/s: every 250 KB delays the scene by a second.
// Borrows meshoptimizer from starfighter2/node_modules (run npm install there) and cwebp/sips from PATH.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [bakeDir, outDir, version = "v1"] = process.argv.slice(2);
if (!outDir) throw new Error("usage: node pack.mjs BAKE_DIR OUT_DIR VERSION");
const lib = join(here, "../../starfighter2/node_modules/meshoptimizer");
const { MeshoptEncoder } = await import(pathToFileURL(join(lib, "meshopt_encoder.module.js")));
await MeshoptEncoder.ready;
mkdirSync(outDir, { recursive: true });

const SIZES = [1600, 1024];
const WORLDS = ["core", "star", "soul", "tavern", "journey", "garden", "stack"];
const nodes = [], locators = {}, blobs = [];
let offset = 0, triangles = 0, vertices = 0;
const push = data => { const at = [offset, data.length]; const pad = (4 - data.length % 4) % 4; blobs.push(data, new Uint8Array(pad)); offset += data.length + pad; return at; };

for (const world of WORLDS) {
  const glb = readFileSync(join(bakeDir, `${world}.glb`));
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength));
  const bin = glb.subarray(20 + jsonLength + 8);
  const read = (index, Type, size) => {
    const accessor = gltf.accessors[index], view = gltf.bufferViews[accessor.bufferView];
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return new Type(bin.buffer.slice(bin.byteOffset + start, bin.byteOffset + start + accessor.count * size * Type.BYTES_PER_ELEMENT));
  };
  for (const node of gltf.nodes) {
    const name = node.name.slice(world.length + 1), pivot = node.translation ?? [0, 0, 0];
    if (node.mesh === undefined) { (locators[world] ??= {})[name] = pivot; continue; }
    const primitive = gltf.meshes[node.mesh].primitives[0];
    const position = read(primitive.attributes.POSITION, Float32Array, 3);
    const uv = read(primitive.attributes.TEXCOORD_0, Float32Array, 2);
    const wide = gltf.accessors[primitive.indices].componentType === 5125;
    const indices = Uint32Array.from(read(primitive.indices, wide ? Uint32Array : Uint16Array, 1));
    const count = position.length / 3;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < position.length; i++) { min[i % 3] = Math.min(min[i % 3], position[i]); max[i % 3] = Math.max(max[i % 3], position[i]); }
    const size = Math.max(...max.map((v, i) => v - min[i]));
    // Interleaved u16, 12 bits used (stage.js rescales): position xyz, padding, uv.
    // uv only gets even values, 11 bits, which is still finer than a texel.
    const packed = new Uint16Array(count * 6);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) packed[i * 6 + k] = Math.round((position[i * 3 + k] - min[k]) / size * 4095);
      packed[i * 6 + 4] = Math.round(Math.min(1, Math.max(0, uv[i * 2])) * 2047) * 2;
      packed[i * 6 + 5] = Math.round(Math.min(1, Math.max(0, uv[i * 2 + 1])) * 2047) * 2;
    }
    const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true);
    const ordered = new Uint16Array(unique * 6);
    for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) ordered.set(packed.subarray(i * 6, i * 6 + 6), remap[i] * 6);
    const vertexData = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(ordered.buffer), unique, 12);
    const indexData = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(indices.buffer), indices.length, 4);
    nodes.push({ world, name, pivot, min, size, vertices: unique, indices: indices.length, v: push(vertexData), i: push(indexData) });
    triangles += indices.length / 3; vertices += unique;
  }
  const png = join(bakeDir, `${world}.png`);
  for (const px of SIZES) execFileSync("cwebp", ["-quiet", "-m", "6", "-q", "74", "-sharp_yuv", "-resize", `${px}`, `${px}`, png, "-o", join(outDir, `${world}-${version}-${px}.webp`)]);
}
const round = v => Math.round(v * 1e5) / 1e5;
const header = Buffer.from(JSON.stringify({ nodes, locators }, (_, v) => (typeof v === "number" ? round(v) : v)));
const padded = Buffer.concat([header, Buffer.alloc((4 - header.length % 4) % 4, 32)]);
const length = Buffer.alloc(4); length.writeUInt32LE(padded.length);
const file = join(outDir, `archipelago-${version}.bin`);
writeFileSync(file, gzipSync(Buffer.concat([length, padded, ...blobs]), { level: 9 }));
const kb = f => Math.round(statSync(f).size / 1024);
console.log({ triangles, vertices, nodes: nodes.length, geometryKB: kb(file), ...Object.fromEntries(SIZES.map(px => [`textures${px}KB`, WORLDS.reduce((n, w) => n + kb(join(outDir, `${w}-${version}-${px}.webp`)), 0)])) });
