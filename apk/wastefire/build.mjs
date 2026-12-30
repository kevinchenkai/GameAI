#!/usr/bin/env node
// 生成《废土重燃》宣传页：中文 zh/、英文 en/，以及按语言跳转的 index.html
// node build.mjs          写出三个页面
// node build.mjs --check  只检查页面是否和源文件一致
import fs from 'node:fs'
const dir = new URL('./', import.meta.url)
const read = (file) => fs.readFileSync(new URL(file, dir), 'utf8')

const release = { apk: 'Wastefire-6913ce3-arm64.apk', version: '0.1.1', build: '6913ce3', size: '66.4 MB' }
const base = 'https://g.ismayday.mobi/apk/wastefire/'

const copy = {
  zh: {
    lang: 'zh-CN', locale: 'zh_CN', other: 'en', name: '废土重燃', logo: [388, 104], chapter: '锈溪荒野',
    title: '废土重燃：徒步出门，开着战车回来 | 安卓战车 RPG',
    description: '安卓横屏战车 RPG《废土重燃》开放试玩。带着半张铜票离开锈溪镇，去矿洞找回第一辆战车，再去会会守路巨炮。',
    ogTitle: '废土重燃，徒步出门，开着战车回来', ogDescription: '安卓横屏战车 RPG，第一篇《锈溪荒野》开放试玩，不用联网。',
    back: '安卓 App', language: '语言', concept: '概念图',
    tagline: '徒步出门，|开着战车回来。',
    intro: '安卓横屏战车 RPG。|试玩版可以玩第一篇《锈溪荒野》，|不用联网。',
    download: '下载试玩版', peek: '先看一段剧情',
    heroAlt: '黄昏的荒野公路上，橙色战车亮着车灯，身后扬起一路沙尘',
    storyTitle: '灯座底下的|半张票',
    storyText: '离家那天，你收拾工具，胳膊碰歪了门灯。灯座底下掉出半张铜票，刻着“白汀，七号乙”。你问父亲：家里还有辆车？',
    storyHint: '画面和台词都来自游戏。点按钮，接着往下演。',
    storyLabel: '剧情片段', progress: '第 {n} 段，共 4 段',
    scenes: [
      ['father', 433, '父亲', '我说的是车库空了。', '我去开回来', '父亲侧过脸，面前是那张刻着“白汀市 七号乙 取车凭证”的铜票'],
      ['barley', 337, '麦穗', '等等，你兜里那张是救援车的取车票。七号乙……这辆车是谁说报废的？', '没人说报废', '机械师麦穗戴着绿色头盔，低头打量那张铜票'],
      ['radio', 400, '车辆保管所', '锈溪修理铺，七号乙拖车已经修好。请凭票到白汀市车辆保管所领取。', '拿票比地图', '冒着黑烟的守路巨炮旁边，收发盒的屏幕上跳着波形'],
      ['map', 400, '锈溪荒野', '铜票按在地图上比了比。白汀那一格，画的全是水。', '回家问父亲', '猎人把铜票按在地图上，标着白汀市的地方是一片蓝色'],
    ],
    endName: '猎人', endText: '父亲会怎么说，得你自己把车开回去问。', again: '从头再看',
    carsTitle: '两辆车，|都要自己开回来',
    carsText: '出门时，你手里只有一根木棍和两份药。',
    mineAlt: '猎人提着灯站在废弃矿洞里，光柱照着检修台上的橙色战车',
    cars: [
      ['hummingbird', 739, 436, '蜂鸟', '听说老矿洞的检修台上，还架着一辆能动的。把它开出来，它就是你的第一辆战车。', '出厂配 37 mm 炮和 7 mm 机枪', '橙色履带战车蜂鸟，炮塔上有一道红色条纹'],
      ['mule', 502, 350, '老骡子', '停在风车镇的工坊，就差一根车轴。找来车轴，麦穗当场给它装上，以后你们一人开一辆。', '出厂配双联机枪', '墨绿色六轮武装卡车老骡子'],
    ],
    garageTitle: '六个位置都能换',
    garageText: '底盘、引擎、火控、主炮、副炮、特殊炮。换之前先看载重，别装超了。',
    garageAlt: '改装界面，正在比较轻型引擎和中型引擎的载重与重量',
    bountyTitle: '办事处贴着|两张悬赏',
    bountyText: '回合制车战。先看清炮口对着谁，再决定开火，还是防御。',
    wanted: '悬赏', reward: '赏金',
    bounties: [
      ['lurker', 618, 465, '泥沼潜伏者', '盘踞河滩，双爪连抓，喷酸腐蚀装甲。怕火，怕电。', '1,200 G', '主炮要省着打，副炮不限弹药。', '河滩战斗：蜂鸟对着泥沼潜伏者，下方是主炮、副炮、防御等指令'],
      ['cannon', 754, 489, '守路巨炮', '守着东区风口的路。重炮先锁定再开火，被锁定的人要防御。装甲厚，耐火。', '2,800 G', '重炮锁定了猎人。猎人防御，麦穗接着开火。', '守路巨炮的炮口锁定蜂鸟，蜂鸟身上亮起防御标记，老骡子在一旁开火'],
    ],
    roadTitle: '不打仗的时候，|也有路要赶',
    road: [
      ['road', 1600, 720, '两辆车一起上路，刚开出风车镇。', '俯视的红土荒野，蜂鸟和老骡子停在风车镇外的车位上'],
      ['town', 1280, 576, '锈溪镇。补给、买装备、接悬赏，出了东门就是荒野。', '锈溪镇街道，修理铺、装备店和办事处围着一块车坪'],
      ['map', 1280, 576, '在地图上选好去处，跟着引导走就行。', '锈溪镇的区域地图，右侧列出医疗点、办事处、装备店和牵引服务'],
    ],
    riverTitle: '每样旧东西，|都有第二份工作',
    riverText: '大旱过后，长汀河沿岸的人把电梯拆成绞盘，把消防车改成装甲水罐。',
    riverCaption: '概念图。试玩版的故事发生在锈溪荒野。',
    riverAlt: '黄昏的大河边，左岸是用旧电梯改成的绞盘，右岸一辆红色消防车改成的水罐车正在取水',
    cityTitle: '票上的城市，|早就沉在水下。', cityText: '广播却说，车修好了，请来取。',
    cityAlt: '湖面下是一条被淹没的街道，远处有一盏路灯还亮着',
    ticketTop: '锈溪荒野', ticketBottom: '安卓 arm64，66.4 MB',
    wechat: '微信里不能直接下载。点右上角的菜单，选“在浏览器打开”。',
    note: '这是试玩版，第一篇还在打磨。已装过试玩版的，直接安装即可，存档会保留。',
    facts: [
      ['版本', `${release.version}，构建 ${release.build}`],
      ['系统', '仅支持 arm64 手机。只在 Android 14 和 17 的模拟器上完整测过'],
      ['玩法', '横屏，单机，中文和英文'],
      ['权限', '没有申请任何权限，不用联网'],
      ['安装包', '66.4 MB，下载可能要几分钟。系统询问时，允许浏览器安装应用即可'],
    ],
    credits: '使用 <a href="https://godotengine.org/license" rel="noopener">Godot Engine</a> 制作（MIT 许可）。标题字使用 HarmonyOS Sans，西文使用 <a href="../assets/ChakraPetch-OFL.txt">Chakra Petch</a>。标明概念图的画面由 OpenAI 图像模型绘制，其余画面来自游戏。',
    links: ['安卓 App', 'Codex Games'], records: '网站备案信息',
  },
  en: {
    lang: 'en', locale: 'en_US', other: 'zh', name: 'Wastefire', logo: [524, 92], chapter: 'Rust Creek Wilds',
    title: 'Wastefire: leave on foot, come home in a tank | Android tank RPG',
    description: 'Wastefire is a landscape tank RPG for Android, now open for playtesting. Leave Rust Creek with half a brass ticket, bring back your first tank from the mine, then face the Warden Cannon.',
    ogTitle: 'Wastefire: leave on foot, come home in a tank', ogDescription: 'A landscape tank RPG for Android. Chapter one, Rust Creek Wilds, is open for playtesting and needs no connection.',
    back: 'Android apps', language: 'Language', concept: 'Concept art',
    tagline: 'Leave on foot.| Come home in a tank.',
    intro: 'A landscape tank RPG for Android. The playtest covers chapter one, Rust Creek Wilds, and needs no connection.',
    download: 'Download playtest', peek: 'See how it starts',
    heroAlt: 'An orange tank with its headlights on, trailing dust along a desert road at dusk',
    storyTitle: 'Half a ticket under the lamp',
    storyText: 'You are packing to leave when your arm knocks the door lamp crooked. Half a brass ticket drops from under its base, stamped “White Shoal, 7-B.” You ask your father: we have another truck?',
    storyHint: 'These scenes and lines come straight from the game. Press the button to play on.',
    storyLabel: 'Story scenes', progress: 'Scene {n} of 4',
    scenes: [
      ['father', 433, 'Father', 'I said the garage is empty.', 'I’ll go bring it back', 'Father looks away from a brass claim ticket stamped White Shoal 7-B'],
      ['barley', 337, 'Barley', 'Hold on. That’s a claim ticket for a rescue truck in your pocket. 7-B… Who said that truck was scrapped?', 'Nobody said it was scrapped', 'Barley, a mechanic in a green helmet, studies the brass ticket'],
      ['radio', 400, 'Vehicle Depot', 'Rust Creek Repair Shop: tow truck 7-B has been repaired. Please bring your ticket to the White Shoal Vehicle Depot to collect it.', 'Check the ticket on the map', 'A waveform jumps on the relay box beside the smoking Warden Cannon'],
      ['map', 400, 'Rust Creek Wilds', 'You hold the brass ticket against the map. The square marked White Shoal is nothing but water.', 'Go home and ask Father', 'The hunter holds the ticket to a map where White Shoal is solid blue'],
    ],
    endName: 'Hunter', endText: 'To hear what Father says, you’ll have to drive home and ask him.', again: 'Watch again',
    carsTitle: 'Two vehicles, both yours to bring home',
    carsText: 'You set out with a wooden club and two doses of medicine.',
    mineAlt: 'The hunter lifts a lantern in an abandoned mine, where a shaft of light falls on an orange tank',
    cars: [
      ['hummingbird', 739, 436, 'Hummingbird', 'Word is there’s still a rig that runs, up on the service bay in the old mine. Drive it out and it’s your first tank.', 'Starts with a 37 mm Cannon and a 7 mm MG', 'Hummingbird, an orange tracked tank with a red stripe on its turret'],
      ['mule', 502, 350, 'Old Mule', 'Parked in the Windmill Town workshop, one axle short. Find the axle and Barley fits it on the spot. After that, you each drive your own.', 'Starts with a Twin MG', 'Old Mule, a dark green six-wheeled gun truck'],
    ],
    garageTitle: 'Six slots to refit',
    garageText: 'Chassis, engine, FCS, main gun, sub gun and special. Check the load before you swap, and don’t go over.',
    garageAlt: 'The refit screen comparing the load and weight of a light and a medium engine',
    bountyTitle: 'Two notices at the Bounty Office',
    bountyText: 'Battles are turn-based. See who the gun is aimed at, then decide whether to fire or guard.',
    wanted: 'Bounty', reward: 'Reward',
    bounties: [
      ['lurker', 618, 465, 'Bog Lurker', 'Holds the riverbank. Strikes twice with its claws and sprays acid that eats armor. Fears fire and electricity.', '1,200 G', 'Main gun rounds are limited. The sub gun never runs dry.', 'Riverbank battle: Hummingbird faces the Bog Lurker, with Main Gun, Sub Gun and Guard orders below'],
      ['cannon', 754, 489, 'Warden Cannon', 'Guards the Windgap road in the East Reach. Its heavy gun locks on before it fires, so whoever is locked should guard. Thick armor, resists fire.', '2,800 G', 'The heavy gun has locked on to the hunter, who guards this round.', 'The Warden Cannon locks on to Hummingbird, which shows a guard marker, with Old Mule close behind'],
    ],
    roadTitle: 'Between fights, there’s road to cover',
    road: [
      ['road', 1600, 720, 'Both vehicles on the move, just outside Windmill Town.', 'Top-down red desert, with Hummingbird and Old Mule parked outside Windmill Town'],
      ['town', 1280, 576, 'Rust Creek. Stock up, gear up and take a bounty. The wilds start at the East Gate.', 'The streets of Rust Creek, with the repair shop, Outfitter and Bounty Office around a parking pad'],
      ['map', 1280, 576, 'Pick a place on the map and follow the guide there.', 'The Rust Creek area map, listing the Clinic, Bounty Office, Outfitter and Tow Service'],
    ],
    riverTitle: 'Everything old has a second job',
    riverText: 'After the great drought, people along the river turned elevators into winches and fire trucks into armored water tankers.',
    riverCaption: 'Concept art. The playtest takes place in Rust Creek Wilds.',
    riverAlt: 'A wide river at dusk, with a winch built from an old elevator on the left bank and a red fire truck rebuilt as a water tanker on the right',
    cityTitle: 'The city on the ticket sank long ago.', cityText: 'So why does the radio say your truck is ready to collect?',
    cityAlt: 'A drowned street under a still lake, with one street lamp still glowing in the distance',
    ticketTop: 'Rust Creek Wilds', ticketBottom: 'Android arm64, 66.4 MB',
    wechat: 'WeChat blocks this download. Tap the menu in the top right corner and open this page in your browser.',
    note: 'This is a playtest, and chapter one is still being polished. If you have an earlier playtest, install over it and your saves stay.',
    facts: [
      ['Version', `${release.version}, build ${release.build}`],
      ['Requires', 'An arm64 phone. Fully tested only on Android 14 and 17 emulators'],
      ['Format', 'Landscape, single-player, English and Chinese'],
      ['Permissions', 'Asks for none, and needs no connection'],
      ['Size', '66.4 MB, which may take a few minutes to download. If Android asks, allow your browser to install apps'],
    ],
    credits: 'Made with <a href="https://godotengine.org/license" rel="noopener">Godot Engine</a> (MIT license). Set in <a href="../assets/ChakraPetch-OFL.txt">Chakra Petch</a>. Pictures marked as concept art were made with an OpenAI image model. The rest come from the game.',
    links: ['Android apps', 'Codex Games'], records: 'ICP filing information',
  },
}

