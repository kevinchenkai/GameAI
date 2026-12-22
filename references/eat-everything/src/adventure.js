// The first three islands unlock companions. Later ones are earned by lifetime rank.
export const heroes = [
  {
    name: 'Munch',
    ability: 'Longer combos',
    detail: 'Keep your chain going for an extra second.',
    skin: 0xff306f,
    feet: 0xe31358,
    rim: 0xbf164a,
    glass: 0xff98bd,
    bg: '#ffb9d0',
    chain: 2.95,
    reach: 1,
    cool: 2.25,
  },
  {
    name: 'Sprout',
    clear: 0,
    ability: 'Magnet mouth',
    detail: 'Pull in edible objects from 30% farther away.',
    skin: 0x73d523,
    feet: 0x129858,
    rim: 0x167955,
    glass: 0xe4ff9a,
    bg: '#cefc78',
    chain: 1.95,
    reach: 1.3,
    cool: 2.25,
  },
  {
    name: 'Flurry',
    clear: 1,
    ability: 'Quick dash',
    detail: 'Dash twice as often, even off the ice.',
    skin: 0x57c9fc,
    feet: 0x326be1,
    rim: 0x1853b3,
    glass: 0xdbfdff,
    bg: '#a2efff',
    chain: 1.95,
    reach: 1,
    cool: 1.125,
  },
  {
    name: 'Nova',
    clear: 2,
    ability: 'Star power',
    detail: 'Earn double XP while dashing or jumping.',
    skin: 0xffae10,
    feet: 0xf16419,
    rim: 0xe95321,
    glass: 0xffff99,
    bg: '#ffe58b',
    chain: 1.95,
    reach: 1,
    cool: 2.25,
  },
  {
    name: 'Taffy',
    rank: 4,
    ability: 'Sugar rush',
    detail: 'Grow 25% faster with every bite.',
    skin: 0x42dfce,
    feet: 0x008ebd,
    rim: 0x116fa2,
    glass: 0xacfff2,
    bg: '#7bffdd',
    chain: 1.95,
    reach: 1,
    cool: 2.25,
    growth: 1.25,
  },
  {
    name: 'Orbit',
    rank: 8,
    ability: 'Phase dash',
    detail: 'Dash through buildings and keep your speed longer.',
    skin: 0x9864ff,
    feet: 0x5635bd,
    rim: 0x522388,
    glass: 0xd8b9ff,
    bg: '#d2baff',
    chain: 1.95,
    reach: 1,
    cool: 2.25,
    phase: true,
  },
]
export const campaign = [
  {
    name: 'Snack City',
    seconds: 45,
    chaseTip: 'Take a shortcut!',
    goal: 'Catch the burger!',
    tip: 'Dodge cars until size 3',
    boss: 'mega',
    food: ['burger', 'donut', 'pizza', 'fries'],
    bg: '#67d2fc',
    targets: ['Cones & cans', 'Cars & trees', 'Shops', 'Towers', 'Mega burger'],
    calls: ['', 'Eat cones!', 'Eat cars!', 'Eat shops!', 'Eat towers!'],
  },
  {
    name: 'Jungle',
    round: true,
    seconds: 35,
    chaseTip: 'Bounce on flowers!',
    goal: 'Catch the pineapple!',
    tip: 'Jump on flowers',
    dodge: 'Dodge rolling logs',
    hit: 'Watch the logs!',
    boss: 'king',
    food: ['melon', 'pineapple', 'mango', 'banana'],
    bg: '#a0ef6c',
    targets: ['Mushrooms', 'Palms & drums', 'Tree houses', 'Temples', 'King pineapple'],
    calls: ['', 'Mushrooms!', 'Eat palms!', 'Eat huts!', 'Eat temples!'],
  },
  {
    name: 'Antarctica',
    seconds: 30,
    chaseTip: 'Aim for the middle!',
    goal: 'Catch the sundae!',
    tip: 'Slide on ice',
    dodge: 'Dodge ice blocks',
    hit: 'Skid!',
    boss: 'sundae',
    food: ['pop', 'cookie', 'cocoa', 'scoop'],
    bg: '#98dcff',
    targets: ['Snowmen', 'Sleds & crystals', 'Igloos', 'Mountains', 'Speedy sundae'],
    calls: ['', 'Eat snowmen!', 'Eat sleds!', 'Eat igloos!', 'Mountains!'],
  },
  {
    name: 'Candy Cove',
    chaseMass: 1310,
    seconds: 30,
    chaseTip: 'Cut across the icing!',
    goal: 'Catch the cupcake!',
    tip: 'Swirls pull food',
    dodge: 'Dash through gum',
    hit: 'Sticky! Dash!',
    boss: 'queenCake',
    food: ['macaron', 'wrapped', 'cupcake', 'cookie'],
    bg: '#ffa7cd',
    targets: ['Gumdrops', 'Lollipops', 'Cake shops', 'Candy castles', 'Queen cupcake'],
    calls: ['', 'Gumdrops!', 'Lollipops!', 'Eat cakes!', 'Eat castles!'],
    round: true,
  },
  {
    name: 'Pepper Peak',
    chaseMass: 1400,
    seconds: 28,
    chaseTip: 'Dash ahead of the taco!',
    goal: 'Catch the taco!',
    tip: 'Lava refills Dash',
    dodge: 'Watch the vents',
    hit: 'Too hot!',
    boss: 'tacoKing',
    food: ['pepper', 'taco', 'corn', 'tomato'],
    bg: '#ffb15e',
    targets: ['Hot sauce', 'Cacti', 'Taco stands', 'Volcanoes', 'Turbo taco'],
    calls: ['', 'Hot sauce!', 'Eat cacti!', 'Taco stands!', 'Volcanoes!'],
  },
  {
    name: 'Moon Base',
    chaseMass: 1450,
    seconds: 26,
    chaseTip: 'Dash from the middle!',
    goal: 'Catch the UFO!',
    tip: 'Dash to jump',
    dodge: 'Jump over black holes',
    hit: 'Dash out!',
    boss: 'ufo',
    food: ['planet', 'starCandy', 'moonCheese', 'moonPie'],
    bg: '#b39bff',
    targets: ['Beacons', 'Satellites', 'Moon labs', 'Rockets', 'Snack UFO'],
    calls: ['', 'Eat beacons!', 'Satellites!', 'Eat labs!', 'Eat rockets!'],
    round: true,
  },
]
export const christmas = campaign.length
export const west = christmas + 1
export const maps = [
  ...campaign,
  {
    name: 'Christmas Village',
    bonus: 'christmas',
    clearText: 'Christmas special cleared!',
    badge: 'Sleigh bells',
    round: true,
    seconds: 40,
    chaseTip: 'Cross the star!',
    goal: 'Catch the sleigh!',
    tip: 'Bells add 2 seconds',
    dodge: 'Dodge toy trains',
    hit: 'Choo choo!',
    boss: 'sleigh',
    food: ['gingerbread', 'peppermint', 'cocoa', 'starCandy'],
    bg: '#33c19d',
    targets: ['Gifts', 'Trees', 'Houses', 'Big trees', 'Sleigh'],
    calls: ['', 'Eat gifts!', 'Eat trees!', 'Eat houses!', 'Big trees!'],
  },
  {
    name: 'Wild West',
    bonus: 'west',
    clearText: 'Wild West cleared!',
    badge: 'Gold rush',
    seconds: 35,
    chaseMass: 1100,
    chaseTip: 'Cut across Main Street!',
    goal: 'Catch the Bandit Bean!',
    tip: 'Horseshoes refill Dash',
    dodge: 'Dodge tumbleweeds',
    hit: 'Dash jammed!',
    boss: 'bandit',
    food: ['pie', 'corn', 'beans', 'watermelon'],
    bg: '#ffb942',
    targets: ['Barrels', 'Wagons & cacti', 'Frontier shops', 'Towers & mesas', 'Bandit Bean'],
    calls: ['', 'Eat barrels!', 'Eat wagons!', 'Eat shops!', 'Eat towers!'],
  },
]
export const flowers = [
  [0, -10],
  [10, 0],
  [0, 10],
  [-10, 0],
  [16, 16],
  [16, -16],
  [-16, -16],
  [-16, 16],
]
export const lakes = [
  [0, 0, 11.7, 6.2],
  [-14, -15, 11.6, 6.1],
  [14, 15, 11.6, 6.1],
  [16, -13, 6.3, 12.7],
  [-16, 13, 6.3, 12.7],
]
export function icy(x, z) {
  return lakes.some(([u, v, a, b]) => ((x - u) / a) ** 2 + ((z - v) / b) ** 2 <= 1)
}

