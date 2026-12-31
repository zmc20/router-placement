'use strict';
// Exercise the graphics calls separately from DOM events. The recording surface
// validates arguments and label contents. It is not a screenshot or a browser.
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const L=require('../src/layout'),H=require('../src/home'),P=require('../src/search'),F=require('../src/engine');
const I=require('../src/insights'),B=require('../src/view'),V=require('../src/storage'),Report=require('../src/report');
const Build=require('../build.cjs');
function surface(){
 const all=[];
 function make(w,h){
  assert.ok(w>0&&h>0&&Number.isInteger(w)&&Number.isInteger(h));
  const out={width:w,height:h,labels:[],images:[],depth:0};all.push(out);
  const check=(...args)=>{for(const x of args)if(typeof x==='number'&&!Number.isFinite(x))throw Error('non-finite drawing argument')};
  const c=new Proxy({filter:'none',globalAlpha:1,imageSmoothingQuality:'medium',
   save(){out.depth++},restore(){assert.ok(--out.depth>=0)},
   measureText:t=>({width:Array.from(t).length*11}),createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),
   createLinearGradient:()=>({addColorStop:check}),drawImage(img,...args){check(...args);out.images.push(img)},
   fillText(text,...args){check(...args);assert.doesNotMatch(text,/NaN|undefined|Infinity/);out.labels.push(text)}},
  {get(o,k){return o[k]??check}});
  out.getContext=()=>c;return out;
 }
 return {make,all};
}
test('同一底稿对比图引用两个平面和建议坐标，显示百分数与正确单位',()=>{
 const s=L.preset('duplex'),r=P.run(s,{goal:'floor',crossFloors:true}),a=r.ranked[0];
 const {make,all}=surface();
 const out=Report.render(s,{compare:true,base:r.base,choice:a,goal:'floor',floor:s.floors[1].id,scale:1},make);
 assert.equal(out.width,1460);assert.equal(out.images.length,2);
 const t=out.labels.join('\n');assert.match(t,/最弱楼层达标率.*个百分点/);
 assert.ok(t.includes(I.pct(r.base.stats.coverage)));assert.ok(t.includes(I.pct(a.stats.coverage)));
 assert.ok(all.every(q=>q.depth===0));
});
test('6 层 8 设备叠层图列出每台设备坐标，长汉字与表情切分完整',()=>{
 const s=L.make({...L.spec,floors:6,area:650,bedrooms:11,halls:5,baths:5,apCount:8});
 const {make,all}=surface();s.name='甲乙丙丁'.repeat(12);
 const out=Report.render(s,{mode:'stack',scale:1},make);
 assert.equal(out.width,1110);assert.equal(out.labels.filter(t=>/距左/.test(t)).length,8);
 assert.ok(all.every(q=>q.depth===0));assert.ok(out.labels.includes('离线版  1.1'));
 assert.equal(B.shorten('甲乙😀丙丁',4),'甲乙😀…');
});
test('横竖长条户型与空白项目导图可用，隐藏热力图后不误用图例',()=>{
 for(const [w,h] of [[100,2],[2,100],[5,5]]){
  const s=H.blank(w,h),{make,all}=surface(),out=Report.render(s,{layers:{heat:false}},make);
  assert.equal(out.width,2220);assert.ok(out.labels.includes('已关闭热力图'));
  assert.ok(!out.labels.includes('弱  −90'));assert.ok(all.every(q=>q.depth===0));
 }
});
test('可下载的三层示例再次导入后，恢复原始数值并复现同一推荐结果',()=>{
 const restore=k=>V.restore(fs.readFileSync(path.join(__dirname,'..','示例','三层住宅-'+k+'摆放.json'),'utf8')).s;
 const s=restore('原始'),p=restore('建议');assert.equal(s.floors.length,3);
 assert.ok(Math.abs(I.area(s)-190)<.01);const q=P.run(s,{goal:'floor',crossFloors:true}).ranked[0];
 assert.deepEqual(p.aps,q.aps);assert.deepEqual(s.floors,p.floors);
 assert.deepEqual(F.stats(p,F.setup(p)),q.stats);
 assert.equal(p.samples.length,0);
});
test('可移植单文件与源码同步，页面只包含内联资源和本机计算脚本',()=>{
 const data=fs.readFileSync(Build.file,'utf8');
 assert.equal(data,Build.bundle());
 assert.ok(data.includes("connect-src 'none'"));assert.ok(data.includes("worker-src blob:"));
 assert.equal((data.match(/<script id="mod-/g)||[]).length,Build.files.length);
 assert.equal((data.match(/ data-worker>/g)||[]).length,Build.worker.length);
 assert.doesNotMatch(data,/<(?:script|img|link|iframe|object|embed)\b[^>]*(?:src|href)\s*=\s*["'](?:https?:)?\/\//i);
 assert.doesNotMatch(data,/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\s*\(/);
 assert.doesNotMatch(data,/(?:[A-Z]:[\\/](?:Users|Desktop)|file:\/\/|localhost:\d+|127\.0\.0\.1:\d+)/i);
});

test('九套内置户型的覆盖结果与快照一致。露台算例在不同频段可能出现排序反转',()=>{
 const expected={
  flat:[2460,'72.5','95.2'],duplex:[2520,'56.9','98.7'],villa:[2448,'75.1','91.1'],
  studio:[2420,'99.2','100.0'],dorm:[1692,'100.0','100.0'],long:[2484,'62.3','93.3'],
  ell:[2418,'53.2','96.7'],basement:[2520,'35.5','86.0'],mesh:[2465,'53.2','99.6']
 };
 for(const {key} of L.presets){
  const s=L.preset(key),multi=s.floors.length>1;
  const r=P.run(s,{goal:multi?'floor':'area',crossFloors:multi});
  const a=r.ranked[0];
  assert.deepEqual([r.samples,r.base.stats.coverage.toFixed(1),a.stats.coverage.toFixed(1)],expected[key],key);
  assert.ok(a.score[0]+1e-9>=r.base.score[0]);assert.equal(I.audit(H.validate({...s,aps:a.aps})).length,0);
 }
 const raw=fs.readFileSync(path.join(__dirname,'..','示例','三层住宅-原始摆放.json'),'utf8');
 const s=V.restore(raw).s,r=P.run(s,{goal:'floor',crossFloors:true});
 const rows=require('../src/experiment').compare(s,r,0).rows;
 const other=rows.find(q=>q.name==='改为 6 GHz');
 assert.ok(rows[0].delta>12&&other.delta< -10);
 assert.equal(other.base.toFixed(1),'47.8');assert.equal(other.choice.toFixed(1),'37.4');
});