const css = read('page.css'), js = read('page.js')
const icon = '<link rel="icon" type="image/png" href="ASSETS/icon-1.png" />'

// 有竖线的按竖线分成词组，没有的按单词，换行只发生在它们之间
const phrases = (text) => (text.includes('|') ? text.split('|') : text.split(/(?= )/)).map((part) => `${part.startsWith(' ') ? ' ' : ''}<span>${part.trim()}</span>`).join('')
// 编号和口径不拆行
const keep = (text) => text.replaceAll('7-B', '<span class="nb">7-B</span>').replace(/(\d) mm/g, '$1\u00a0mm')

const page = (l) => {
  const t = copy[l], a = '../assets/', apk = `../../${release.apk}`
  const img = (file, w, h, alt, extra = 'loading="lazy"') => `<img src="${a}${file}-1.webp" width="${w}" height="${h}" ${extra} decoding="async" alt="${alt}" />`
  const art = (wide, small, w, h, alt, extra) => `<picture><source media="(max-width: 760px)" srcset="${a}${small}-1.webp" />${img(wide, w, h, alt, extra)}</picture>`
  const langs = ['zh', 'en'].map((k) => `<a href="../${k}/" lang="${copy[k].lang}" hreflang="${copy[k].lang}" data-lang="${k}"${k === l ? ' aria-current="true"' : ''}>${k === 'zh' ? '中文' : 'EN'}</a>`).join('')
  const scenes = t.scenes.map(([file, h, name, line, button, alt], i) => `
          <li${i ? '' : ' class="on"'}>
            ${img(`story-${file}-${l}`, 1600, h, alt)}
            <div class="panel"><h3>${name}</h3><p>${keep(line)}</p><button type="button" class="btn">${button}</button></div>
          </li>`).join('')
  const cars = t.cars.map(([file, w, h, name, text, guns, alt]) => `
        <li class="car ${file}">${img(`art-${file}`, w, h, alt)}<h3>${name}</h3><p>${text}</p><p class="guns">${keep(guns)}</p></li>`).join('')
  const bounties = t.bounties.map(([file, w, h, name, text, reward, caption, alt]) => `
        <li class="bounty ${file}">
          <div class="poster"><p class="wanted">${t.wanted}</p>${img(`art-${file}`, w, h, '')}<h3>${name}</h3><p>${text}</p><p class="reward"><span>${t.reward}</span> ${reward}</p></div>
          <figure class="screen">${img(`screen-${file}-${l}`, 1280, 576, alt)}<figcaption>${caption}</figcaption></figure>
        </li>`).join('')
  const road = t.road.map(([file, w, h, caption, alt]) => `
        <figure class="screen">${img(`screen-${file}-${l}`, w, h, alt)}<figcaption>${caption}</figcaption></figure>`).join('')
  return `<!DOCTYPE html>
<!-- 由 build.mjs 生成，请改 build.mjs、page.css 或 page.js -->
<html lang="${t.lang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta http-equiv="Content-Security-Policy" content="upgrade-insecure-requests" />
  <meta name="theme-color" content="#5b4684" />
  <title>${t.title}</title>
  <meta name="description" content="${t.description}" />
  <link rel="canonical" href="${base}${l}/" />
  <link rel="alternate" hreflang="zh-CN" href="${base}zh/" />
  <link rel="alternate" hreflang="en" href="${base}en/" />
  <link rel="alternate" hreflang="x-default" href="${base}" />
  ${icon.replace('ASSETS', '../assets')}
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Codex Games" />
  <meta property="og:url" content="${base}${l}/" />
  <meta property="og:title" content="${t.ogTitle}" />
  <meta property="og:description" content="${t.ogDescription}" />
  <meta property="og:image" content="${base}assets/share-${l}-1.jpg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="${t.locale}" />
  <meta name="twitter:card" content="summary_large_image" />
  <script>document.documentElement.classList.add('js')</script>
  <link rel="preload" as="image" type="image/webp" href="${a}hero-tall-1.webp" media="(max-width: 760px)" />
  <link rel="preload" as="image" type="image/webp" href="${a}hero-wide-1.webp" media="(min-width: 760.1px)" />
  <style>
${css.replaceAll('CHAKRA_RANGE', l === 'zh' ? 'U+20-7E' : 'U+20-7E, U+A0, U+2013-2026').replaceAll('ASSETS', '../assets').trim()}
  </style>
</head>
<body>
  <header class="top">
    <a class="back" href="https://g.ismayday.mobi/apk/"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8 1 3 6l5 5" /></svg>${t.back}</a>
    <nav class="lang" aria-label="${t.language}">${langs}</nav>
  </header>
  <main>
    <section class="hero">
      ${art('hero-wide', 'hero-tall', 1920, 1080, t.heroAlt, 'fetchpriority="high"')}
      <canvas class="embers" aria-hidden="true"></canvas>
      <div class="hero-copy">
        <h1><img src="${a}logo-${l}-1.svg" width="${t.logo[0]}" height="${t.logo[1]}" alt="${t.name}" /></h1>
        <p class="plate"><span>${t.chapter}</span></p>
        <p class="tagline">${phrases(t.tagline)}</p>
        <p class="intro">${l === 'zh' ? phrases(t.intro) : t.intro}</p>
        <p class="actions"><a class="btn" href="${apk}" download>${t.download}</a><a class="btn steel" href="#story">${t.peek}</a></p>
        <p class="wechat" hidden>${t.wechat}</p>
      </div>
      <p class="concept">${t.concept}</p>
    </section>

    <section class="story" id="story" aria-labelledby="t-story">
      <div class="wrap">
        <h2 id="t-story">${phrases(t.storyTitle)}</h2>
        <p class="lead">${keep(t.storyText)}</p>
        <ol class="reel" aria-label="${t.storyLabel}" data-progress="${t.progress}">${scenes}
          <li class="end">
            <div class="panel"><h3>${t.endName}</h3><p>${t.endText}</p><a class="btn" href="${apk}" download>${t.download}</a><button type="button" class="btn steel">${t.again}</button></div>
          </li>
        </ol>
        <p class="hint">${t.storyHint}</p>
      </div>
    </section>

    <section class="cars" aria-labelledby="t-cars">
      <div class="wrap">
        <div class="cars-head">
          <div><h2 id="t-cars">${phrases(t.carsTitle)}</h2><p class="lead">${t.carsText}</p></div>
          <figure class="mine">${img('mine', 1400, 933, t.mineAlt)}<figcaption>${t.concept}</figcaption></figure>
        </div>
        <ul class="pair">${cars}
        </ul>
        <div class="garage">
          <div><h3>${t.garageTitle}</h3><p>${t.garageText}</p></div>
          <figure class="screen">${img(`screen-garage-${l}`, l === 'zh' ? 1200 : 1280, l === 'zh' ? 540 : 576, t.garageAlt)}</figure>
        </div>
      </div>
    </section>

    <section class="board" aria-labelledby="t-board">
      <div class="wrap">
        <h2 id="t-board">${phrases(t.bountyTitle)}</h2>
        <p class="lead">${t.bountyText}</p>
        <ul class="bounties">${bounties}
        </ul>
      </div>
    </section>

    <section class="road" aria-labelledby="t-road">
      <div class="wrap">
        <h2 id="t-road">${phrases(t.roadTitle)}</h2>
        <div class="shots">${road}
        </div>
      </div>
    </section>

    <section class="river" aria-labelledby="t-river">
      <div class="wrap">
        <h2 id="t-river">${phrases(t.riverTitle)}</h2>
        <p class="lead">${t.riverText}</p>
      </div>
      <figure>${art('river', 'river-small', 1920, 1080, t.riverAlt)}<figcaption>${t.riverCaption}</figcaption></figure>
    </section>

    <section class="city" id="download" aria-labelledby="t-city">
      <div class="lake">
        ${art('sunken-wide', 'sunken-tall', 1920, 1080, t.cityAlt)}
        <div class="city-copy">
          <h2 id="t-city">${phrases(t.cityTitle)}</h2>
          <p class="lead">${t.cityText}</p>
          <a class="ticket" href="${apk}" download>
            <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" /><circle cx="32" cy="32" r="25" stroke-dasharray="1.5 3.4" /><circle class="sun" cx="32" cy="23" r="8" /><path d="M13 39q4.75-5 9.500 0t9.500 0 9.500 0 9.500 0M17 47q3.750-4 7.500 0t7.500 0 7.500 0 7.500 0" /></svg>
            <span class="ticket-text"><small>${t.ticketTop}</small><b>${t.download}</b><small>${t.ticketBottom}</small></span>
          </a>
          <p class="wechat" hidden>${t.wechat}</p>
        </div>
        <p class="concept">${t.concept}</p>
      </div>
      <div class="wrap facts">
        <p>${t.note}</p>
        <dl>${t.facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      </div>
    </section>
  </main>
  <footer>
    <div class="wrap">
      <p class="credits">${t.credits}</p>
      <p class="links"><a href="https://g.ismayday.mobi/apk/">${t.links[0]}</a><a href="https://g.ismayday.mobi/">${t.links[1]}</a></p>
      <p class="links" aria-label="${t.records}"><a href="https://ismayday.mobi/" rel="noopener">Seta Chen</a><a href="https://beian.miit.gov.cn/" rel="noopener">京ICP备18049801号</a><a href="https://beian.miit.gov.cn/" rel="noopener">京ICP备18049801号-1</a></p>
    </div>
  </footer>
  <script>
${js.trim()}
  </script>
</body>
</html>
`
}

