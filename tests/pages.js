'use strict';
// Opt-in live check. Only the public HTML and the built-in sample are used.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const site=require('../tools/pages.cjs'),Home=require('../src/home'),RF=require('../src/engine');
const dir=process.env.WIFI_QA_DIR||os.tmpdir();
fs.mkdirSync(dir,{recursive:true});
const out=fs.mkdtempSync(path.join(dir,'pages-'));
const fixture=path.resolve(__dirname,'../示例/可导入的户型图-12米乘8米.png');
const html=site.page();
async function check(browser,mobile){
 const id=mobile?'touch':'desktop',issues=[],requests=[];
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},
  isMobile:mobile,hasTouch:mobile,locale:'zh-CN',acceptDownloads:true});
 const page=await ctx.newPage();
 const saveShot=name=>page.screenshot({path:path.join(out,id+'-'+name+'.png')});
 const button=k=>page.locator('[data-act="'+k+'"]:visible').first();
 const click=async k=>mobile?button(k).tap():button(k).click();
 const save=async()=>{
  if(mobile)await click('files');
  const [dl]=await Promise.all([page.waitForEvent('download'),click('save')]);
  return Home.validate(JSON.parse(fs.readFileSync(await dl.path(),'utf8')));
 };
 const layout=async()=>{
  const overflow=await page.evaluate(()=>document.body.scrollWidth-window.innerWidth);
  assert.ok(overflow<=2,'Horizontal overflow: '+overflow);
 };
 const tap=async(x,y)=>mobile?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 try{
  page.setDefaultTimeout(15000);
  page.on('pageerror',err=>issues.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')issues.push(msg.text())});
  page.on('dialog',d=>d.accept());
  // Edge opens its own edge://downloads-hub while saving files.
  ctx.on('request',r=>{if(!/^(blob|data|edge|chrome):/.test(r.url()))requests.push(r.method()+' '+r.url())});
  page.on('websocket',ws=>issues.push('Unexpected WebSocket '+ws.url()));
  let workers=0;
  page.on('worker',()=>workers++);
  const response=await page.goto(site.url,{timeout:45000,waitUntil:'load'});
  assert.equal(response.status(),200);
  assert.ok((await response.body()).equals(Buffer.from(html)),'Live build differs from local build');
  await page.getByText('全屋预测',{exact:true}).first().waitFor();
  await layout();await saveShot('start');
  assert.equal(await page.locator('#enhanced').isChecked(),false);
  await click('run');
  await button('apply').waitFor();
  await click('original');await click('proposed');await layout();await saveShot('suggestion');
  if(mobile)await click('files');
  await click('export');
  const [png]=await Promise.all([page.waitForEvent('download'),click('comparePng')]);
  assert.equal(fs.readFileSync(await png.path()).readUInt32BE(),0x89504e47);
  await click('apply');
  const after=await save();
  const pct=s=>RF.stats(s,RF.setup(s)).coverage.toFixed(1);
  assert.equal(pct(after),'95.2');
  await click('undo');
  const before=await save();
  assert.equal(pct(before),'72.5');
  await page.locator('#enhanced').check();
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),
   page.getByRole('button',{name:'导入户型图',exact:true}).click()]);
  await chooser.setFiles(fixture);
  const cv=page.locator('#photoPreview');
  await cv.waitFor();
  const box=await cv.boundingBox(),span=Math.min(box.width-12,(box.height-12)*1.5);
  for(const sign of [-1,1])await tap(box.x+box.width/2+sign*span/4,box.y+box.height/2);
  await page.locator('#dialog [data-field="len"]').fill('6');
  await page.locator('#confirm').click();
  await page.locator('#tracePreview').waitFor();
  await saveShot('recognition');
  await page.locator('#confirm').click();
  await page.locator('#dialog').waitFor({state:'hidden'});
  const map=await page.locator('#map').boundingBox();
  await tap(map.x+map.width*.6,map.y+map.height*.58);
  await page.locator('#autoPlace').click();
  await button('apply').waitFor();
  await layout();await saveShot('floorplan');
  await click('apply');
  const project=await save(),f=project.floors[0];
  assert.ok(project.enhanced&&f.bg&&f.walls.length>0);
  assert.ok(Math.abs(f.w-12)<.25&&Math.abs(f.h-8)<.25);
  await click('undo');
  await page.setInputFiles('#openProject',{name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await page.locator('#toast').filter({hasText:'项目已打开'}).waitFor();
  const restored=await save();
  assert.deepEqual(restored.aps,project.aps);
  assert.deepEqual(restored.floors,project.floors);
  assert.equal(restored.enhanced,true);
  // Keep the current document running after disconnecting from the network.
  await ctx.setOffline(true);
  const add=page.getByRole('toolbar').getByRole('button',{name:'添加第二台路由器'});
  if(mobile)await add.tap();else await add.click();
  await click(mobile?'connect:wired':'connect:mesh');
  await page.locator('#autoPlace').click();
  await button('apply').waitFor();
  await click('apply');
  const expanded=await save();
  assert.equal(expanded.aps.length,2);
  assert.deepEqual(expanded.aps[0],project.aps[0]);
  assert.equal(expanded.aps[1].type,mobile?'wired':'mesh');
  assert.ok(workers>=2);
  assert.deepEqual(requests,['GET '+site.url]);
  assert.deepEqual(issues,[]);
  console.log(id,{before:pct(before),after:pct(after),walls:f.walls.length,enhanced:project.enhanced,second:expanded.aps[1].type,workers,requests,issues});
 }catch(e){
  await saveShot('error').catch(()=>{});
  console.error(id,issues,requests);
  throw e;
 }finally{await ctx.close()}
}
(async()=>{
 console.log(out);
 const browser=await chromium.launch({executablePath:process.env.WIFI_CHROMIUM||undefined,
  proxy:process.env.WIFI_TEST_PROXY?{server:process.env.WIFI_TEST_PROXY}:undefined});
 console.log(browser.version());
 try{for(const mobile of [false,true])await check(browser,mobile)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
