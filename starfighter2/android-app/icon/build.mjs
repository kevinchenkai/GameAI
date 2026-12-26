// node icon/build.mjs [资源目录]
// 由定稿原画 source.png 生成启动图标、单色主题图标和启动图，共 8 个资源，另存一张遮罩预览到 out/icon-preview.png。
// 默认直接写入 android/app/src/main/res，只覆盖这 8 个文件。需要本机 Chrome 和 cwebp。
import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
const here = dirname(fileURLToPath(import.meta.url))
const res = resolve(process.argv[2] ?? here+'/../android/app/src/main/res')
const preview = resolve(here,'../out/icon-preview.png')
const data = (file, fmt) => 'data:image/'+fmt+';base64,'+readFileSync(file).toString('base64')
const art = data(here+'/source.png','png')
const bg = '#040A15'
const cx=652, cy=604
const launcher=62, splash=57
const densities={mdpi:108,hdpi:162,xhdpi:216,xxhdpi:324,xxxhdpi:432}
const foreground = d=>res+'/mipmap-'+d+'/ic_launcher_foreground.webp'
const start=res+'/drawable-nodpi/splash_ship.webp'
const mono=res+'/drawable/ic_launcher_monochrome.xml'
const background=res+'/drawable/ic_launcher_background.xml'
for(const file of [mono,start,preview,...Object.keys(densities).map(foreground)]) mkdirSync(dirname(file),{recursive:true})
// 108 dp 坐标系，星空与机体保持在同一前景层，避免视差导致断环错位。
// 画布边缘与尾焰分别渐隐。两种布局共用一张已确认的原画。
function layout(span) {
 const k=span/1254
 const ramps=[
  ['left','x2="100%" y2="0%"',[0,1.2,3.6,5.5],[0,.05,.54,1]],
  ['top','x2="0%" y2="100%"',[0,1.6,4.1,6.5],[0,.04,.55,1]],
  ['right','x1="100%" x2="0%" y2="0%"',[0,.65,1.9,3.3],[0,.08,.6,1]],
  ['bottom','x2="0%" y1="100%" y2="0%"',[0,3,8,13],[0,.1,.65,1]]
 ]
 const stops=(pos,vals)=>pos.map((p,i)=>'<stop offset="'+p+'%" stop-color="white" stop-opacity="'+vals[i]+'"/>').join('')
 const rect=' width="1254" height="1254"'
 const def=name=>'<mask id="m'+name+'" maskUnits="userSpaceOnUse" x="0" y="0"'+rect+'><rect'+rect+' fill="url(#'+name+')"/></mask>'
 const rv=span===splash?758:730
 const masks=['left','top','right','bottom','orbit']
 return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 108 108">
 <defs>${ramps.map(([id,dir,ps,vs])=>'<linearGradient id="'+id+'" '+dir+'>'+stops(ps,vs)+'</linearGradient>'+def(id)).join('')}
 <radialGradient id="orbit" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${rv}">${stops([0,594/rv*100,634/rv*100,665/rv*100,701/rv*100,100],[1,1,.95,.64,.12,0])}</radialGradient>${def('orbit')}</defs>
 <g transform="translate(54 54) scale(${k}) translate(-${cx} -${cy})">
 ${masks.map(m=>'<g mask="url(#m'+m+')">').join('')}<image href="${art}"${rect}/>${'</g>'.repeat(masks.length)}</g></svg>`
}
// 单色主题单独绘制。机身挖空座舱和两侧进气口，缩短尾焰，保留双引擎。
const path=[
 'M1017,70 Q963,247 877,489 L943,455 L928,607 L1109,908 L1027,1036 L780,929 L746,990 L604,915 L630,855 L517,908 L454,879 L437,786 L404,847 L267,777 L299,716 L65,628 L146,483 L484,395 L618,303 L605,392 Q800,163 1017,70 Z',
 'M836,280 C930,268 848,500 744,553 C690,581 636,545 659,480 C687,401 779,289 836,280 Z',
 'M527,455 L600,491 L512,647 L438,610 Z',
 'M798,577 L872,614 L790,772 L715,735 Z',
 'M276,815 L372,864 L179,1040 Z',
 'M611,962 L710,1012 L473,1193 Z'
].join(' ')
const k=launcher/1254, tx=54-cx*k, ty=54-cy*k
const header='<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n'
writeFileSync(background,header+`    <path android:fillColor="${bg}" android:pathData="M0,0 H108 V108 H0 Z"/>
</vector>\n`)
writeFileSync(mono,header+`    <group android:translateX="${tx.toFixed(6)}" android:translateY="${ty.toFixed(6)}" android:scaleX="${k.toFixed(9)}" android:scaleY="${k.toFixed(9)}">
        <path android:fillColor="#FFFFFF" android:fillType="evenOdd" android:pathData="${path}"/>
    </group>
</vector>\n`)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--force-color-profile=srgb']})
try {
 const page=await browser.newPage({offline:true})
 const draw=async (width,height,html)=>{
  await page.setViewportSize({width,height})
  await page.setContent('<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0}svg,img{display:block}</style>'+html,{waitUntil:'load'})
  await page.evaluate(async()=>{await Promise.all(Array.from(document.images,i=>i.decode()));await document.fonts.ready})
 }
 const render=async (span,px,files)=>{
  await draw(px,px,`<div style="width:${px}px;height:${px}px">${layout(span)}</div>`)
  const png=await page.screenshot({omitBackground:true})
  for(const [file,w] of files) execFileSync('cwebp',['-quiet','-q','95','-alpha_q','100','-m','6','-resize',String(w),String(w),'-o',file,'--','-'],{input:png})
 }
 await render(launcher,1296,Object.entries(densities).map(([d,w])=>[foreground(d),w]))
 await render(splash,1728,[[start,864]])
 const fg=data(foreground('xxxhdpi'),'webp'),md=data(foreground('mdpi'),'webp'),sp=data(start,'webp')
 const mv=`<svg viewBox="0 0 108 108"><path fill-rule="evenodd" fill="#103b42" transform="translate(${tx} ${ty}) scale(${k})" d="${path}"/></svg>`
 const icon=(d,r,src=fg)=>`<div class="icon" style="width:${d}px;height:${d}px;border-radius:${r}%;background:${src===mv?'#aaf2e6':bg}"><div class="layer">${src===mv?mv:'<img width="100%" src="'+src+'">'}</div></div>`
 const sheet=`<style>
 body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#edf1f6;color:#122438;padding:30px 34px}
 h1{margin:0 0 22px;font-size:24px;letter-spacing:.3px} small{font-size:14px;font-weight:500;color:#50647d;float:right;line-height:32px}
 main{display:grid;grid-template-columns:1fr 298px;gap:22px}
 .row,.sm{display:flex;justify-content:space-evenly;align-items:center;gap:8px}
 .row{background:white;padding:26px 0 21px;border-radius:20px}
 .icon{position:relative;overflow:hidden;flex-shrink:0}
 .layer{position:absolute;width:150%;height:150%;left:-25%;top:-25%}
 .label{text-align:center;margin-top:14px;font-size:14px;font-weight:600}
 .sm{padding:17px 6px;border-radius:14px;margin-top:14px;background:#cfdce9;color:#17374a}
 .dark{background:#15263c;color:#ecf5ff}
 .sm span{width:91px;font-weight:500;font-size:14px}
 .launch{display:grid;place-items:center;background:${bg};border-radius:24px;height:100%;position:relative}
 .launch img{clip-path:circle(33.3333%)}
 .launch span{position:absolute;bottom:26px;font-size:14px;color:#c5d7ef}
 </style><h1>Star Fighter 2　破环突袭<small>Android　·　遮罩模拟</small></h1><main><div>
 <div class="row">${[[50,fg,'圆形'],[24,fg,'圆角方形'],[50,mv,'单色主题']].map(([r,src,s])=>'<div>'+icon(168,r,src)+'<div class="label">'+s+'</div></div>').join('')}</div>
 ${['','dark'].map((v,i)=>'<div class="sm '+v+'"><span>'+(i?'深色':'浅色')+'桌面</span>'+[72,48,40].map(w=>icon(w,50,md)+icon(w,25,md)).join('')+'</div>').join('')}
 </div><div class="launch"><img width="288" src="${sp}"><span>启动页　·　288 dp</span></div></main>`
 await draw(1000,606,sheet)
 await page.screenshot({path:preview})
}finally{await browser.close()}