// 不带语言的地址：按 codex-games-lang 或浏览器语言跳到对应页面，规则与 /apk 和首页一致
const entry = `<!DOCTYPE html>
<!-- 由 build.mjs 生成 -->
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Wastefire 废土重燃</title>
  <meta name="description" content="${copy.en.description}" />
  <link rel="canonical" href="${base}" />
  <link rel="alternate" hreflang="zh-CN" href="${base}zh/" />
  <link rel="alternate" hreflang="en" href="${base}en/" />
  ${icon.replace('ASSETS', 'assets')}
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${base}" />
  <meta property="og:title" content="${copy.en.ogTitle}" />
  <meta property="og:description" content="${copy.en.ogDescription}" />
  <meta property="og:image" content="${base}assets/share-en-1.jpg" />
  <meta name="twitter:card" content="summary_large_image" />
  <script>
    (() => {
      const preferred = (navigator.languages || [navigator.language]).find((tag) => /^(zh|en)\\b/i.test(tag)) || 'en'
      let lang = /^zh/i.test(preferred) ? 'zh' : 'en'
      try { lang = localStorage.getItem('codex-games-lang') || lang } catch { /* 存储被禁用时按浏览器语言 */ }
      location.replace((lang === 'zh' ? 'zh/' : 'en/') + location.hash)
    })()
  </script>
  <style>body { margin: 0; min-height: 100vh; display: grid; place-content: center; gap: 16px; background: #2f1c33; font: 18px/1.6 system-ui, sans-serif; text-align: center; } a { color: #fff0cb; }</style>
</head>
<body>
  <a href="zh/" lang="zh-CN">废土重燃 中文页</a>
  <a href="en/">Wastefire in English</a>
</body>
</html>
`

const outputs = { 'zh/index.html': page('zh'), 'en/index.html': page('en'), 'index.html': entry }
let stale = 0
for (const [file, html] of Object.entries(outputs)) {
  const url = new URL(file, dir)
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(url) || fs.readFileSync(url, 'utf8') !== html) { console.error(`需要重新生成 ${file}`); stale = 1 }
  } else { fs.mkdirSync(new URL('./', url), { recursive: true }); fs.writeFileSync(url, html) }
}
process.exit(stale)