// Circular fruit trails through a ring of tree houses, then a wide open perimeter.
export function wildLayout(map, rnd, put) {
  const tau = Math.PI * 2,
    ice = map === 2
  const pick = (list) => list[Math.floor(rnd() * list.length)]
  const kinds = ice
    ? [
        maps[2].food,
        ['snowman', 'snowman', 'cane'],
        ['crystal', 'sled'],
        ['igloo', 'cabin'],
        ['glacier', 'peak'],
      ]
    : [maps[1].food, ['cap', 'cap', 'shroom'], ['bongo', 'palm'], ['hut', 'canopy'], ['temple', 'kapok']]
  function spawn(tier, x, z, k = pick(kinds[tier])) {
    const radius = [0.38, 0.53, 1.03, 2.04, 2.56][tier]
    const s = 0.91 + rnd() * 0.17
    const angle = tier > 2 ? (rnd() - 0.5) * 0.85 : (rnd() - 0.5) * 1.86
    return put(k, x, z, tier, radius * s, [0.97, 1.41, 3.25, 4.76, 9.3][tier] * s, angle, s)
  }
  const solids = []
  function building(tier, x, z, kind) {
    solids.push(spawn(tier, x, z, kind))
  }
  if (!ice) {
    for (let i = 0; i < 8; i++) {
      const a = (tau * (i + 0.5)) / 8
      building(3, 13.46 * Math.cos(a), 13.46 * Math.sin(a), i % 2 ? 'hut' : 'canopy')
      building(4, 27.65 * Math.cos(a), 27.65 * Math.sin(a), i % 2 ? 'temple' : 'kapok')
      building(
        3,
        28.35 * Math.cos(a + tau / 16),
        28.35 * Math.sin(a + tau / 16),
        i % 2 ? 'canopy' : 'hut',
      )
    }
    // Additional stone steps set back behind the four gaps in the inner ring.
    for (let i = 0; i < 4; i++) {
      const a = (tau * (i + 0.5)) / 4
      building(4, 17.32 * Math.cos(a), 17.32 * Math.sin(a), 'temple')
    }
  } else {
    for (const side of [-1, 1]) {
      for (const k of [-19, -6, 6, 19]) {
        building(4, side * 29, k, k < 0 ? 'glacier' : 'peak')
        building(4, k, side * 29, k < 0 ? 'peak' : 'glacier')
      }
      for (const k of [-17, 0, 17]) {
        building(3, side * 22, k, k ? 'cabin' : 'igloo')
        building(3, k, side * 22, k ? 'igloo' : 'cabin')
      }
      for (const k of [-1, 1]) {
        building(3, side * 8.2, k * 8.8, k === side ? 'cabin' : 'igloo')
        building(3, side * 15.9, k * 14.8, k === side ? 'igloo' : 'cabin')
      }
    }
  }
  const spots = []
  function place(tier, x, z) {
    const radius = [0.4, 0.55, 0.78][tier]
    if (Math.hypot(x, z) < 1.81) return
    if (solids.some((o) => Math.max(Math.abs(x - o.x), Math.abs(z - o.z)) < o.r + radius + 0.12)) return
    if (!ice && flowers.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < 3.1)) return
    if (spots.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (radius + o.clear) ** 2)) return
    const o = spawn(tier, x, z)
    o.clear = radius
    spots.push(o)
  }
  // Eight paths provide a start in every direction, including keyboard diagonals.
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    for (let j = 0; j < 15; j++) {
      const d = 2 + j * 2.03
      if (ice || d < 32) place(0, Math.cos(a) * d, Math.sin(a) * d)
    }
  }
  if (!ice) {
    for (const [distance, n, tier] of [
      [6, 16, 1],
      [8.53, 28, 0],
      [10.7, 20, 2],
      [16, 36, 1],
      [19.3, 50, 0],
      [21.1, 36, 1],
      [23.5, 35, 2],
      [25, 42, 0],
      [31.7, 52, 2],
    ]) {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) * tau) / n,
          d = distance + (rnd() - 0.5) * 0.59
        place(tier, Math.cos(a) * d, Math.sin(a) * d)
      }
    }
  } else {
    for (const side of [-1, 1])
      for (let n = -14; n <= 14; n++) {
        const u = 2.15 * n
        place(0, u, side * (11.52 + Math.cos(u * 0.28)))
        place(1, side * (4.55 + 0.63 * Math.sin(u * 0.35)), u)
        place(2, side * 18.9, u)
        place(1, u, side * 25.15)
      }
  }
  for (let i = 0; i < 490; i++) {
    const x = rnd() * 62 - 31,
      z = rnd() * 62 - 31
    if (ice ? Math.abs(x) + Math.abs(z) < 50 : Math.hypot(x, z) < 31.8) place(i < 89 ? 2 : i % 2, x, z)
  }
}
export function chasePoint(map, a) {
  // The two loops meet at the star in the middle of Main Street.
  if (map === west) return [24 * Math.sin(a), 13.5 * Math.sin(2 * a)]
  if (map === christmas) {
    const r = 18 - 6 * Math.sin(5 * a)
    return [r * Math.cos(a), r * Math.sin(a)]
  }
  if (map === 3) {
    const d = 18 + 7 * Math.cos(3 * a)
    return [d * Math.cos(a), d * Math.sin(a)]
  }
  if (map === 4) return [26 * Math.cos(a), 13 * Math.sin(a) + 7 * Math.sin(3 * a)]
  if (map === 5) return [22 * Math.sin(2 * a), 18 * Math.sin(3 * a)]
  if (map === 1) {
    // The pineapple dodges in and out of the ring of huts.
    const r = 21 + Math.cos(4 * a) * 3.9
    return [r * Math.cos(a), r * Math.sin(a)]
  }
  // A skating figure eight. Its centre crossing is a shortcut.
  return [25 * Math.cos(a), 17.57 * Math.sin(2 * a)]
}
