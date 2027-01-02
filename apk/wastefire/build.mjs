#!/usr/bin/env node
// 生成《废土重燃》宣传页：中文 zh/、英文 en/，以及按语言跳转的 index.html
// node build.mjs          写出三个页面
// node build.mjs --check  只检查页面是否和源文件一致
import fs from 'node:fs'
const dir = new URL('./', import.meta.url)
const read = (file) => fs.readFileSync(new URL(file, dir), 'utf8')

const release = { apk: 'Wastefire-Dev-6f58743-arm64.apk', version: '0.1.3', build: '6f58743', size: '71.5 MB' }
const base = 'https://g.ismayday.mobi/apk/wastefire/'

const copy = {
  zh: {
    lang: 'zh-CN', locale: 'zh_CN', other: 'en', name: '废土重燃', logo: [388, 104], chapter: '锈溪荒野',
    title: '废土重燃：五篇主线剧情介绍，第一篇开放试玩 | 安卓战车 RPG',
    description: '安卓横屏战车 RPG《废土重燃》的五篇主线介绍。你带着半张铜票出门，替家里取回一辆拖车，最后要替一座城搬家。第一篇《锈溪荒野》开放试玩。',
    ogTitle: '废土重燃，徒步出门，开着战车回来', ogDescription: '出门取一辆车，最后替一座城搬家。五篇主线介绍，第一篇《锈溪荒野》开放试玩。',
    back: '安卓 App', language: '语言', concept: '概念图',
    tagline: '徒步出门，|开着战车回来。',
    intro: '安卓横屏战车 RPG，一共五篇主线。|第一篇《锈溪荒野》现在就能玩，|不用联网。',
    download: '下载试玩版', peek: '看五篇主线',
    heroAlt: '黄昏的荒野公路上，橙色战车亮着车灯，身后扬起一路沙尘',
    worldTitle: '出门取一辆车，|最后替一座城搬家',
    worldText: [
      '四十三年前，一场旱灾加上断电，断了长汀河沿岸的供应。活下来的人把电梯拆成绞盘，把消防车改成装甲水罐，把客车架在断桥上当铺面。',
      '你是锈溪镇修理铺家的孩子，靠接悬赏挣钱。父亲有半张铜票，能去白汀市取回家里的七号拖车。可白汀十二年前就被水淹了，名册上登记的人口是零。',
    ],
    sagaTitle: '沿河往上开，|五篇主线',
    sagaText: '第一篇已经做好，可以试玩。后面四篇是策划大纲，做的时候可能会调整。',
    spoiler: '下面会讲到后面的剧情。', skip: '想自己去发现，先看第一篇怎么玩',
    mapLabel: '五篇主线的路线图', places: ['桥市', '鸣铁岭'],
    playable: '可以试玩', planned: '策划中',
    chapters: [
      { no: '第一篇', name: '锈溪荒野', text: [
        '离家那天，你胳膊碰歪了门灯，灯座底下掉出半张铜票，刻着“白汀，七号乙”。父亲不愿多说，只叫你先去北边矿洞，把那台小的开回来。',
        '你从矿洞开出战车蜂鸟，在风车镇和机械师麦穗搭伙，又打掉了风口的守路巨炮。冒烟的炮座里却响起广播：七号拖车修好了，请凭票来取。',
        '回家一问，父亲才承认，发大水那年他用七号拖过一间诊所。诊所的人上了岸，车架裂了，车就留在了白汀。',
      ] },
      { no: '第二篇', name: '盐风邮路', alt: '白得刺眼的盐地上，一辆红色邮车竖着卡在沟里，电线上挂满铝饭盒，橙色战车停在旁边给它供电', text: [
        '盐地白得刺眼，一辆红色邮车竖着卡在风蚀沟里。同行罗满斗抢走了最后一班领路车，你只能自己找路，再把战车停过去给邮车供电，拨通白汀的电话。',
        '电话那头真有人接。报务员丁响手里那封公函盖着“无人”，收件人却正在电话里说话。白汀一直有人住，是有人把它从名册上注销了。',
        '铁颚商团冲进转信塔，拆走白汀申诉的线路，只留下催你取车的广播。首领顾长河点亮了断电的诊所，又递来一张高价委托，请你护送七号出库。背面的小字，把“车已交付”和“场地已清空”印在了同一栏。',
      ], says: [['白汀来电', '麻烦等一下，我这儿有个轮胎挡着门。']] },
      { no: '第三篇', name: '断桥|与空山', lead: '进山有两条路，走通一条就能到白汀。另一条以后也能回来走。',
        roads: [
          ['bridge', '桥市', '报废的公交车在断桥上首尾相接，成了一条街。铁颚占了运车台，拦下带着白汀门牌的旅客。你把车停在收费岛，从车厢爬下桥腹，徒步打过去。', '黄昏的断桥上停满旧公交车，车窗里亮着灯，猎人正往桥下的钢梁爬'],
          ['ridge', '鸣铁岭', '铁轨绕着山盘旋，装甲列车正把拆解夹具往山上运。你开车沿检修道追上去，截下武装尾车，救出被扣的司机。麦穗在旧车堆里认出了师父的铭牌，还有自己当年的拆车签名。', '黑色山体上铁轨盘旋，装甲列车冒着浓烟上山，橙色战车在旁边的便道上追赶'],
        ],
        text: [
          '两条路都查到同一个晚上。十二年前发大水，大坝原定十一点开闸分洪。为了等一间诊所和一列末班车脱险，坝上拖了四十分钟。',
          '闸门最后没能打开，低处的旧城被淹。后来，各家的记录都抹掉了这四十分钟。',
        ], says: [['坝务队长严汛', '上次我等了四十分钟。']] },
      { no: '第四篇', name: '白汀|照常营业', alt: '湖面上用浮箱和旧驳船拼成的街道，诊所、修理铺和鱼摊挨在一起，码头停着一辆灰蓝色拖车，水下能看见旧城的斑马线和电车', text: [
        '旧城沉在水下，街坊把门牌钉在浮屋上，诊所、修理台和早市照常营业。保管员何照翻开十二本账簿：每年都有人替你家交停车费，今年这笔，是拿鱼抵的。',
        '盖章，取车，七号终于能开回家。可这张救援单，也是旧城最后一道拆除禁令。单子一结，顾长河就递上早已备好的拆城令，要放低水位，拆走水底的发电机。',
        '你回头下到半淹的旧银行，找到当年的录音。那晚有两个人求坝上再等一等，其中一个是父亲。',
      ], says: [['调度台', '白汀市。登记人口，零。'], ['何照', '等一下。我这边排着队呢。']] },
      { no: '第五篇', name: '四十分钟', alt: '暴雨夜的坝顶，橙色战车亮着灯，迎面是一台鲸鱼形状的巨型拆解机器，身后的山路上排着一长串车灯', text: [
        '暴雨夜，你领着一队空车上山接人。顾长河开着拆解堡垒食铁鲸堵住坝顶，抢开了主闸。严汛合上应急制动，只够再撑四十分钟。',
        '打倒食铁鲸，还有封河工长。这台无人机械只认旧工单，反复报“人数零”。丁响拿着门牌簿，在电台里一条街一条街地点名。每有一条街应答，它就得停下来复核，你趁这时开火。',
      ], says: [['封河工长', '复核，鱼街。登记人数，零。'], ['何照', '白汀市车辆保管所，何照。'], ['封河工长', '请报人数。'], ['何照', '请稍等。排到门外了。']] },
    ],
    endingTitle: '人救下了，|街怎么办',
    endingText: '水在退，炉街、铃街、鱼街三条浮街快要搁在断楼上。怎么救，由你决定。',
    keeps: '保住', costs: '代价',
    endings: [
      ['高岸新街', '运粮的铁路，和一条完整的浮街。', '另外两条街的人搬上高岸，老街没了。', '愿意把一辆参战的战车锁在旧堤上当锚，就能多保一条街。车以后可以领回来。'],
      ['三街出航', '三条街一起漂进深水新湾。', '分洪冲毁谷底的铁路，锈溪的冬粮要靠你护运。', ''],
    ],
    endingNote: '两种结局之后，都能继续在荒野上跑。不想往前走了，也可以回家退休，故事就停在那里。',
    storyHint: '第一篇的四幕，画面和台词都来自游戏。点按钮，接着往下演。',
    storyLabel: '剧情片段', progress: '第 {n} 段，共 4 段',
    scenes: [
      ['father', 433, '父亲', '我说的是车库空了。', '我去开回来', '父亲侧过脸，面前是那张刻着“白汀市 七号乙 取车凭证”的铜票'],
      ['barley', 337, '麦穗', '等等，你兜里那张是救援车的取车票。七号乙……这辆车是谁说报废的？', '没人说报废', '机械师麦穗戴着绿色头盔，低头打量那张铜票'],
      ['radio', 400, '车辆保管所', '锈溪修理铺，七号乙拖车已经修好。请凭票到白汀市车辆保管所领取。', '拿票比地图', '冒着黑烟的守路巨炮旁边，收发盒的屏幕上跳着波形'],
      ['map', 400, '锈溪荒野', '铜票按在地图上比了比。白汀那一格，画的全是水。', '回家问父亲', '猎人把铜票按在地图上，标着白汀市的地方是一片蓝色'],
    ],
    endName: '锈溪荒野', endText: '这四幕都在第一篇里，现在就能玩。', again: '从头再看',
    carsTitle: '两辆车，|都要自己开回来',
    carsText: '试玩版从锈溪镇开始。出门时，你手里只有一根木棍和两份药。',
    mineAlt: '猎人提着灯站在废弃矿洞里，光柱照着检修台上的橙色战车',
    cars: [
      ['hummingbird', 739, 436, '蜂鸟', '听说老矿洞的检修台上，还架着一辆能动的。把它开出来，它就是你的第一辆战车。', '出厂配 37 mm 炮和 7 mm 机枪', '橙色履带战车蜂鸟，炮塔上有一道红色条纹'],
      ['mule', 502, 350, '老骡子', '停在风车镇的工坊，就差一根车轴。找来车轴，麦穗当场给它装上，以后你们一人开一辆。', '出厂配双联机枪', '墨绿色六轮武装卡车老骡子'],
    ],
    garageTitle: '六个位置都能换',
    garageText: '底盘、引擎、火控、主炮、副炮、特殊炮。换之前先看载重，别装超了。',
    garageAlt: '强化店界面，列出蜂鸟六个位置能换的部件、价格和换上后的变化',
    bountyTitle: '办事处贴着|两张悬赏',
    bountyText: '回合制车战。先看清炮口对着谁，再决定开火，还是防御。',
    wanted: '悬赏', reward: '赏金',
    bounties: [
      ['lurker', 618, 465, '泥沼潜伏者', '盘踞河滩，双爪连抓，喷酸腐蚀装甲。怕火，怕电。', '1,200 G', '主炮要省着打，副炮不限弹药。', '河滩战斗：蜂鸟对着泥沼潜伏者，下方是主炮、副炮、防御等指令'],
      ['cannon', 754, 489, '守路巨炮', '守着东区风口的路。重炮先锁定再开火，被锁定的人要防御。装甲厚，耐火。', '2,800 G', '重炮锁定了猎人。猎人防御，麦穗接着开火。', '守路巨炮的炮口锁定蜂鸟，蜂鸟身上亮起防御标记，老骡子在一旁开火'],
    ],
    roadTitle: '不打仗的时候，|也有路要赶',
    road: [
      ['road', 1600, 720, '两辆车一起上路，刚开出风车镇。', '俯视的红土荒野，蜂鸟开在前面，老骡子跟着，刚离开风车镇'],
      ['town', 1280, 576, '锈溪镇。补给、买装备、接悬赏，出了东门就是荒野。', '锈溪镇街道，修理铺、装备店和办事处围着一块车坪'],
      ['map', 1280, 576, '在地图上选好去处，跟着引导走就行。', '锈溪镇的区域地图，右侧列出医疗点、办事处、装备店和牵引服务'],
    ],
    riverAlt: '黄昏的大河边，左岸是用旧电梯改成的绞盘，右岸一辆红色消防车改成的水罐车正在取水',
    cityTitle: '先从|第一篇开始', cityText: '取车票已经在你兜里了。',
    cityAlt: '湖面下是一条被淹没的街道，远处有一盏路灯还亮着',
    ticketTop: '锈溪荒野', ticketBottom: `安卓 arm64，${release.size}`,
    wechat: '微信里不能直接下载。点右上角的菜单，选“在浏览器打开”。',
    note: '这是试玩版，只有第一篇，还在打磨。后面四篇还没有开发。装好后名字是“废土重燃 Dev”，和之前的 0.1.1 是两个应用：可以同时装，但存档不互通，要从新档开始。',
    facts: [
      ['版本', `${release.version}，构建 ${release.build}`],
      ['系统', '仅支持 arm64 手机。只在 Android 14 和 17 的模拟器上完整测过'],
      ['玩法', '横屏，单机，中文和英文'],
      ['权限', '只申请震动，不用联网'],
      ['安装包', `${release.size}，下载可能要几分钟。系统询问时，允许浏览器安装应用即可`],
      ['试玩记录', '第一次打开会问你要不要开启。记录只留在手机里，不会自动发送'],
    ],
    credits: '使用 <a href="https://godotengine.org/license" rel="noopener">Godot Engine</a> 制作（MIT 许可）。标题字使用 HarmonyOS Sans，西文使用 <a href="../assets/ChakraPetch-OFL.txt">Chakra Petch</a>。标明概念图的画面由 OpenAI 图像模型绘制，其余画面来自游戏。',
    links: ['安卓 App', 'Codex Games'], records: '网站备案信息',
  },
  en: {
    lang: 'en', locale: 'en_US', other: 'zh', name: 'Wastefire', logo: [524, 92], chapter: 'Rust Creek Wilds',
    title: 'Wastefire: the story in five chapters, chapter one playable now | Android tank RPG',
    description: 'The story of Wastefire, a landscape tank RPG for Android, in five chapters. You leave home to collect a tow truck and end up moving a whole city. Chapter one, Rust Creek Wilds, is open for playtesting.',
    ogTitle: 'Wastefire: leave on foot, come home in a tank', ogDescription: 'You leave home to collect a truck and end up moving a whole city. The story in five chapters, with chapter one open for playtesting.',
    back: 'Android apps', language: 'Language', concept: 'Concept art',
    tagline: 'Leave on foot.| Come home in a tank.',
    intro: 'A landscape tank RPG for Android in five chapters. Chapter one, Rust Creek Wilds, is playable now, no connection needed.',
    download: 'Download playtest', peek: 'See all five chapters',
    heroAlt: 'An orange tank with its headlights on, trailing dust along a desert road at dusk',
    worldTitle: 'You set out to collect a truck. You end up moving a city.',
    worldText: [
      'Forty-three years ago, drought and blackouts cut off every town along the river. The survivors turned elevators into winches, fire trucks into armored water tankers, and buses parked on a broken bridge into shops.',
      'You grew up in the repair shop in Rust Creek and earn your keep hunting bounties. Your father has half a brass ticket that can claim the family tow truck, 7-B, from a city called White Shoal. But White Shoal went under twelve years ago, and the register lists its population as zero.',
    ],
    sagaTitle: 'Five chapters, all the way upriver',
    sagaText: 'Chapter one is finished and open for playtesting. The other four are story outlines, and details may change as we build them.',
    spoiler: 'Spoilers for later chapters below.', skip: 'Rather find out yourself? See how chapter one plays',
    mapLabel: 'Route map of the five chapters', places: ['Bridge Market', 'Ironsong Ridge'],
    playable: 'Playable now', planned: 'In planning',
    chapters: [
      { no: 'Chapter one', name: 'Rust Creek Wilds', text: [
        'The day you leave home, your arm knocks the door lamp crooked and half a brass ticket drops out, stamped “White Shoal, 7-B.” Your father won’t say much. He only tells you to bring back the little rig from the mine up north first.',
        'You drive the tank Hummingbird out of the mine, team up with Barley, a mechanic in Windmill Town, and take down the Warden Cannon at Windgap. Then a voice comes from the smoking wreck: tow truck 7-B has been repaired, please bring your ticket.',
        'Back home, your father finally admits it. The year of the flood, he used 7-B to tow a clinic. Its people got ashore, but the frame cracked, and the truck stayed in White Shoal.',
      ] },
      { no: 'Chapter two', name: 'Salt Wind Mail Road', alt: 'A red mail truck stands nose down in a gully on a blinding white salt flat, lunch boxes hang from the wires, and the orange tank is parked beside it to supply power', text: [
        'The salt flats are blinding white, and a red mail truck stands nose down in a gully. Luo Mandou, a rival hunter, has driven off with the last guide car, so you find your own way, park your tank to power the mail truck, and call White Shoal.',
        'Someone picks up. The operator, Ding Xiang, is holding an official letter stamped “no one at this address,” and the person it was addressed to is on the line. People never stopped living in White Shoal. Somebody struck it off the register.',
        'The Iron Jaw Company storms the relay tower and tears out the line White Shoal uses to appeal. It leaves only the broadcast telling you to collect your truck. Its boss, Gu Changhe, gets the lights back on in a clinic, then offers you good money to escort 7-B out. The small print on the back puts “vehicle delivered” and “site cleared” in the same box.',
      ], says: [['A call from White Shoal', 'One moment, please. There’s a tire blocking my door.']] },
      { no: 'Chapter three', name: 'Broken Bridge, Hollow Mountain', lead: 'Two roads lead into the mountains, and either one gets you to White Shoal. You can come back for the other later.',
        roads: [
          ['bridge', 'Bridge Market', 'Scrapped buses parked nose to tail have turned a broken bridge into a street. Iron Jaw has seized the vehicle lift and is stopping travelers who carry White Shoal door plates. You park at the toll island, climb down through a bus into the girders, and fight your way across on foot.', 'Old buses with lit windows fill a broken bridge at dusk while the hunter climbs down into the girders'],
          ['ridge', 'Ironsong Ridge', 'The railway spirals around the mountain, and an armored train is hauling demolition claws up it. You chase it along the service track, cut off the armed rear car and free the drivers held on board. In a heap of old wrecks, Barley finds her teacher’s nameplate, and her own signature from the days when she stripped vehicles for parts.', 'An armored train trailing smoke climbs a spiral railway on a black mountain while the orange tank gives chase on a side track'],
        ],
        text: [
          'Both roads lead back to the same night. In the flood twelve years ago, the dam was due to open its spillway at eleven. To let a clinic and the last train get clear, it waited forty minutes.',
          'By then the gate would not open, and the low city drowned. Afterward, everyone’s records left those forty minutes out.',
        ], says: [['Yan Xun, who runs the dam', 'Last time, I waited forty minutes.']] },
      { no: 'Chapter four', name: 'White Shoal, Open as Usual', alt: 'A street of houses on pontoons and old barges, with a clinic, a workshop and a fish stall, a gray-blue tow truck on the jetty, and a drowned crossing and tram visible under the water', text: [
        'The old city lies underwater. Its people nailed their door plates to floating houses, and the clinic, the workshop and the morning market are open as usual. He Zhao, who runs the vehicle depot, opens twelve ledgers. Every year, somebody paid your family’s parking fee. This year it was paid in fish.',
        'One stamp and 7-B is yours to drive home. But that rescue order was also the last thing protecting the old city from demolition. The moment it closes, Gu Changhe files the order he had ready: lower the water and strip out the generators below.',
        'You turn back and go down into the half-flooded bank, where you find a recording from that night. Two people begged the dam to wait. One of them was your father.',
      ], says: [['Dispatch', 'White Shoal. Registered population, zero.'], ['He Zhao', 'One moment. I’ve got a line of people here.']] },
      { no: 'Chapter five', name: 'Forty Minutes', alt: 'On top of the dam in a night storm, the orange tank faces a huge whale-shaped demolition machine, with a long line of headlights on the mountain road behind it', text: [
        'On a night of heavy rain, you lead a convoy of empty trucks up the mountain to bring people out. Gu Changhe blocks the top of the dam with the Iron Whale, a demolition fortress, and forces the main gate open. Yan Xun throws the emergency brake. It will hold for forty minutes.',
        'Beat the Iron Whale and the River Foreman is still coming. This unmanned machine only follows its old work order, and it keeps reporting “headcount, zero.” Ding Xiang takes a book of door plates and calls the roll over the radio, street by street. Each time a street answers, the machine has to stop and recount, and that is when you fire.',
      ], says: [['River Foreman', 'Recount, Fish Street. Registered headcount, zero.'], ['He Zhao', 'White Shoal Vehicle Depot, He Zhao speaking.'], ['River Foreman', 'State your headcount.'], ['He Zhao', 'Please hold. The line’s out the door.']] },
    ],
    endingTitle: 'The people are safe. What about their streets?',
    endingText: 'The water is falling, and three floating streets, Forge, Bell and Fish, are about to run aground on the ruins below. How you save them is up to you.',
    keeps: 'You save', costs: 'It costs',
    endings: [
      ['New Streets on High Ground', 'The grain railway, and one floating street in one piece.', 'The people of the other two streets move to high ground, and their old streets are gone.', 'Chain down one of the tanks you fought in as an anchor on the old dike, and you save a second street. You can claim the tank back later.'],
      ['Three Streets Set Sail', 'All three streets drift together into a new deep-water bay.', 'The released water destroys the railway in the valley, and you’ll have to escort Rust Creek’s winter grain.', ''],
    ],
    endingNote: 'After either ending you can keep roaming the wilds. If you’d rather stop sooner, go home and retire, and the story ends there.',
    storyHint: 'Four scenes from chapter one, with art and lines straight from the game. Press the button to play on.',
    storyLabel: 'Story scenes', progress: 'Scene {n} of 4',
    scenes: [
      ['father', 433, 'Father', 'I said the garage is empty.', 'I’ll go bring it back', 'Father looks away from a brass claim ticket stamped White Shoal 7-B'],
      ['barley', 337, 'Barley', 'Hold on. That’s a claim ticket for a rescue truck in your pocket. 7-B… Who said that truck was scrapped?', 'Nobody said it was scrapped', 'Barley, a mechanic in a green helmet, studies the brass ticket'],
      ['radio', 400, 'Vehicle Depot', 'Rust Creek Repair Shop: tow truck 7-B has been repaired. Please bring your ticket to the White Shoal Vehicle Depot to collect it.', 'Check the ticket on the map', 'A waveform jumps on the relay box beside the smoking Warden Cannon'],
      ['map', 400, 'Rust Creek Wilds', 'You hold the brass ticket against the map. The square marked White Shoal is nothing but water.', 'Go home and ask Father', 'The hunter holds the ticket to a map where White Shoal is solid blue'],
    ],
    endName: 'Rust Creek Wilds', endText: 'All four scenes are in chapter one, and you can play it now.', again: 'Watch again',
    carsTitle: 'Two vehicles, both yours to bring home',
    carsText: 'The playtest starts in Rust Creek. You set out with a wooden club and two doses of medicine.',
    mineAlt: 'The hunter lifts a lantern in an abandoned mine, where a shaft of light falls on an orange tank',
    cars: [
      ['hummingbird', 739, 436, 'Hummingbird', 'Word is there’s still a rig that runs, up on the service bay in the old mine. Drive it out and it’s your first tank.', 'Starts with a 37 mm Cannon and a 7 mm MG', 'Hummingbird, an orange tracked tank with a red stripe on its turret'],
      ['mule', 502, 350, 'Old Mule', 'Parked in the Windmill Town workshop, one axle short. Find the axle and Barley fits it on the spot. After that, you each drive your own.', 'Starts with a Twin MG', 'Old Mule, a dark green six-wheeled gun truck'],
    ],
    garageTitle: 'Six slots to refit',
    garageText: 'Chassis, engine, FCS, main gun, sub gun and special. Check the load before you swap, and don’t go over.',
    garageAlt: 'The Tuning Shop, showing a part for each of Hummingbird’s six slots, with its price and what it would change',
    bountyTitle: 'Two notices at the Bounty Office',
    bountyText: 'Battles are turn-based. See who the gun is aimed at, then decide whether to fire or guard.',
    wanted: 'Bounty', reward: 'Reward',
    bounties: [
      ['lurker', 618, 465, 'Bog Lurker', 'Holds the riverbank. Strikes twice with its claws and sprays acid that eats armor. Fears fire and electricity.', '1,200 G', 'Main gun rounds are limited. The sub gun never runs dry.', 'Riverbank battle: Hummingbird faces the Bog Lurker, with Main Gun, Sub Gun and Guard orders below'],
      ['cannon', 754, 489, 'Warden Cannon', 'Guards the Windgap road in the East Reach. Its heavy gun locks on before it fires, so whoever is locked should guard. Thick armor, resists fire.', '2,800 G', 'The heavy gun has locked on to the hunter, who guards this round.', 'The Warden Cannon locks on to Hummingbird, which shows a guard marker, with Old Mule close behind'],
    ],
    roadTitle: 'Between fights, there’s road to cover',
    road: [
      ['road', 1600, 720, 'Both vehicles on the move, just outside Windmill Town.', 'Top-down red desert, with Hummingbird in front and Old Mule behind, just leaving Windmill Town'],
      ['town', 1280, 576, 'Rust Creek. Stock up, gear up and take a bounty. The wilds start at the East Gate.', 'The streets of Rust Creek, with the repair shop, Outfitter and Bounty Office around a parking pad'],
      ['map', 1280, 576, 'Pick a place on the map and follow the guide there.', 'The Rust Creek area map, listing the Clinic, Bounty Office, Outfitter and Tow Service'],
    ],
    riverAlt: 'A wide river at dusk, with a winch built from an old elevator on the left bank and a red fire truck rebuilt as a water tanker on the right',
    cityTitle: 'Start with chapter one', cityText: 'The ticket is already in your pocket.',
    cityAlt: 'A drowned street under a still lake, with one street lamp still glowing in the distance',
    ticketTop: 'Rust Creek Wilds', ticketBottom: `Android arm64, ${release.size}`,
    wechat: 'WeChat blocks this download. Tap the menu in the top right corner and open this page in your browser.',
    note: 'This is a playtest of chapter one, which is still being polished. The other four chapters are not in development yet. It installs as “Wastefire Dev,” a separate app from the earlier 0.1.1. You can keep both, but saves don’t carry over, so you’ll start a new game.',
    facts: [
      ['Version', `${release.version}, build ${release.build}`],
      ['Requires', 'An arm64 phone. Fully tested only on Android 14 and 17 emulators'],
      ['Format', 'Landscape, single-player, English and Chinese'],
      ['Permissions', 'Vibration only. No connection needed'],
      ['Size', `${release.size}, which may take a few minutes to download. If Android asks, allow your browser to install apps`],
      ['Playtest log', 'The game asks the first time you open it. The log stays on your phone and is never sent automatically'],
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
  // 游戏截图整组重拍，整组改编号
  const img = (file, w, h, alt, extra = 'loading="lazy"') => `<img src="${a}${file}-${file.startsWith('screen-') ? 2 : 1}.webp" width="${w}" height="${h}" ${extra} decoding="async" alt="${alt}" />`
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
  const says = (c) => (c.says ? `
          <dl class="says">${c.says.map(([who, line]) => `<div><dt>${who}</dt><dd>${line}</dd></div>`).join('')}</dl>` : '')
  const scene = (file, alt) => `
      <figure class="scene">${art(file, `${file}-small`, 1920, 1080, alt, 'loading="lazy"')}<figcaption>${t.concept}</figcaption></figure>`
  const outline = (c, i) => `
      <div class="wrap outline">
        <div class="ch-head"><h2 id="t-ch${i}"><small>${c.no}</small> ${phrases(c.name)}</h2><p class="state${i === 1 ? ' ready' : ''}">${i === 1 ? t.playable : t.planned}</p></div>
        <div class="ch-text">${c.lead ? `<p>${c.lead}</p>` : c.text.map((text) => `<p>${keep(text)}</p>`).join('')}</div>${c.roads ? '' : says(c)}
      </div>`
  const [c1, c2, c3, c4, c5] = t.chapters
  const stops = t.chapters.map((c, i) => `<li class="s${i + 1}"><a href="#ch${i + 1}"><small>${c.no}</small>${c.name.replace('|', '')}</a></li>`).join('')
  const endings = t.endings.map(([name, keeps, costs, extra]) => `
          <li><h4>${name}</h4><dl><dt>${t.keeps}</dt><dd>${keeps}</dd><dt>${t.costs}</dt><dd>${costs}</dd></dl>${extra ? `<p>${extra}</p>` : ''}</li>`).join('')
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
        <p class="actions"><a class="btn" href="${apk}" download>${t.download}</a><a class="btn steel" href="#saga">${t.peek}</a></p>
        <p class="wechat" hidden>${t.wechat}</p>
      </div>
      <p class="concept">${t.concept}</p>
    </section>

    <section class="world" aria-labelledby="t-world">
      <div class="wrap">
        <h2 id="t-world">${phrases(t.worldTitle)}</h2>
        <div class="world-text">${t.worldText.map((text) => `<p>${keep(text)}</p>`).join('')}</div>
      </div>
      <figure class="scene">${art('river', 'river-small', 1920, 1080, t.riverAlt)}<figcaption>${t.concept}</figcaption></figure>
    </section>

    <section class="saga" id="saga" aria-labelledby="t-saga">
      <div class="wrap">
        <div class="saga-head">
          <h2 id="t-saga">${phrases(t.sagaTitle)}</h2>
          <div><p>${t.sagaText}</p><p>${t.spoiler} <a class="jump" href="#play">${t.skip}</a></p></div>
        </div>
        <nav class="map" aria-label="${t.mapLabel}">
          <svg class="wide" viewBox="0 0 1180 420" aria-hidden="true">
            <path class="water" d="M884 0C846 52 872 86 852 120V310C878 344 848 380 872 420H1180V0Z" />
            <path class="wave" d="M896 84q9-8 18 0t18 0M1096 60q9-8 18 0t18 0M910 356q9-8 18 0t18 0 18 0M1010 330q9-8 18 0t18 0 18 0M1096 372q9-8 18 0t18 0 18 0M1112 214q9-8 18 0t18 0" />
            <path class="stream" d="M852 214C780 186 700 116 600 94S420 40 330 108 180 296 0 330" />
            <path class="hills" d="M476 392l22-34 16 22 10-14 20 26M252 92l24-36 18 24 12-16 24 28M420 170l16-24 12 16 16-20 20 28" />
            <path class="dam" d="M852 116V314" />
            <path class="route" d="M130 120C186 216 262 250 350 250M350 250C440 236 500 118 600 94S790 128 852 188M350 250C440 268 500 326 600 325S790 300 852 240M852 188C900 128 960 102 1035 104M1035 104C1140 226 1000 306 872 220" />
            <path class="arrow" d="M886 212l-16 7 10 14" />
            <g class="pins"><circle cx="130" cy="120" r="9" class="here" /><circle cx="350" cy="250" r="9" /><circle cx="600" cy="94" r="9" /><circle cx="600" cy="325" r="9" /><circle cx="852" cy="214" r="9" /><circle cx="1035" cy="104" r="9" /></g>
          </svg>
          <svg class="tall" viewBox="0 0 350 680" aria-hidden="true">
            <path class="water" d="M0 0H350V176C318 168 292 200 262 190H88C60 200 30 172 0 184Z" />
            <path class="wave" d="M24 44q8-7 16 0t16 0 16 0M36 128q8-7 16 0t16 0M286 140q8-7 16 0t16 0" />
            <path class="stream" d="M132 192C126 250 92 310 75 362S60 460 0 500" />
            <path class="hills" d="M284 420l20-32 16 20 12-14 14 22M18 270l16-24 12 16 16-20M290 262l14-22 12 16 14-18 14 22M190 630l20-32 16 20 12-14 20 26" />
            <path class="dam" d="M86 190H264" />
            <path class="route" d="M82 596C78 530 120 484 175 482M175 482C120 476 80 440 75 362S96 240 122 194M175 482C230 476 270 440 275 362S250 240 222 194M222 194C250 150 262 100 226 66M226 66C130 70 130 130 172 180" />
            <path class="arrow" d="M154 172l19 10 1-20" />
            <g class="pins"><circle cx="82" cy="596" r="8" class="here" /><circle cx="175" cy="482" r="8" /><circle cx="75" cy="362" r="8" /><circle cx="275" cy="362" r="8" /><circle cx="175" cy="190" r="8" /><circle cx="226" cy="66" r="8" /></g>
          </svg>
          <ol>${stops}</ol>
          <span class="place p1">${t.places[0]}</span><span class="place p2">${t.places[1]}</span>
        </nav>
      </div>
    </section>

    <section class="chapter c1" id="ch1" aria-labelledby="t-ch1">${outline(c1, 1)}
      <div class="wrap" id="story">
        <ol class="reel" aria-label="${t.storyLabel}" data-progress="${t.progress}">${scenes}
          <li class="end">
            <div class="panel"><h3>${t.endName}</h3><p>${t.endText}</p><a class="btn" href="${apk}" download>${t.download}</a><button type="button" class="btn steel">${t.again}</button></div>
          </li>
        </ol>
        <p class="hint">${t.storyHint}</p>
      </div>
    </section>

    <section class="chapter c2" id="ch2" aria-labelledby="t-ch2">${scene('salt', c2.alt)}${outline(c2, 2)}
    </section>

    <section class="chapter c3" id="ch3" aria-labelledby="t-ch3">${outline(c3, 3)}
      <div class="roads">${c3.roads.map(([file, name, text, alt]) => `
        <div class="${file}"><figure class="scene">${img(file, 1200, 800, alt)}<figcaption>${t.concept}</figcaption></figure><div class="road-text"><h3>${name}</h3><p>${text}</p></div></div>`).join('')}
      </div>
      <div class="night"><div class="wrap">
          <div class="ch-text">${c3.text.map((text) => `<p>${text}</p>`).join('')}</div>${says(c3)}
      </div></div>
    </section>

    <section class="chapter c4" id="ch4" aria-labelledby="t-ch4">${outline(c4, 4)}${scene('street', c4.alt)}
    </section>

    <section class="chapter c5" id="ch5" aria-labelledby="t-ch5">${outline(c5, 5)}${scene('dam', c5.alt)}
      <div class="wrap ending">
        <h3>${phrases(t.endingTitle)}</h3>
        <p>${t.endingText}</p>
        <ul>${endings}
        </ul>
        <p>${t.endingNote}</p>
      </div>
    </section>

    <section class="cars" id="play" aria-labelledby="t-cars">
      <div class="wrap">
        <div class="cars-head">
          <div><h2 id="t-cars">${phrases(t.carsTitle)}</h2><p class="lead">${t.carsText}</p></div>
          <figure class="mine">${img('mine', 1400, 933, t.mineAlt)}<figcaption>${t.concept}</figcaption></figure>
        </div>
        <ul class="pair">${cars}
        </ul>
        <div class="garage">
          <div><h3>${t.garageTitle}</h3><p>${t.garageText}</p></div>
          <figure class="screen">${img(`screen-garage-${l}`, 1280, 576, t.garageAlt)}</figure>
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
