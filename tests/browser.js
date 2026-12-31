'use strict';
// Optional end-to-end regression using Playwright + a local Chromium installation.
// No external pages, personal profile, fixture files or uploads.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const {file,bundle}=require('../build.cjs');
const home=require('../src/home'),layout=require('../src/layout'),measure=require('../src/measure'),rf=require('../src/engine'),search=require('../src/search');
const art=path.resolve(process.env.WIFI_QA_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'router-lab-check-')));
fs.mkdirSync(art,{recursive:true});
process.env.TMP=process.env.TEMP=art;
const {chromium}=require('playwright');
const url=pathToFileURL(file).href;
const out={passes:[],failures:[],errors:[],requests:[],metrics:{},workers:0};
const f=(n)=>path.join(art,n);
function write(){fs.writeFileSync(f('test-summary.json'),JSON.stringify(out,null,2))}
async function start(){
 assert.equal(fs.readFileSync(file,'utf8'),bundle(),'Please rebuild with node build.cjs');
 const browser=await chromium.launch({headless:true,executablePath:process.env.WIFI_CHROMIUM||undefined,artifactsDir:art,timeout:18000});
 out.chromium=browser.version();
 console.log('Chromium',out.chromium);
 async function check(name,task,width=1440,height=900,mobile=false){
  const ctx=await browser.newContext({acceptDownloads:true,viewport:{width,height},hasTouch:mobile,isMobile:mobile,locale:'zh-CN',offline:true});
  const p=await ctx.newPage();
  const t0=Date.now();
  let stage=name;
  try{
   p.setDefaultTimeout(3750);
   p.on('worker',()=>out.workers++);
   p.on('pageerror',e=>{out.errors.push([stage,(e.stack||e.message).slice(0,850)]);console.log('PAGE ERROR',stage,e.message.slice(0,170))});
   p.on('console',m=>{if(m.type()==='error')out.errors.push([stage,m.text().slice(0,300)])});
   p.on('dialog',d=>d.accept().catch(()=>{}));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))out.requests.push(r.url())});
   const sleep=ms=>p.waitForTimeout(ms);
   const sel=k=>'[data-act="'+k+'"]',field=k=>'[data-field="'+k+'"]';
   const click=async(k,scope='')=>{stage=name+' / '+k;await p.locator(scope+' '+sel(k)+':visible').first().click()};
   const by=k=>p.locator('#dialog '+field(k));
   const panel=async()=>await p.innerText('#panel');
   const take=async(n,opts={})=>{await sleep(65);await p.screenshot({path:f(n+'.png'),...opts})};
   const wait=async(k,timeout=7000)=>{await p.locator(sel(k)+':visible').first().waitFor({timeout})};
   const val=async(k,x)=>{await by(k).fill(String(x))};
   const submit=async()=>{await p.locator('#confirm').click();await p.waitForSelector('#dialog',{state:'hidden',timeout:2100})};
   const load=async(data)=>{const content=JSON.stringify(data);await p.setInputFiles('#openProject',{name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(content)});await sleep(190)};
   const upload=async(value)=>{await p.setInputFiles('#openData',{name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from(value)});await p.waitForSelector('dialog[open] #confirm')};
   const preset=async(key)=>{await click('projects');await click('examples');await click('preset:'+key);await sleep(145)};
   const save=async(action='save')=>{
    const [d]=await Promise.all([p.waitForEvent('download',{timeout:6500}),click(action)]);
    const pth=await d.path();return fs.readFileSync(pth);
   };
   const cart=async(x=.5,y=.5,selector='#map')=>{
    const b=await p.locator(selector).boundingBox();
    if(mobile)await p.touchscreen.tap(b.x+b.width*x,b.y+b.height*y);
    else await p.mouse.click(b.x+b.width*x,b.y+b.height*y);
   };
   const checkWidth=async()=>{
    const sizes=await p.evaluate(()=>({w:innerWidth,body:document.body.scrollWidth,side:document.querySelector('#panel').scrollWidth,sideW:document.querySelector('#panel').clientWidth,bodyH:document.body.scrollHeight,screen:innerHeight}));
    assert.ok(sizes.body<=sizes.w+2,JSON.stringify(sizes));assert.ok(sizes.side<=sizes.sideW+2,JSON.stringify(sizes));return sizes;
   };
   const diag=async()=>await p.locator('#dialogTitle').innerText();
   await p.goto(url,{waitUntil:'load'});await sleep(140);
   if(!(await panel()).includes('全屋预测'))throw Error('Startup not complete');
   await task({p,ctx,sleep,click,field,by,sel,panel,take,wait,val,submit,load,upload,preset,save,cart,checkWidth,diag,mobile});
   out.passes.push(name);
   console.log('PASS',name,Date.now()-t0,'ms');
  }catch(e){
   const data=await p.evaluate(()=>['toast','dialogError','dialogTitle','panel'].map(id=>document.getElementById(id)?.innerText.slice(0,180))).catch(()=>[]);
   out.failures.push([name,stage,e.message.slice(0,490),data]);
   console.log('FAIL',stage,e.message.slice(0,190),JSON.stringify(data).slice(0,200));
   await p.screenshot({path:f('fail-'+name+'.png')}).catch(()=>{});
  }finally{write();await ctx.close()}
 }
 try{
 await check('initial',async({p,take,click,wait,panel,save,checkWidth,sleep})=>{
  await take('desktop');out.metrics.desktop=await checkWidth();
  assert.match(await panel(),/三|主卧床头/);
  await click('path:0');await take('bedroom');assert.match(await panel(),/沿途损耗/);await click('back');
  await click('scenarios');await take('what-if');await p.keyboard.press('Escape');
  await click('run');await wait('apply');await take('suggestion');
  await click('original');await click('proposed');await click('apply');
  const doc=home.validate(JSON.parse((await save()).toString()));
  const m=rf.stats(doc,rf.setup(doc));out.metrics.optimized=m.coverage;assert.ok(m.coverage>90);
  await click('undo');const b=home.validate(JSON.parse((await save()).toString()));assert.ok(rf.stats(b,rf.setup(b)).coverage<m.coverage);
  await click('redo');assert.ok((await panel()).includes(m.coverage.toFixed(1)+'%'));
  assert.equal(require('../src/search').review(doc,doc.aps[0]).blocked,'');
 });
 await check('save-preview',async({p,click,save,wait,take})=>{
  await click('run');await wait('choice:0');await click('original');
  assert.equal(await p.locator('#footActions [data-act="apply"]').count(),0);
  await click('save');const original=home.validate(JSON.parse((await save('local:base')).toString()));
  await click('proposed');await click('save');await take('save-preview');
  const next=home.validate(JSON.parse((await save('local:next')).toString()));
  assert.notDeepEqual(original.aps,next.aps);await click('stopResults');
  assert.deepEqual(home.validate(JSON.parse((await save()).toString())).aps,original.aps);
 });
 await check('wizard',async({p,take,click,panel,save,submit,val,load,by,sleep,checkWidth})=>{
  await click('new');await take('new');
  await p.fill('#description','两层复式，总面积168平，四室两厅两卫，2台路由器');
  await click('local:parse');assert.equal(await by('floors').inputValue(),'2');
  await val('name','实测前的复式');await sleep(170);await take('new2');await submit();
  await click('mode:stack');await take('stack');await click('spin');await click('floor:1');
  await click('tab:edit');await click('levels');await take('floors');await p.keyboard.press('Escape');
  await click('floorAdd');await val('name','阁楼');await submit();await checkWidth();
  const got=home.validate(JSON.parse((await save()).toString()));assert.equal(got.floors.length,3);
  await click('undo');await load(got);assert.match(await p.innerText('#floorTabs'),/阁楼/);
  await click('tab:edit');await click('resize');await val('w',13);await submit();
  const last=home.validate(JSON.parse((await save()).toString()));assert.equal(last.floors[0].w,13);
 });
 await check('editing',async({p,take,click,panel,save,cart,load,sleep,field})=>{
  await load(home.blank(12,8));await click('tool:walls');
  await cart(.34,.36);await cart(.34,.67);await p.keyboard.press('Escape');
  await click('tool:gaps');await cart(.34,.51);assert.match(await panel(),/门窗/);
  await click('tool:items');await take('palette');await click('pickItem:bed');await cart(.66,.52);
  assert.match(await panel(),/双人床/);await click('rotateItem');await take('editing');
  await click('tool:aps');await cart(.61,.32);assert.match(await panel(),/连接主路由的方式/);
  await click('tool:targets');await cart(.32,.4);await click('tab:view');await click('more');await click('tool:sockets');
  await cart(.44,.58);await p.keyboard.press('Escape');
  const doc=home.validate(JSON.parse((await save()).toString()));const f=doc.floors[0];
  assert.equal(f.walls.length,1);assert.equal(f.walls[0].gaps.length,1);
  assert.equal(f.items[0].angle,90);assert.equal(doc.aps.length,2);assert.equal(doc.targets.length,1);assert.equal(f.sockets.length,1);
 });
 await check('per-floor-and-decisions',async({p,take,click,panel,save,submit,by,wait,checkWidth})=>{
  await click('new');await p.fill('#description','一楼90平两室一厅一卫，二楼65平三室一卫，三楼35平露台，2台路由器');
  await click('local:parse');assert.equal(await by('r1_area').inputValue(),'65');await take('floor-preview');await submit();
  const doc=home.validate(JSON.parse((await save()).toString()));assert.equal(doc.floors.length,3);assert.equal(doc.aps.length,2);
  await click('decision');await by('goal').selectOption('floor');await by('cross').check();await submit();await wait('choice:2',15000);
  await take('decisions');assert.match(await panel(),/只挪现有设备/);assert.match(await panel(),/原位加无线中继/);
  await click('choice:1');await click('experiment');await take('experiment');await p.keyboard.press('Escape');
  await click('stopResults');await click('tool:items');await by('facilitySearch').fill('承重柱');
  assert.equal(await p.locator('#photos button').count(),1);await click('pickItem:pillar');await checkWidth();
  await p.keyboard.press('Escape');await click('tab:edit');await click('audit');await take('audit');
 });
 await check('extension',async({p,take,click,preset,submit,wait,save,sleep})=>{
  await preset('duplex');await click('moreAP');await take('constraints');await submit();await wait('choice:1',13000);
  await click('choice:1');await take('extra');await click('export');
  const png=await save('comparePng');assert.equal(png.readUInt32BE(0),0x89504e47);out.metrics.pngBytes=png.length;
  await click('apply');const doc=home.validate(JSON.parse((await save()).toString()));assert.equal(doc.aps.length,3);
 });
 await check('practice',async({p,take,click,panel,save,submit,upload,field})=>{
  await click('tab:data');await click('practice');await take('practice');
  assert.match(await panel(),/模拟/);
  await click('suggest');await click('useSuggest');await p.locator('#dialog [data-field="value"]').fill('-62');await submit();
  const doc=home.validate(JSON.parse((await save()).toString()));assert.equal(doc.samples.length,1);assert.equal(doc.samples[0].demo,false);
  const base=measure.template()+'1.2,1,-65,5,1\r\n2,1,-72,5,1\r\n';
  await upload(base);await submit();const csv=await save('csv');assert.match(csv.toString(),/layout_key/);
  await upload('x_m,y_m,rssi_dbm\n1,1,80');await take('bad-csv');assert.ok(await p.locator('#confirm').isDisabled());
 });
 await check('measure',async({p,take,click,field,load,panel,save,sleep})=>{
  const doc=layout.preset('flat'),f=doc.floors[0];
  for(const [batch,val] of [['B',-70],['C',-63]])for(const delta of [0,-1,1]){
   doc.samples.push(home.reading(doc,0,{x:1,y:1,floor:f.id},val+delta,{site:'床头',batch}));
  }
  await load(doc);await click('tab:data');await p.selectOption(field('v.from'),'B');await p.selectOption(field('v.to'),'C');
  assert.match(await panel(),/平均 \+7 dB/);await take('paired');await click('set:band:6');assert.doesNotMatch(await panel(),/平均 \+7 dB/);
 });
 await check('presets',async({p,take,click,preset,wait,sleep,checkWidth})=>{
  await click('projects');await click('examples');await take('examples');await p.keyboard.press('Escape');
  for(const k of ['studio','ell','long','villa','basement','mesh','dorm']){
   await preset(k);await checkWidth();await click('run');await wait('choice:0',15000);await click('stopResults');
  }
 },1140,750);
 await check('cancel',async({p,take,click,load,panel,sleep,sel})=>{
  const s=layout.make({...layout.spec,floors:6,area:650,bedrooms:11,halls:5,baths:5,apCount:8});await load(s);
  const t=Date.now();await click('run');
  await p.locator(sel('cancel')).click();out.metrics.cancel=Date.now()-t;
  await sleep(530);assert.match(await panel(),/全屋预测/);assert.doesNotMatch(await panel(),/前后比较/);
 });
 await check('enhanced-probe',async({p,click,take,load,panel,save,checkWidth})=>{
  const s=home.blank(12,8),f=s.floors[0];
  Object.assign(s.aps[0],{x:1.5,y:4.89});
  f.walls.push(home.wall({x:6,y:0},{x:6,y:8},'concrete',[{kind:'open',t:.5,width:.9}]));
  s.targets=[home.target(f.id,10.5,4,'门边测试')];await load(s);
  const toggle=p.locator('#enhanced');
  assert.equal(await toggle.isChecked(),false);
  await click('path:0');const classic=await panel();
  assert.doesNotMatch(classic,/门边绕射/);
  await toggle.check();await checkWidth();await take('enhanced-probe');
  assert.match(await panel(),/门边绕射/);assert.match(await panel(),/周围 25 厘米/);
  assert.match(await panel(),/门边测试/);
  await toggle.uncheck();assert.equal(await panel(),classic);
  await toggle.check();
  const doc=home.validate(JSON.parse((await save()).toString()));
  assert.deepEqual(doc,home.validate({...s,enhanced:true}));
  await load(s);assert.equal(await toggle.isChecked(),false);
  await load(doc);assert.ok(await toggle.isChecked());
 },1366,728);
 await check('enhanced-walk-and-search',async({p,click,take,wait,panel,save,val,load,checkWidth})=>{
  const s=layout.preset('flat');s.enhanced=true;
  const model=rf.setup(s),ap=s.aps[0],toggle=p.locator('#enhanced');
  await toggle.check();await take('enhanced-switch');await click('guide');
  // Simulate a known device bias without granting the app any access to phone sensors.
  for(let j=0;j<6;j++){
   const [x,y]=(await p.innerText('#guideWhere')).match(/[0-9.]+/g).slice(0,2).map(Number);
   const raw=rf.power(model,ap,0,{x,y,floor:s.floors[0].id});
   await val('guideDb1',Math.round(raw-5));
   await p.locator('#confirm').click();
  }
  await p.locator('#guideMap').waitFor({state:'hidden'});
  assert.match(await panel(),/修正已启用/);
  assert.match(await panel(),/独立验证 2 处/);await take('enhanced-calibrated');
  const doc=home.validate(JSON.parse((await save()).toString())),m=rf.setup(doc).models[0];
  assert.equal(doc.enhanced,true);assert.equal(doc.samples.length,6);
  assert.equal(m.m,4);assert.equal(m.holdoutCount,2);assert.ok(m.use&&m.holdoutApplied<1);
  const expected=search.run(doc).ranked[0];
  const workers=out.workers;await click('run');await wait('apply',15000);
  assert.ok(out.workers>workers);assert.match(await panel(),/怎样判断稳定性/);
  await take('enhanced-result');await checkWidth();
  await click('original');await click('proposed');await click('apply');
  const applied=home.validate(JSON.parse((await save()).toString()));
  assert.deepEqual(applied.aps,expected.aps);
  assert.deepEqual(applied.samples,doc.samples);
  await toggle.uncheck();const off=home.validate(JSON.parse((await save()).toString()));
  assert.deepEqual(off,home.validate({...applied,enhanced:false}));
  await load(applied);assert.ok(await toggle.isChecked());
  await click('tab:data');assert.match(await panel(),/移机前/);
  await click('guide');const route=p.locator('[data-field="guideSource"]');
  assert.equal(await route.inputValue(),'第一批');
  await route.selectOption('');assert.match(await p.innerText('#guideWhere'),/换位置/);
  await route.selectOption('第一批');assert.match(await p.innerText('#guideWhere'),/原地点复测/);
  const n=await p.locator('#guideNav button').count();
  const moved=rf.setup({...applied,samples:[]});
  assert.ok(n>=4);await take('enhanced-repeat');
  for(let j=0;j<n;j++){
   const [x,y]=(await p.innerText('#guideWhere')).match(/[0-9.]+/g).slice(0,2).map(Number);
   const prior=doc.samples.find(q=>Math.hypot(q.x-x,q.y-y)<.01);
   assert.ok(prior);
   const raw=rf.power(moved,applied.aps[0],0,prior);
   await val('guideDb1',Math.round(raw-5));await val('guideDb2',Math.round(raw-5));
   await p.locator('#confirm').click();
  }
  await p.locator('#guideMap').waitFor({state:'hidden'});
  assert.match(await panel(),/换位置检验/);assert.match(await panel(),/个相同地点平均变化/);
  const replay=home.validate(JSON.parse((await save()).toString()));
  assert.equal(measure.paired(replay,0,'第一批','复测 1').pairs.length,n);
  assert.equal(rf.setup(replay).models[0].holdoutCount,2);
  for(const row of replay.samples.slice(6)){
   const original=doc.samples.find(q=>q.site===row.site);
   assert.equal(original.holdout,row.holdout);
   assert.deepEqual([row.x,row.y,row.z],[original.x,original.y,original.z]);
  }
  out.metrics.calibration={before:m.holdoutBefore,after:m.holdoutApplied};
 },1366,768);
 await check('image',async({p,take,click,save,by,wait,submit,val,cart,sleep})=>{
  const png=await p.evaluate(()=>{
   const cv=document.createElement('canvas');cv.width=900;cv.height=600;const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,900,600);
   c.fillStyle='#191919';c.fillRect(228,45,13,500);c.fillRect(550,45,12,160);c.fillRect(550,294,14,245);c.fillRect(241,350,311,15);
   return cv.toDataURL('image/png').split(',')[1];
  });
  await p.setInputFiles('#openImage',{name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await p.waitForSelector('#photoPreview');await by('dest').selectOption('blank');await click('local:crop');
  await cart(.19,.11,'#photoPreview');await cart(.81,.89,'#photoPreview');await click('local:doCrop');
  await cart(.32,.48,'#photoPreview');await cart(.67,.48,'#photoPreview');await val('len','5');await take('photo');
  await p.locator('#confirm').click();await p.locator('#tracePreview').waitFor();
  await click('local:raw');assert.equal(await p.locator('#rawToggle').textContent(),'显示标记');
  await click('local:raw');await take('trace');await submit();
  const s=home.validate(JSON.parse((await save()).toString()));assert.ok(s.floors[0].bg);assert.ok(s.floors[0].walls.length>=1);
 });
 for(const mobile of [false,true]){
  await check('picture-to-router-'+(mobile?'phone':'desktop'),async({p,click,submit,wait,checkWidth,panel,take,cart,by,save})=>{
   if(mobile)await p.locator('#enhanced').check();
   const png=await p.evaluate(()=>{
    const cv=document.createElement('canvas');cv.width=900;cv.height=600;
    const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,900,600);
    c.fillStyle='#162937';c.fillRect(300,8,12,210);c.fillRect(300,290,12,300);
    c.fillRect(310,208,200,10);c.fillRect(580,208,309,10);
    return cv.toDataURL('image/png').split(',')[1];
   });
   const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.getByRole('button',{name:'导入户型图',exact:true}).click()]);
   await chooser.setFiles({name:'home.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
   await p.locator('#photoPreview').waitFor();assert.equal(await by('dest').inputValue(),'blank');
   await cart(.34,.5,'#photoPreview');await cart(.66,.5,'#photoPreview');
   await p.keyboard.type('6');assert.equal(await by('len').inputValue(),'6');
   assert.ok(await p.evaluate(()=>document.querySelector('#scaleStatus').getBoundingClientRect().bottom<=document.querySelector('.dFoot').getBoundingClientRect().top+1));
   await p.locator('#confirm').click();await p.locator('#tracePreview').waitFor();await checkWidth();await submit();assert.match(await panel(),/已标出/);
   assert.match(await p.innerText('#hint'),/主路由/);await take('pin-'+(mobile?'phone':'desktop'));
   if(mobile){
    assert.ok(await p.locator('#enhanced').isChecked());
    await p.locator('#enhanced').uncheck();await p.locator('#enhanced').check();
    assert.match(await panel(),/临时位置/);
   }
   await click('pinLines','#toolbar');await click('pinLines','#toolbar');
   await cart(.60,.58);await checkWidth();
   assert.equal(await p.locator('#legend.noheat').count(),0);assert.match(await panel(),/在原图上试摆/);
   if(mobile)await click('files');
   const pinned=home.validate(JSON.parse((await save()).toString()));
   assert.equal(pinned.aps.length,1);assert.ok(pinned.aps[0].x>pinned.floors[0].w/2);
   await click('undo');assert.match(await p.innerText('#hint'),/主路由/);await click('redo');
   const add=p.getByRole('toolbar').getByRole('button',{name:'添加第二台路由器'});
   if(mobile)await add.tap();else await add.click();
   await checkWidth();await take('add-'+(mobile?'phone':'desktop'));
   await click('connect:'+(mobile?'wired':'mesh'));await click('run','#floorBar');await wait('choice:1',15000);
   assert.match(await p.innerText('#compareSwitch'),mobile?/网线连接/:/无线连接/);
   await click('apply');await checkWidth();
   assert.equal(await p.evaluate(()=>window.scrollY),0);
   if(mobile)await click('files');
   const doc=home.validate(JSON.parse((await save()).toString()));
   assert.ok(doc.floors[0].walls.length>0);assert.equal(doc.aps.length,2);
   assert.equal(!!doc.enhanced,mobile);
   assert.equal(doc.aps[1].type,mobile?'wired':'mesh');assert.deepEqual(doc.aps[0],pinned.aps[0]);
   await click('undo');assert.ok(await add.isVisible());
  },mobile?390:1366,mobile?844:768,mobile);
 }
 for(const mobile of [false,true]){
  await check('placement-'+(mobile?'touch':'desktop'),async({p,load,click,panel,wait,save,take,checkWidth,sleep})=>{
   const doc=home.blank(10,8),f=doc.floors[0];
   f.walls.push(home.wall({x:3,y:0},{x:3,y:8},'brick',[{kind:'open',width:1,t:.5}]));
   f.walls.push(home.wall({x:7,y:0},{x:7,y:8},'brick',[{kind:'door',width:1,t:.5}]));
   const spot=async(x,y,hover=false)=>{
    const b=await p.locator('#map').boundingBox(),small=b.width<560;
    const k=Math.min((b.width-(small?58:102))/10,(b.height-(small?108:134))/8);
    const u=b.x+b.width/2+7+(x-5)*k,v=b.y+b.height/2+(small?1:0)+(y-4)*k;
    if(hover)await p.mouse.move(u,v);
    else if(mobile)await p.touchscreen.tap(u,v);
    else await p.mouse.click(u,v);
    await sleep(90);
   };
   await load(doc);await click('tab:devices');await click('tool:moveMain');
   assert.match(await panel(),/留出过道/);
   if(!mobile){await spot(3.45,4,true);assert.match(await p.innerText('#tip'),/门口/)}
   await take('doors-'+(mobile?'touch':'desktop'));
   await spot(3.45,4);assert.match(await p.innerText('#toast'),/门口/);
   await click('mark:zones');await spot(4.5,2);await spot(5.5,5.5);
   await click('back','#footActions');await click('mark:clutter');await spot(8.5,5.8);
   const field=p.locator('[data-field="obj.height"]');
   await field.fill('1.9');await field.blur();await checkWidth();
   await click('back','#footActions');await spot(8.5,5.8);assert.match(await p.innerText('#toast'),/杂物/);
   await spot(7.85,5.8);assert.match(await p.innerText('#toast'),/杂物/);
   await p.locator('#autoPlace').click();await wait('choice:0');await take('practical-'+(mobile?'touch':'desktop'));
   assert.match(await panel(),/摆放条件|摆放提醒/);await checkWidth();
   await click('apply');
   if(mobile)await click('files');
   const after=home.validate(JSON.parse((await save()).toString()));
   assert.equal(after.floors[0].items[0].height,1.9);assert.equal(after.floors[0].zones.length,1);
   assert.equal(require('../src/search').review(after,after.aps[0]).blocked,'');
   await load(after);await click('tab:devices');await click('tool:aps');await spot(6.55,4);
   assert.match(await p.innerText('#toast'),/门口/);
  },mobile?390:1366,mobile?844:820,mobile);
 }
 await check('privacy',async({p,click,take,wait,panel,sleep})=>{
  assert.equal(await p.evaluate(()=>localStorage.length),0);await click('privacy');await click('local:on');await sleep(690);
  const data=await p.evaluate(()=>localStorage.getItem('router-lab.v2.draft'));assert.ok(data);
  await p.reload({waitUntil:'load'});await sleep(200);
  await click('privacy');await click('local:off');assert.equal(await p.evaluate(()=>localStorage.length),0);
 });
 await check('print',async({p,click,wait,take,preset,sleep})=>{
  await preset('duplex');await click('run');await wait('apply',12000);
  await p.evaluate(()=>{window.print=()=>{document.body.dataset.printed='yes'}});
  await click('export');await click('report');await p.locator('[data-printed=yes]').waitFor();
  await p.emulateMedia({media:'print'});await take('print');const n=await p.locator('#printout article').count();assert.ok(n>=4);
  const pdf=await p.pdf({preferCSSPageSize:true,printBackground:true});fs.writeFileSync(f('print.pdf'),pdf);
  out.metrics.print={expected:n,actual:(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length};
 });
 for(const [width,height] of [[1440,730],[1024,768],[810,900],[390,844],[320,650]]){
  await check('layout-'+width,async({p,click,take,wait,sleep,save,cart,checkWidth,panel,sel})=>{
   await take('screen'+width);await checkWidth();await click('tool:probe');await cart(.5,.5);assert.match(await panel(),/沿途损耗/);
   await click('back');await click('tab:view');await click('run');await wait('apply');await click('apply');
   if(width<=760){await click('files');const file=JSON.parse((await save()).toString());assert.equal(file.version,2)}
   await click('new');await take('wizard'+width);await p.keyboard.press('Escape');
  },width,height,width<=760);
 }
 }finally{await browser.close();write()}
 if(out.requests.length||out.errors.length||out.failures.length)throw Error('See '+f('test-summary.json'));
 console.log(JSON.stringify(out.metrics));
}
start().catch(e=>{console.error(e.stack?.slice(0,1200)||e.message);process.exitCode=1});
