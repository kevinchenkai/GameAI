import { FIELD_H, FIELD_W, type Catalog, type EntityKind, type KindInfo } from '../../contract'

const kinds: Record<EntityKind, KindInfo> = {
  drone: { kind: 'drone', band: 'plane', radius: 14, visualSize: 34, hp: 3, score: 100 },
  dart: { kind: 'dart', band: 'plane', radius: 12, visualSize: 30, hp: 4, score: 150 },
  manta: { kind: 'manta', band: 'plane', radius: 16, visualSize: 46, hp: 6, score: 200 },
  pike: { kind: 'pike', band: 'plane', radius: 12, visualSize: 40, hp: 5, score: 175 },
  bastion: { kind: 'bastion', band: 'plane', radius: 20, visualSize: 48, hp: 12, score: 300 },
  gunship: { kind: 'gunship', band: 'plane', radius: 52, visualSize: 150, hp: 96, score: 300 },
  core: { kind: 'core', band: 'below', radius: 16, visualSize: 30, hp: 3, lockHp: 3, score: 0 },
  turret: { kind: 'turret', band: 'below', radius: 16, visualSize: 36, hp: 2, lockHp: 2, score: 200 },
  mine: { kind: 'mine', band: 'below', radius: 11, visualSize: 22, hp: 1, lockHp: 1, score: 50 },
  shot: { kind: 'shot', band: 'plane', radius: 4, visualSize: 4, hp: 1, score: 0 },
  bullet: { kind: 'bullet', band: 'plane', radius: 5, visualSize: 10, hp: 1, score: 0 },
  flak: { kind: 'flak', band: 'plane', radius: 6, visualSize: 12, hp: 1, score: 0 },
}

export const CATALOG: Readonly<Catalog> = Object.freeze({
  field: { w: FIELD_W, h: FIELD_H },
  kinds,
})
