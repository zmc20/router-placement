'use strict';
// node tests/guided-browser.js, with Playwright and Chromium available.
// Exercise a temporary bundle from local sources, without touching the offline release.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const H=require('../src/home'),M=require('../src/measure'),C=require('../src/catalog'),G=require('../src/geometry');
const folder=fs.mkdtempSync(path.join(process.env.WIFI_QA_DIR||os.tmpdir(),'guided-'));
const file=path.join(folder,'app.html');
fs.writeFileSync(file,require('../build.cjs').bundle());
const field=k=>'[data-field="'+k+'"]';

async function walk(browser,mobile){
 const viewport=mobile?{width:390,height:844}:{width:1366,height:800};
 const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,acceptDownloads:true,offline:true});
 const p=await ctx.newPage(),errors=[];
 p.setDefaultTimeout(5000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('Unexpected request')});
 p.on('dialog',d=>d.accept());
 const action=k=>p.locator('[data-act="'+k+'"]:visible').first();
 const hit=q=>mobile?q.tap():q.click();
 const fill=(value,j=1)=>p.locator(field('guideDb'+j)).fill(String(value));
 const go=async()=>{
  await hit(action('guide'));await p.locator('#guideMap').waitFor();
  assert.equal(await p.locator('#guideNav button').count(),6);
 };
 const next=()=>hit(p.locator('#confirm'));
 const save=async()=>{
  if(mobile)await hit(action('files'));
  const [dl]=await Promise.all([p.waitForEvent('download'),hit(action('save'))]);
  return H.validate(JSON.parse(fs.readFileSync(await dl.path(),'utf8')));
 };
 try{
  await p.goto(pathToFileURL(file).href);
  const s=H.blank(10,8),f=s.floors[0];
  s.aps.push(H.ap(f.id,2,2,'测试节点','wired','node'));
  f.items.push(C.make('bed',.8,4.5));
  const old=H.reading(s,1,{floor:f.id,x:1,y:1},-52,{site:'引导点1'});
  s.samples.push(old);
  await p.setInputFiles('#openProject',{name:'guide.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(s))});
  await p.locator('#projectName').getByText(s.name).waitFor({state:'attached'});
  await hit(action('tab:data'));
  assert.equal(await action('guide').count(),0);
  if(mobile){
   await hit(action('startGuide'));await p.locator('#guideMap').waitFor();
   assert.ok(await p.locator(field('global.enhanced')).isChecked());
  }else{
   await p.locator(field('global.enhanced')).check();
   await go();
  }
  await fill(-60);await next();
  await hit(p.locator('#dialog .dFoot [data-act="close"]'));
  assert.deepEqual((await save()).samples,[old]);
  await go();
  await p.selectOption(field('guideAp'),'1');
  const point=async(x,y)=>{
   const [u,v]=await p.locator('#guideMap').evaluate((c,[x,y])=>{
    const r=c.getBoundingClientRect(),k=Math.min((c.clientWidth-38)/10,(c.clientHeight-47)/8);
    return [r.left+c.clientLeft+c.clientWidth/2+(x-5)*k,r.top+c.clientTop+(c.clientHeight-5)/2+(y-4)*k];
   },[x,y]);
   if(mobile)await p.touchscreen.tap(u,v);else await p.mouse.click(u,v);
  };
  await point(1,1);assert.match(await p.innerText('#dialogError'),/测点太近/);
  await point(1.5,5);assert.match(await p.innerText('#dialogError'),/家具/);
  await point(4,2);
  assert.equal(await p.locator('#dialogError').isVisible(),false);
  assert.equal(await p.locator('#dialog').evaluate(d=>d.scrollWidth>d.clientWidth+1),false);
  await fill(130);await next();assert.match(await p.innerText('#dialogError'),/120/);
  await fill(58);await fill('-60',2);await fill('−59',3);
  assert.ok(await p.locator(field('guideAp')).isDisabled());
  await next();await hit(p.locator('#guideSkip'));
  await hit(action('local:station0'));
  assert.equal(await p.inputValue(field('guideDb2')),'-60');
  await point(6,5);assert.match(await p.innerText('#dialogError'),/已有读数/);
  await next();
  for(let j=1;j<=5;j++){
   assert.match(await p.innerText('#guidePosition'),j<4?/用于校准/:/独立验证/);
   await fill(-65-j);
   if(j===4)await p.screenshot({path:path.join(folder,mobile?'mobile.png':'desktop.png')});
   await next();
  }
  await p.locator('#guideMap').waitFor({state:'hidden'});
  const after=await save(),r=after.samples.slice(1),groups=M.groups(r);
  assert.deepEqual(after.samples[0],old);
  assert.equal(r.length,8);assert.equal(groups.length,6);
  assert.equal(groups.filter(g=>g.holdout).length,2);
  assert.deepEqual(r.slice(0,3).map(q=>q.value),[-58,-60,-59]);
  assert.ok(G.dist(r[0],{x:4,y:2})<.1);
  assert.ok(r.every(q=>q.ap==='node'&&q.site!==old.site&&q.floor===f.id&&!q.demo&&!G.inRect(q,f.items[0])));
  assert.equal(M.groups(after.samples).length,7);
  await go();await hit(p.locator('#guideSkip'));await fill(-70);await hit(p.locator('#guideFinish'));
  const final=await save();assert.deepEqual(final.samples.slice(0,-1),after.samples);
  assert.equal(final.samples.at(-1).value,-70);
  assert.equal(M.groups(final.samples).length,8);assert.deepEqual(errors,[]);
  console.log('PASS',mobile?'touch':'desktop');
 }catch(e){
  await p.screenshot({path:path.join(folder,'error.png')});console.error(errors);throw e;
 }finally{await ctx.close()}
}
async function main(){
 console.log(folder);
 const browser=await chromium.launch({headless:true,executablePath:process.env.WIFI_CHROMIUM||undefined});
 try{await walk(browser,false);await walk(browser,true)}finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
