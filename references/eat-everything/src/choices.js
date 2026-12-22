import { heroes, maps, campaign } from './adventure.js'
import { badges, progress, unlocked, earnedBadges, rankOf, permitted, requirement, clearedMap } from './progress.js'

const icon = (id) => '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>'
const image = (src) => '<img alt="" src="' + src + '">'
const num = (n) => n.toLocaleString('en-US')
const heading = (word) => '<h2 id="title">' + word + '</h2>'
const x = '<button class="circle exit" aria-label="Close" data-act="close">' + icon('back') + '</button>'

export function choices(type, profile, world) {
  const isMap = type === 'map',
    shelf = isMap ? maps : heroes
  const order = [...shelf.keys()]
  if (isMap) order.sort((a, b) => Number(!!maps[b].bonus) - Number(!!maps[a].bonus))
  const rows = order
    .map((i) => {
      const item = shelf[i]
      const open = permitted(profile, type, i)
      const active = profile[type] === i
      const label = (isMap && !item.bonus ? i + 1 + '. ' : '') + item.name
      const info = isMap ? item.tip : item.ability
      const statusText = open
        ? isMap
          ? clearedMap(profile, i)
            ? 'Cleared'
            : 'Ready to play'
          : active
            ? 'Selected'
            : 'Choose'
        : requirement(type, i)
      const meta = isMap ? (item.bonus ? 'Special · ' : '') + item.seconds + 's · ' + statusText : statusText
      const status = active ? 'check' : open ? 'start' : 'lock'
      return (
        '<button data-pick="' +
        i +
        '" aria-label="' +
        label +
        '. ' +
        info +
        '. ' +
        meta +
        '" aria-pressed="' +
        active +
        '" class="tile ' +
        (item.bonus ? item.bonus + ' ' : '') + (open ? '' : 'locked') +
        '" style="--tone:' +
        item.bg +
        '">' +
        '<span class="art">' +
        image(isMap ? world.views[i] : world.thumb[i]) +
        '</span>' +
        '<span class="details"><b>' +
        label +
        '</b><small>' +
        info +
        '</small><em>' +
        meta +
        '</em></span>' +
        '<i>' +
        icon(status) +
        '</i></button>'
      )
    })
    .join('')
  return (
    heading(isMap ? 'Levels' : 'Characters') + x + '<div class="shelf ' + type + '">' + rows + '</div>'
  )
}
export function preview(type, i, world) {
  const isMap = type === 'map',
    obj = (isMap ? maps : heroes)[i]
  return (
    heading(obj.name) +
    x +
    '<div class="sample" style="--tone:' +
    obj.bg +
    '">' +
    image(isMap ? world.views[i] : world.thumb[i]) +
    '</div>' +
    '<p>' +
    (isMap ? obj.tip + '. ' + obj.goal + ' You have ' + obj.seconds + ' seconds.' : obj.detail) +
    '</p><p class="lockedText">' +
    icon('lock') +
    requirement(type, i) +
    ' to unlock</p>' +
    '<button class="action" data-act="close">Back</button>'
  )
}
function stamp(b, world) {
  return b.art === 'clock' ? icon('clock') : image(world.stamps[b.art])
}
function xpTrack(profile, receipt = null) {
  const { rank, earned, needed } = rankOf(profile.xp)
  const up = receipt && rankOf(receipt.startXP).rank < rank
  return `<div class="xpTrack${up ? ' ranked' : ''}">
    <div><b>${up ? 'Rank up! ' : ''}Rank ${rank}</b><span>${num(earned)} / ${num(needed)} XP</span></div>
    <div class="rail" role="progressbar" aria-label="XP toward rank ${rank + 1}" aria-valuemin="0" aria-valuenow="${earned}" aria-valuemax="${needed}"><i style="width:${(100 * earned) / needed}%"></i></div>
  </div>`
}
export function achievements(profile, world, receipt) {
  const owned = earnedBadges(profile)
  const next = heroes.find((h) => h.rank > rankOf(profile.xp).rank)
  const list = receipt ? receipt.badges : badges
  const rows = list
    .map((b) => {
      const done = unlocked(profile, b),
        amount = progress(profile, b)
      return `<li class="milestone ${done ? 'earned' : ''}">
      <div class="seal">${stamp(b, world)}${done ? '<i>' + icon('check') + '</i>' : ''}</div>
      <div class="milestoneText"><b>${b.name}</b><small>${b.goal}</small>
        ${!done && b.target > 1 ? `<div class="counter"><div class="rail"><i style="width:${(100 * amount) / b.target}%"></i></div>${num(amount)} / ${num(b.target)}</div>` : ''}
      </div>
      <span class="prize">+${b.xp} XP</span>
    </li>`
    })
    .join('')
  return (
    heading(receipt ? 'New badges' : 'Achievements') +
    x +
    `<div class="passport">${xpTrack(profile)}
    <p>${num(profile.xp)} total XP <span>·</span> ${owned.length} of ${badges.length} badges</p>
    ${receipt ? '' : next ? `<button class="nextHero" data-act="characters">${image(world.thumb[heroes.indexOf(next)])} ${next.name} unlocks at rank ${next.rank} <span>›</span></button>` : ''}</div>
    <ul class="collection">${rows}</ul>` +
    (receipt ? '<button class="action" data-act="close">Back</button>' : '')
  )
}
function rewards(run, profile, award, world) {
  const gained = profile.xp - award.startXP
  const n = award.badges.length
  const badgesLine = n
    ? `<button class="newBadges" data-act="newBadges" aria-label="View new badges">
    <span class="stampRow">${award.badges
      .slice(0, 3)
      .map((b) => stamp(b, world))
      .join('')}</span>
    <span>${n === 1 ? award.badges[0].name : n + ' new badges'}<small>+${num(award.bonus)} XP included</small></span>
    <span>›</span></button>`
    : ''
  const heroesLine = award.heroes
    .map(
      (i) => `<div class="unlocked" style="--tone:${heroes[i].bg}">
    ${image(world.thumb[i])}
    <div><strong>${heroes[i].name} unlocked!</strong><p>${heroes[i].detail}</p></div>
  </div>`,
    )
    .join('')
  return `<p class="won">+${num(gained)} XP</p>${xpTrack(profile, award)}${badgesLine}${heroesLine}`
}
function home() {
  return '<button class="circle" aria-label="Home" data-act="home">' + icon('home') + '</button>'
}
export function timeout(run, profile, award, world) {
  const tip = run.boss ? run.stage.chaseTip : run.stage.tip + '.'
  return `${heading("Time's up!")}
    <p class="where">${run.stage.name} · Size ${run.level + 1} of 6 · ${run.count} ${run.count === 1 ? 'bite' : 'bites'}</p>
    ${rewards(run, profile, award, world)}
    <p class="stats"><strong>XP saved!</strong> ${tip}</p>
    <div class="actions">${home()}<button class="action" data-act="retry">Try again</button></div>`
}
export function results(run, profile, award, world) {
  const next = award.next !== null
  const caption = next
    ? award.first
      ? maps[award.next].name + ' unlocked!'
      : 'Next · ' + maps[award.next].name
    : run.stage.bonus
      ? run.stage.clearText
      : 'All ' + campaign.length + ' islands cleared!'
  return `${heading(run.stage.name + ' eaten!')}
    <p class="stats">${run.count} bites · ${run.longest} in a row · ${(Math.floor(run.t * 10) / 10).toFixed(1)}s</p>
    ${rewards(run, profile, award, world)}
    <p class="new-map">${caption}</p>
    <div class="actions">${home()}<button class="action" data-act="${next ? 'next' : 'replay'}">${next ? 'Next level' : 'Play again'}</button></div>
    ${next ? '<button class="underline" data-act="replay">Replay ' + run.stage.name + '</button>' : ''}`
}
