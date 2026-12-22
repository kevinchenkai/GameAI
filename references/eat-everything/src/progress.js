import { heroes, maps, campaign } from './adventure.js'

// Keep the original storage key so a TestFlight update can read the first release.
export const key = 'eat-everything.adventure.1'
const safe = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0)
const add = (n, value) => Math.min(n + value, Number.MAX_SAFE_INTEGER)
export const rankFloor = (rank) => 250 * (rank - 1) * (rank + 2)
export function rankOf(xp) {
  // 1,000 XP for rank 2. Each following rank needs 500 more XP than the last.
  const rank = Math.floor((Math.sqrt(9 + safe(xp) / 62.5) - 1) / 2)
  const floor = rankFloor(rank)
  return { rank, earned: xp - floor, needed: rankFloor(rank + 1) - floor }
}

const badge = (name, goal, art, xp, field, target = 1) => ({ name, goal, art, xp, field, target })
const islandBadges = [
  'Burger bandit',
  'Jungle king',
  'Ice breaker',
  'Cake thief',
  'Hot stuff',
  'Space ace',
]
export const badges = [
  badge('First bites', 'Eat 25 things', 'burger', 75, 'bites', 25),
  badge('Combo chef', 'Chain 50 bites in one run', 'donut', 150, 'chain', 50),
  badge('Dash diner', 'Eat 100 things while dashing', 'fries', 200, 'dashBites', 100),
  ...campaign.map((m, i) => badge(islandBadges[i], 'Beat ' + m.name, m.boss, 200 + i * 50, i)),
  badge('Fast food', 'Win with 10 seconds left', 'clock', 250, 'spare', 10),
  badge('No rush', 'Win without dashing', 'melon', 300, 'noDash'),
  badge('Bottomless', 'Eat 2,000 things', 'planet', 500, 'bites', 2000),
  ...maps.filter(m => m.bonus).map(m => badge(m.badge, 'Beat ' + m.name, m.boss, 500, m.bonus)),
]
export const progress = (p, b) =>
  Math.min(b.target, typeof b.field === 'number' ? Number(b.field < p.cleared) : p[b.field])
export const unlocked = (p, b) => progress(p, b) === b.target
export const earnedBadges = (p) => badges.filter((b) => unlocked(p, b))
export const clearedMap = (p, i) => maps[i].bonus ? p[maps[i].bonus] === 1 : i < p.cleared
export const heroFor = (map) => heroes.findIndex((h) => h.clear === map)
export const requirement = (type, i) => {
  const hero = type === 'character' && heroes[i]
  return hero.rank ? 'Reach rank ' + hero.rank : 'Beat ' + maps[hero.clear ?? i - 1].name
}
export function permitted(profile, type, i) {
  if (!Number.isInteger(i) || i < 0) return false
  if (type === 'map') return i < maps.length && (!!maps[i].bonus || i <= profile.cleared)
  if (type !== 'character' || !heroes[i]) return false
  const hero = heroes[i]
  return i === 0 || (hero.rank ? rankOf(profile.xp).rank >= hero.rank : hero.clear < profile.cleared)
}
export function select(profile, type, i) {
  if (!permitted(profile, type, i)) return false
  profile[type] = i
  return true
}
export function restore(data, legacy) {
  const profile = {
    xp: safe(data?.xp),
    cleared: Math.min(campaign.length, safe(data?.cleared)),
    christmas: data?.christmas === 1 ? 1 : 0,
    west: data?.west === 1 ? 1 : 0,
    bites: safe(data?.bites),
    dashBites: safe(data?.dashBites),
    chain: safe(data?.chain),
    spare: safe(data?.spare),
    noDash: data?.noDash === 1 ? 1 : 0,
    map: 0,
    character: 0,
    audio: (data?.audio ?? legacy?.audio) !== false,
    shareCounts: data?.shareCounts === true,
  }
  if (data?.xp == null) {
    // Old saves only recorded best scores for wins. Don't invent a bite count or a clear time.
    const old = data?.scores ?? [legacy?.best]
    profile.cleared = 0
    while (profile.cleared < 3 && safe(old[profile.cleared])) profile.cleared++
    profile.xp = profile.cleared * 2000 + earnedBadges(profile).reduce((sum, b) => sum + b.xp, 0)
  }
  select(profile, 'map', data?.map)
  select(profile, 'character', data?.character)
  return profile
}

// Each run carries a receipt. Repeated frames, pauses and retries never pay the same bite twice.
export function startReceipt(profile) {
  return {
    startXP: profile.xp,
    banked: 0,
    bites: 0,
    dashBites: 0,
    badges: [],
    bonus: 0,
    heroes: [],
    first: false,
    next: null,
    finished: false,
  }
}
export function bank(profile, run, receipt) {
  if (receipt.finished || !permitted(profile, 'map', run.map)) return false
  if (run.xp === receipt.banked && !run.finish && !run.expired) return false
  const oldRank = rankOf(profile.xp).rank
  const previous = earnedBadges(profile)
  const oldHeroes = heroes.map((_, i) => permitted(profile, 'character', i))
  profile.xp = add(profile.xp, run.xp - receipt.banked)
  profile.bites = add(profile.bites, run.count - receipt.bites)
  profile.dashBites = add(profile.dashBites, run.dashBites - receipt.dashBites)
  profile.chain = Math.max(profile.chain, run.longest)
  receipt.banked = run.xp
  receipt.bites = run.count
  receipt.dashBites = run.dashBites
  receipt.finished = !!run.finish || run.expired
  if (run.finish) {
    profile.spare = Math.max(profile.spare, Math.floor(run.timeLimit - run.t))
    if (!run.dashes) profile.noDash = 1
    receipt.first = !clearedMap(profile, run.map)
    if (run.stage.bonus) {
      profile[run.stage.bonus] = 1
    } else {
      if (receipt.first) profile.cleared++
      if (run.map + 1 < campaign.length) receipt.next = run.map + 1
    }
  }
  // All milestones are monotonic, so deriving ownership avoids a second, stale list in the save.
  for (const b of badges) {
    if (!unlocked(profile, b) || previous.includes(b)) continue
    receipt.badges.push(b)
    receipt.bonus += b.xp
    profile.xp = add(profile.xp, b.xp)
  }
  oldHeroes.forEach((wasOpen, i) => {
    if (!wasOpen && permitted(profile, 'character', i)) receipt.heroes.push(i)
  })
  if (receipt.first && !run.stage.bonus) {
    select(profile, 'character', heroFor(run.map))
    if (receipt.next !== null) select(profile, 'map', receipt.next)
  }
  return (
    receipt.finished ||
    oldRank !== rankOf(profile.xp).rank ||
    previous.length !== earnedBadges(profile).length
  )
}
