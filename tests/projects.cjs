'use strict';
// Local fixtures only. These tests neither access a browser profile nor use neighbouring projects.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/geometry.js');
const H=require('../src/home.js');
const V=require('../src/storage.js');
const R=require('../src/engine.js');
const M=require('../src/measure.js');
const K=require('../src/catalog.js');

const p=G.pt;
const close=(a,b,eps=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=eps,a+' ≠ '+b);
const inline='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const background=()=>({data:inline,opacity:.55});
const deepCopy=v=>JSON.parse(JSON.stringify(v));
const legacy=()=>({
 version:1,name:'一层旧项目',w:10,h:8,band:5,exponent:2.35,threshold:-68,learn:true,outer:'concrete',
 outline:[p(0,0),p(10,0),p(10,8),p(0,8)],
 walls:[{a:p(3,0),b:p(3,8),mat:'brick',cm:18,loss:8,gaps:[{t:.5,width:1,kind:'door'}]}],
 aps:[
  {x:6,y:3,power:18,angle:30,beam:120,id:'stable-main',type:'wired',name:'主路由',locked:true},
  {x:1,y:5,power:17,angle:0,beam:360,id:'secondary',type:'mesh',name:'节点',locked:false}
 ],
 targets:[{x:7,y:5,name:'沙发',weight:3}],sockets:[p(5,2)],zones:[{x:6,y:4,w:1,h:1}],
 labels:[{x:5,y:6,name:'起居室'}],decor:[{kind:'desk',x:7,y:3,w:1.5,h:.8,angle:180}],bg:background(),
 samples:[{x:7,y:4,ap:'stable-main',band:5,value:-63.25,
  tx:{x:2,y:2,power:17,angle:0,beam:360},demo:false}]
});
function building(){
 const s=H.blank(10,8,'双层样例'),f=s.floors[0];
 const upper=H.floor(6,4,'二层','up');
 Object.assign(upper,{rise:3.4,ox:1.25,oy:-.35,slab:'heavy',slabLoss:13});
 s.floors.push(upper);
 f.walls.push(H.wall(p(2,1),p(6,5),'concrete',[{kind:'open',t:.45,width:.8}]));
 f.bg=background();
 f.sockets.push(p(1,2));
 f.labels.push({...p(8,3),name:'餐厅'});
 f.zones.push({x:1,y:6,w:2,h:1});
 f.rooms.push({x:5,y:5,w:4,h:2,name:'书房',weight:5});
 f.items.push(K.make('desk',6,5,{w:1.2,h:.8,angle:90,height:.75,loss:1,block:true}));
 Object.assign(s.aps[0],{x:8,y:2,z:1.5,locked:true});
 s.aps.push(H.ap('up',3,1,'次路由','mesh','up-device'));
 s.targets.push(H.target(f.id,9,6,'床头',2),H.target('up',2,2,'写字台',5,1.25));
 s.samples.push(H.reading(s,0,{x:9,y:7},-62.5,{batch:'移动前',site:'床边',holdout:true}),
  H.reading(s,1,{x:3,y:2,floor:'up'},-55,{band:2.4}));
 return H.validate(s);
}

test('D · a brick wall through the default AP is invalid, yet the preview retains the exact lock and reading',()=>{
 const s=H.blank(10,8),f=s.floors[0],a=s.aps[0];
 a.locked=true;
 s.samples.push(H.reading(s,0,p(1,3),-60));
 f.walls.push(H.wall(p(5,0),p(5,8)));
 assert.equal(a.x,5);assert.equal(a.y,4);
 assert.equal(G.freePosition(f,a),false);
 assert.equal(G.solid(f,a),true);
 assert.match(G.wallConflict(f,a),/墙/);
 assert.throws(()=>H.validate(s),/主路由.*墙/);
 assert.throws(()=>V.body(s),/墙/);
 assert.throws(()=>V.restore(JSON.stringify(s)),/墙/);
 const {s:preview}=V.restore(JSON.stringify(s),{allowConflicts:true});
 assert.deepEqual(preview.aps[0],a);
 assert.deepEqual(preview.samples[0],s.samples[0]);
 const problems=H.conflicts(preview);
 assert.equal(problems.length,1);
 assert.equal(problems[0].index,0);
 assert.equal(problems[0].floor.id,f.id);
 const free=H.nearest(preview,f,a,0);
 assert.ok(free&&G.freePosition(f,free));
 Object.assign(preview.aps[0],free);
 const fixed=V.restore(V.body(preview)).s;
 assert.deepEqual(fixed.aps,preview.aps);
 assert.equal(fixed.aps[0].locked,true);
 assert.deepEqual(fixed.samples,s.samples);
 assert.equal(fixed.samples[0].tx.x,5);
 assert.equal(H.conflicts(fixed).length,0);
});
test('A manual position on a wall face differs from automatic placement clearance',()=>{
 const s=H.blank(10,8),f=s.floors[0];
 f.walls.push(H.wall(p(5,0),p(5,8),'brick'));
 assert.ok(G.solid(f,p(5.0899,4)));
 assert.equal(G.solid(f,p(5.09,4)),false);
 assert.equal(G.freePosition(f,p(5.1,4)),false);
 s.aps[0].x=5.1;
 assert.doesNotThrow(()=>H.validate(s));
 f.walls[0].cm=24;
 assert.throws(()=>H.validate(s),/墙/);
 for(const q of [p(0,1),p(5,0),p(1,8),p(10,4)])assert.ok(G.solid(f,q));
 assert.match(G.wallConflict(f,p(-.01,1)),/轮廓/);
});
test('An opening admits a manual position only in its clear span, unlike a closed door, window or crossing wall',()=>{
 const s=H.blank(10,8),f=s.floors[0];
 const gap={kind:'open',width:1,t:.5};
 f.walls.push(H.wall(p(5,0),p(5,8),'brick',[gap]));
 assert.equal(G.solid(f,p(5,4)),false);
 assert.equal(G.solid(f,p(5,3.5)),true);
 assert.equal(G.solid(f,p(5,4.5)),true);
 assert.equal(G.freePosition(f,p(5,4)),false);
 assert.doesNotThrow(()=>H.validate(s));
 for(const kind of ['door','window']){
  gap.kind=kind;
  assert.throws(()=>H.validate(s),/墙/);
 }
 gap.kind='open';
 f.walls.push(H.wall(p(0,4),p(10,4)));
 assert.throws(()=>H.validate(s),/墙/);
});
test('Rings, concave boundaries and intersecting walls respect the whole segment, not just endpoints',()=>{
 const outline=[p(0,0),p(8,0),p(8,8),p(5,8),p(5,2),p(3,2),p(3,8),p(0,8)];
 assert.ok(G.polygonOK(outline));
 assert.ok(G.polygonOK(outline.slice().reverse()));
 assert.equal(G.area(outline),52);
 assert.deepEqual(G.bounds(outline),{x:0,y:0,w:8,h:8});
 const a=p(1,6),b=p(7,6);
 assert.ok(G.inside(outline,a)&&G.inside(outline,b));
 assert.equal(G.wallWithin(outline,a,b),false);
 assert.equal(G.inBox(outline,{x:1,y:3,w:6,h:2}),false);
 assert.ok(G.wallWithin(outline,p(0,2),p(8,2)));
 assert.equal(G.inside(outline,p(4,4),true),false);
 const s=H.blank(8,8),f=s.floors[0];f.outline=outline;
 assert.throws(()=>H.validate(s),/轮廓/);
 s.aps[0].x=1;
 f.walls.push(H.wall(a,b));
 assert.throws(()=>H.validate(s),/墙/);
 for(const bad of [
  [p(0,0),p(4,4),p(0,4),p(4,0)],
  [p(0,0),p(4,0),p(2,0),p(2,2),p(0,2)],
  [p(0,0),p(.01,0),p(2,2),p(0,2)],
  [p(0,0),p(1,0),p(1,.9),p(0,.9)],
  [p(0,0),p(2,0),p(2,2),p(0,0)]
 ])assert.equal(G.polygonOK(bad),false);
});
test('Wall length, duplicate segments, shared joins and overlapping door intervals are checked',()=>{
 const f=H.blank(10,8).floors[0],wall=H.wall(p(1,3),p(9,3));
 f.walls.push(wall);
 assert.equal(G.canWall(f,p(1,2),p(1.249,2)),false);
 assert.ok(G.canWall(f,p(1,2),p(1.25,2)));
 assert.equal(G.canWall(f,p(7,3),p(1,3)),false);
 assert.equal(G.canWall(f,p(0,0),p(10,0)),false);
 assert.ok(G.canWall(f,p(5,1),p(5,6)));
 assert.ok(G.canWall(f,wall.a,wall.b,0));
 assert.ok(G.canWall(f,p(9,3),p(9.9,3)));
 wall.gaps.push({kind:'window',t:.25,width:2});
 assert.ok(G.gapOK(wall,{t:.5,width:2}));
 assert.equal(G.gapOK(wall,{t:.499,width:2}),false);
 assert.equal(G.gapOK(wall,{t:.99,width:.5}),false);
 assert.equal(G.gapOK(wall,{t:.7,width:.249}),false);
 assert.equal(G.gapAt(wall,.25).kind,'window');
 assert.equal(G.gapAt(wall,.375),undefined);
});
test('Nearest feasible position respects all placement exclusions and other APs, even on a translated plan',()=>{
 const s=H.blank(20,16),f=s.floors[0];
 f.outline=G.rectPoly({x:11,y:6,w:6,h:4});
 Object.assign(s.aps[0],p(13,8));
 f.items.push(K.make('closet',11,6,{w:2,h:1,block:true}));
 f.zones.push({x:13,y:6,w:2,h:1});
 for(const seed of [p(1,1),p(11.4,6.5),p(14,6.5),p(13,8)]){
  const q=H.nearest(s,f,seed);
  assert.ok(q&&G.freePosition(f,q));
  assert.ok(G.dist(q,s.aps[0])>=.7);
  assert.ok(!G.inRect(q,f.items[0])&&!G.inRect(q,f.zones[0]));
 }
 assert.deepEqual(H.nearest(s,f,p(13,8),0),p(13,8));
 f.zones=[{x:11,y:6,w:6,h:4}];
 assert.equal(H.nearest(s,f,p(13,8),0),null);
});
test('E · the one-square-metre home has identical coverage on 3, 80 and 100 metre canvases',()=>{
 const outputs=[3,80,100].map(side=>{
  const s=H.blank(side,side);
  s.floors[0].outline=G.rectPoly({x:1,y:1,w:1,h:1});
  Object.assign(s.aps[0],p(1.5,1.5));
  const valid=V.restore(V.body(s)).s;
  const grid=R.gridFor(valid),metrics=R.stats(valid,R.setup(valid));
  assert.ok(grid.length>0);
  assert.ok(grid.every(q=>G.inside(valid.floors[0].outline,q)));
  assert.equal(metrics.count,grid.length);
  assert.equal(metrics.coverage,100);
  close(metrics.avg,-28.76785,.0001);
  close(metrics.low,metrics.avg);
  close(grid.reduce((sum,q)=>sum+q.areaWeight,0),1);
  return {grid,metrics};
 });
 assert.deepEqual(outputs[0],outputs[1]);
 assert.deepEqual(outputs[0],outputs[2]);
});
test('E · empty or partially missing grid results remain unavailable while independent targets stay valid',()=>{
 const s=H.blank(10,8);
 s.floors[0].rooms.push({x:1,y:1,w:2,h:2,name:'客厅',weight:2});
 assert.deepEqual(R.gridFor(s,0),[]);
 let metrics=R.stats(s,R.setup(s),s.aps,[]);
 for(const key of ['coverage','avg','floor','low','min','mean','worstFloor','roomScore'])assert.equal(metrics[key],null,key);
 assert.equal(metrics.count,0);
 assert.equal(metrics.floors[0].rooms[0].coverage,null);
 s.floors.push(H.floor(4,4,'二楼','up'));
 s.targets.push(H.target('up',1,1));
 metrics=R.stats(s,R.setup(s),s.aps,[{x:2,y:2,z:1.1,floor:'floor-1'}]);
 for(const key of ['coverage','avg','floor','low','worstFloor'])assert.equal(metrics[key],null,key);
 assert.equal(metrics.floors[0].count,1);
 assert.equal(metrics.floors[1].coverage,null);
 assert.ok(Number.isFinite(metrics.targets[0]));
 assert.equal(metrics.min,metrics.targets[0]);
});

test('Version 2 project saves preserve all editable fields, while unrelated metadata stays out',()=>{
 const source=building(),expected=deepCopy(source);
 source.sessionTemporary='discard this field';
 source.floors[0].uiSelection='discard this too';
 source.aps[0].deviceSession='must not leave memory';
 const raw=V.body(source);
 assert.equal(raw.includes('discard this'),false);
 assert.equal(raw.includes('leave memory'),false);
 const {s,legacy:old}=V.restore('\uFEFF'+raw);
 assert.equal(old,false);
 assert.deepEqual(s,expected);
 assert.deepEqual(V.restore(V.body(s)).s,expected);
 s.samples[0].tx.x=1;s.floors[0].walls[0].a.x=1;
 assert.equal(source.samples[0].tx.x,8);
 assert.equal(source.floors[0].walls[0].a.x,2);
 const copy=H.clone(JSON.parse('{"name":"可保留","__proto__":{},"constructor":{},"prototype":{}}'));
 assert.deepEqual(copy,{name:'可保留'});
 assert.equal(V.safeName('房/屋\\草:图?*'), '房_屋_草_图__');
 assert.ok(V.safeName('大'.repeat(80)).length<=48);
});
test('Legacy one-storey migration preserves transmitter state and marks artwork as nonphysical',()=>{
 const old=legacy(),snapshot=deepCopy(old);
 const {s,legacy:converted}=V.restore(JSON.stringify(old));
 assert.equal(converted,true);
 assert.deepEqual(old,snapshot);
 assert.equal(s.version,2);
 assert.equal(s.floors.length,1);
 const f=s.floors[0];
 for(const k of ['outline','walls','outer','labels','sockets','zones','bg','w','h'])assert.deepEqual(f[k],old[k]);
 for(const k of ['band','exponent','threshold','learn','name'])assert.equal(s[k],old[k]);
 assert.equal(f.items[0].kind,'desk');
 assert.equal(f.items[0].angle,180);
 assert.equal(f.items[0].loss,0);
 assert.equal(f.items[0].block,false);
 assert.deepEqual(s.aps[0],{...old.aps[0],floor:f.id,z:1.1});
 assert.deepEqual(s.targets[0],{...old.targets[0],floor:f.id,z:1.1});
 assert.deepEqual(s.samples[0].tx,{...old.samples[0].tx,floor:f.id,z:1.1});
 assert.equal(s.samples[0].batch,'旧版记录');
 assert.equal(s.samples[0].revision,s.revision);
 assert.equal(s.samples[0].ap,'stable-main');
 assert.equal(s.samples[0].value,-63.25);
 assert.equal(R.setup(s).models[0].shifted,true);
 assert.deepEqual(V.restore(V.body(s)),{s,legacy:false});
});
test('A legacy device embedded in a wall is recoverable only as a conflict preview',()=>{
 const old=legacy();
 old.aps[0].x=3;
 const raw=JSON.stringify(old);
 assert.throws(()=>V.restore(raw),/墙/);
 const preview=V.restore(raw,{allowConflicts:true});
 assert.ok(preview.legacy);
 assert.equal(preview.s.aps[0].x,3);
 assert.equal(preview.s.aps[0].locked,true);
 assert.equal(preview.s.samples[0].tx.x,2);
 assert.equal(H.conflicts(preview.s).length,1);
});
test('Incomplete version 1 geometry cannot silently become an unrelated default floor plan',()=>{
 const old=legacy();
 for(const field of ['name','w','h','outline','walls']){
  const partial={...old};
  delete partial[field];
  assert.throws(()=>V.restore(JSON.stringify(partial)),undefined,field);
 }
 assert.throws(()=>V.restore(JSON.stringify({version:1,aps:old.aps,targets:[],samples:[]})));
 assert.throws(()=>H.migrate({...old,decor:[{...old.decor[0],kind:'missing'}]}));
 assert.throws(()=>H.migrate({...old,samples:[{...old.samples[0],ap:'absent'}]}));
});
test('Project imports fail on malformed, truncated, unsupported or oversized content without reading image files',()=>{
 for(const raw of [null,42,'','{','{"version":2,','[]','null','{"version":"2"}','{"version":99}'])assert.throws(()=>V.restore(raw));
 // A repeated JS string is a bounded, in-memory length check. No large file is created.
 assert.throws(()=>V.restore(' '.repeat(30000001)),/超过|大/);
 const x=H.blank(),f=x.floors[0];
 for(const data of ['http://invalid.local/plan.png','file:///C:/plan.png','data:image/svg+xml;base64,'+'A'.repeat(70),
  'data:image/webp;base64,unexpected punctuation!','data:text/html;base64,'+'x'.repeat(70)]){
  f.bg={data,opacity:.5};
  assert.throws(()=>H.validate(x),/底图/);
 }
 f.bg={data:'data:image/png;base64,'+'A'.repeat(H.limits.bg),opacity:.5};
 assert.throws(()=>H.validate(x),/底图/);
 f.bg={...background(),opacity:1.1};
 assert.throws(()=>H.validate(x),/透明/);
});
test('Only local, bounded photos can reach browser decoding',async()=>{
 for(const file of [{type:'image/jpeg',size:26*1024*1024+1},{type:'image/svg+xml',size:1},{type:'text/plain',size:1}]){
  await assert.rejects(V.readPhoto(file),/26 MB/);
 }
 assert.throws(()=>V.raster({width:17,height:200}),/选区/);
});
test('Canonical validation rejects malformed geometry, project references, mixed sources and future history',()=>{
 const corruptions=[
  s=>s.floors.length=0,s=>s.floors[1].id=s.floors[0].id,s=>s.floors[0].id='\u0000',
  s=>s.floors[0].outline=[p(1,1),p(8,7),p(1,7),p(9,1)],s=>s.floors[0].rise=1.9,
  s=>s.floors[0].ox=151,s=>s.floors[0].slab='foam',s=>s.floors[0].outer='unlisted',
  s=>s.floors[0].walls[0].gaps.push({kind:'open',t:.46,width:.8}),
  s=>s.floors[0].items[0].kind='constructor',s=>s.floors[0].items[0].angle=45,
  s=>s.floors[0].items[0].w=9,s=>s.floors[0].rooms[0].weight=6,s=>s.floors[0].rooms[0].name=' ',
  s=>s.aps.length=0,s=>s.aps[0].type='mesh',s=>s.aps[0].power=34,s=>s.aps[1].id=s.aps[0].id,
  s=>s.aps[1].floor='unknown',s=>s.aps[0].id='x'.repeat(61),s=>s.aps[0].z=2.96,
  s=>s.aps[0].beam=110,s=>s.aps[0].locked='false',s=>s.targets[0].floor='missing',
  s=>s.targets[0].weight=0,s=>s.samples[0].ap='other',s=>s.samples[0].tx.floor='missing',
  s=>s.samples[0].value=-121,s=>s.samples[0].value=-9,s=>s.samples[0].demo=true,
  s=>s.samples[0].band=3,s=>s.samples[0].site='x'.repeat(33),s=>s.samples[0].batch='',
  s=>s.samples[0].holdout='no',s=>s.samples[0].revision=2,s=>s.revision=0,
  s=>s.revision=.5,s=>s.revision=Number.MAX_SAFE_INTEGER+1,s=>s.band=3,s=>s.learn='true',
  s=>s.rx=3,s=>s.threshold=-91,s=>s.exponent=5,s=>s.name='a\nb',s=>s.version=3
 ];
 for(const change of corruptions){
  const s=building();
  change(s);
  const raw=JSON.stringify(s);
  assert.throws(()=>V.restore(raw),undefined,String(change));
  assert.equal(JSON.stringify(s),raw);
 }
 for(const v of [NaN,Infinity,-Infinity,false,{},null,'6']){
  const s=building();s.aps[0].x=v;
  assert.throws(()=>H.validate(s));
 }
});
test('Declared capacity limits accept the boundary and reject one additional entry, including maximum site count',()=>{
 const s=H.blank(10,8),f=s.floors[0];
 for(let i=1;i<H.limits.floors;i++)s.floors.push(H.floor(10,8,'楼层'+i,'floor-'+(i+1)));
 for(let i=1;i<H.limits.aps;i++)s.aps.push(H.ap(f.id,1+i,2,'设备'+i,'wired','id'+i));
 s.samples=Array.from({length:H.limits.samples},()=>H.reading(s,0,p(2,1),-120));
 s.targets=Array.from({length:H.limits.targets},()=>H.target(f.id,1,1));
 f.rooms=Array.from({length:H.limits.rooms},()=>({name:'房间',weight:1,x:1,y:1,w:1,h:1}));
 f.labels=Array.from({length:H.limits.labels},()=>({name:'标签',x:1,y:1}));
 f.items=Array.from({length:H.limits.items},()=>K.make('bed',1,1));
 f.zones=Array.from({length:H.limits.zones},()=>({x:1,y:1,w:1,h:1}));
 f.sockets=Array.from({length:H.limits.sockets},()=>p(2,2));
 f.walls=Array.from({length:H.limits.walls},(_,i)=>H.wall(p(0,.45+i*.04),p(1,.45+i*.04),'glass'));
 const validated=V.restore(V.body(s)).s;
 assert.equal(validated.samples.length,500);
 for(const key of ['samples','floors','aps','targets','rooms','walls','items','zones','sockets','labels']){
  const list=s[key]||f[key];
  assert.equal(list.length,H.limits[key]);
  list.push(list[0]);
  assert.throws(()=>H.validate(s),new RegExp(String(H.limits[key])),key);
  list.pop();
 }
});
test('Resizing scales only local editable geometry, including oblique openings, and preserves historical samples',()=>{
 const s=building(),before=deepCopy(s);
 const f=s.floors[0],t=H.resize(s,f.id,20,4),g=t.floors[0];
 assert.deepEqual(s,before);
 assert.deepEqual(t.floors[1],s.floors[1]);
 assert.deepEqual(t.aps[1],s.aps[1]);
 assert.deepEqual(t.targets[1],s.targets[1]);
 assert.equal(t.revision,s.revision+1);
 assert.deepEqual(t.samples,s.samples);
 assert.deepEqual(t.aps[0],{...s.aps[0],x:16,y:1});
 assert.equal(t.aps[0].locked,true);
 assert.deepEqual(t.targets[0],{...s.targets[0],x:18,y:3});
 assert.deepEqual(g.outline,H.rectangle(20,4));
 assert.deepEqual(g.bg,f.bg);
 assert.deepEqual(g.walls[0].a,p(4,.5));
 assert.deepEqual(g.walls[0].b,p(12,2.5));
 assert.equal(g.walls[0].cm,f.walls[0].cm);
 close(g.walls[0].gaps[0].width,.8*Math.hypot(8,2)/Math.hypot(4,4));
 for(const key of ['zones','sockets','labels','rooms','items']){
  const old=f[key][0],q=g[key][0];
  close(q.x,old.x*2);close(q.y,old.y/2);
  if('w'in old){close(q.w,old.w*2);close(q.h,old.h/2)}
 }
 assert.equal(g.items[0].height,f.items[0].height);
 assert.deepEqual(V.restore(V.body(t)).s,t);
 assert.equal(R.setup(t).models[0].stale,1);
 assert.equal(M.batches(t,0).length,0);
 assert.equal(R.setup(s).models[0].holdoutCount,1);
 assert.deepEqual(H.resize(s,f.id,f.w,f.h),s);
});
test('Impossible resize, malformed dimensions and scaling an AP into a wall do not touch the original',()=>{
 const s=H.blank(10,8),f=s.floors[0];
 f.walls.push(H.wall(p(5,0),p(5,8)));
 s.aps[0].x=5.12;
 const original=V.body(s);
 for(const [floor,w,h] of [['missing',8,4],[f.id,1,8],[f.id,10,101],[f.id,Infinity,8],[f.id,5,8]]){
  assert.throws(()=>H.resize(s,floor,w,h));
  assert.equal(V.body(s),original);
 }
});

// The in-memory store follows localStorage's string and null semantics. Each test owns its drafts.
// flush/clean let us check the debounce and interruption paths without sleeping or leaking timers.
function storage(){
 const values=new Map(),writes=[];
 return {
  values,writes,quota:false,
  getItem(k){return values.get(k)??null},
  setItem(k,v){
   if(this.quota)throw Error('quota');
   writes.push(['set',k]);values.set(k,String(v));
  },
  removeItem(k){writes.push(['remove',k]);values.delete(k)},
  draftKey(){return [...values].find(([,v])=>v.startsWith('{'))?.[0]},
  modeKey(){return [...values].find(([,v])=>v==='yes')?.[0]}
 };
}
function newTab(t,store){
 const vault=V.create(()=>store),history=[];
 const save=(s,flush=true,floor=s.floors[0].id)=>{
  vault.schedule(s,floor,(state,msg)=>history.push({state,msg}));
  if(flush)vault.flush();
 };
 t.after(()=>vault.clean());
 return {vault,save,history};
}
function withDraft(t){
 const store=storage(),writer=newTab(t,store),s=building();
 writer.vault.init();writer.vault.set(true);writer.save(s,true,'up');
 return {store,s,...writer};
}
test('Draft storage is opt-in, superseded pending saves coalesce and project JSON works when storage is disabled',t=>{
 const store=storage(),{vault,save,history}=newTab(t,store);
 const s=building();
 assert.equal(vault.init(),false);
 assert.equal(vault.load(),null);
 save(s);
 assert.equal(vault.raw(),null);
 assert.equal(vault.enabled,false);
 assert.equal(store.writes.length,0);
 assert.deepEqual(history,[]);
 assert.deepEqual(V.restore(V.body(s)).s,s);
 vault.set(true);
 assert.equal(vault.enabled,true);
 assert.equal(vault.raw(),null);
 save(s,false);
 save({...s,name:'新版',transientPrivateField:'not part of a project'},false,'up');
 assert.equal(vault.raw(),null);
 vault.flush();vault.flush();
 assert.equal(store.writes.length,2); // one consent flag and one final draft
 assert.equal(history.at(-1).state,'已存草稿');
 const raw=vault.raw(),doc=JSON.parse(raw);
 assert.ok(doc.token);
 assert.ok(Number.isFinite(Date.parse(doc.date)));
 assert.equal(doc.floor,'up');
 assert.equal(doc.s.name,'新版');
 assert.equal('transientPrivateField'in doc.s,false);
 assert.deepEqual(V.restore(raw).s,doc.s);
 const next=newTab(t,store);
 assert.equal(next.vault.init(),true);
 const previous=next.vault.load();
 assert.equal(previous.floor,'up');
 assert.equal(previous.s.name,'新版');
 next.save({...previous.s,name:'再次保存'});
 assert.notEqual(JSON.parse(next.vault.raw()).token,doc.token);
 assert.equal(next.vault.load().s.name,'再次保存');
});
test('Pause retains the last accepted draft, explicit deletion also cancels a pending write and closing flush',t=>{
 const {s,vault,save,store}=withDraft(t);
 const previous=vault.raw();
 save({...s,name:'未提交'},false);
 vault.set(false);
 vault.flush();save(s);
 assert.equal(vault.raw(),previous);
 assert.equal(vault.load(),null);
 assert.equal(vault.enabled,false);
 const next=newTab(t,store);
 assert.equal(next.vault.init(),false);
 assert.equal(next.vault.load(),null);
 vault.set(true);
 save({...s,name:'即将清除'},false);
 vault.set(false,true);
 vault.flush();save(s);
 assert.equal(vault.raw(),null);
 assert.equal(store.values.size,0);
 assert.equal(vault.enabled,false);
 assert.equal(vault.blocked,false);
});
test('Failed geometry validation preserves the prior readable draft, then a repaired version can save normally',t=>{
 const {vault,save,history}=newTab(t,storage());
 const s=H.blank(10,8);
 vault.init();vault.set(true);save(s);
 const good=vault.raw();
 s.floors[0].walls.push(H.wall(p(5,0),p(5,8)));
 save(s);
 assert.equal(vault.raw(),good);
 assert.notEqual(history.at(-1).state,'已存草稿');
 assert.match(history.at(-1).msg,/墙|修正/);
 assert.equal(vault.load().s.floors[0].walls.length,0);
 s.aps[0].x=6;
 save(s);
 assert.equal(history.at(-1).state,'已存草稿');
 assert.equal(vault.load().s.floors[0].walls.length,1);
});
test('Two windows read the same token, the second commit keeps the winner intact before the storage event arrives',t=>{
 const {vault:a,save:writeA,history,s,store}=withDraft(t);
 const {vault:b,save:writeB}=newTab(t,store);
 b.init();b.load();
 writeA({...s,name:'A 窗待写'},false);
 writeB({...s,name:'B 窗先保存'});
 const winner=b.raw();
 a.flush();
 assert.equal(a.raw(),winner);
 assert.equal(a.enabled,false);
 assert.equal(a.blocked,true);
 assert.match(history.at(-1).state,/冲突/);
 writeA(s);
 assert.equal(a.raw(),winner);
 assert.throws(()=>a.set(true),/冲突/);
 assert.equal(b.load().s.name,'B 窗先保存');
});
test('A delayed flush cannot restore another window’s deleted draft, even if consent was immediately re-enabled',t=>{
 const {vault:a,save:writeA,s,store}=withDraft(t);
 const {vault:b}=newTab(t,store);
 b.init();b.load();
 writeA({...s,name:'旧窗口'},false);
 b.set(false,true);
 b.set(true);
 a.flush();
 assert.equal(a.raw(),null);
 assert.equal(a.blocked,true);
 assert.equal(b.raw(),null);
});
test('Remote pause takes effect without an event, unrelated events are ignored, related events cancel pending writes',t=>{
 const {store,vault,save,s}=withDraft(t);
 const other=newTab(t,store);
 other.vault.init();other.vault.load();
 const previous=vault.raw();
 save({...s,name:'未提交'},false);
 other.vault.set(false);
 vault.flush();
 assert.equal(vault.raw(),previous);
 assert.equal(vault.enabled,false);
 vault.set(true);
 vault.external('some.other.preference');
 assert.ok(vault.enabled);
 const draftKey=store.draftKey(),modeKey=store.modeKey();
 assert.ok(draftKey&&modeKey);
 for(const key of [draftKey,modeKey,null]){
  const tab=newTab(t,store);
  tab.vault.init();tab.vault.load();
  tab.save({...s,name:'即将取消'},false);
  tab.vault.external(key);
  tab.vault.flush();
  assert.equal(tab.vault.raw(),previous);
  assert.equal(tab.vault.blocked,true);
  assert.equal(tab.vault.enabled,false);
 }
});
test('A corrupt draft stays available for raw recovery and never gets replaced by an unrelated project',t=>{
 for(const corrupt of ['{"s":','{}',JSON.stringify({token:'x',s:{version:2}})]){
  const {store,s}=withDraft(t);
  const key=store.draftKey();
  store.setItem(key,corrupt);
  const {vault,save}=newTab(t,store);
  vault.init();
  assert.throws(()=>vault.load(),/草稿/);
  assert.equal(vault.blocked,true);
  assert.equal(vault.enabled,false);
  assert.throws(()=>vault.set(true));
  save(s);
  assert.equal(vault.raw(),corrupt);
  vault.set(false,true);
  assert.equal(vault.raw(),null);
  vault.set(true);save(s);
  assert.deepEqual(vault.load().s,s);
 }
});
test('Revoked read permission between consent and loading pauses autosave and preserves the previous draft',t=>{
 const {s,store,vault:writer}=withDraft(t);
 const previous=writer.raw(),draftKey=store.draftKey();
 const oldRead=store.getItem;
 const {vault,save}=newTab(t,store);
 assert.equal(vault.init(),true);
 store.getItem=function(key){
  if(key===draftKey)throw Error('read access denied');
  return oldRead.call(this,key);
 };
 assert.throws(()=>vault.load(),/草稿.*暂停|手动保存/);
 assert.equal(vault.blocked,true);
 assert.equal(vault.enabled,false);
 store.getItem=oldRead;
 save({...s,name:'应手动另存'});
 assert.equal(writer.raw(),previous);
});
test('Denied storage, quota exhaustion and recovery leave manual exports and the prior draft available',t=>{
 const denied=V.create(()=>{throw Error('storage unavailable')});
 assert.equal(denied.init(),false);
 assert.equal(denied.enabled,false);
 assert.equal(denied.load(),null);
 denied.schedule(building(),'up',()=>assert.fail('unexpected notification'));
 denied.flush();
 const {vault,save,history,store,s}=withDraft(t);
 const before=vault.raw();
 store.quota=true;
 save({...s,name:'新内容'});
 assert.match(history.at(-1).state,/手动/);
 assert.equal(vault.raw(),before);
 assert.deepEqual(V.restore(V.body(s)).s,s);
 store.quota=false;
 save({...s,name:'恢复后'});
 assert.equal(vault.load().s.name,'恢复后');
});

// Browser-facing paths run in an isolated context with only observable, local test doubles.
// Test dimensions, metadata disposal and object URL lifetimes, not a specific browser's image codecs.
function browserFixture(){
 const vm=require('node:vm'),fs=require('node:fs');
 const script=fs.readFileSync(require.resolve('../src/storage.js'),'utf8');
 const urls=[],revoked=[],timers=[],draws=[],clicks=[],encoded=[];
 const options={w:4000,h:3000,broken:false,large:false};
 const screen={
  Home:H,Blob,
  URL:{createObjectURL(file){urls.push(file);return 'blob:fixture-'+urls.length},revokeObjectURL(url){revoked.push(url)}},
  Image:class {
   set src(url){
    this.source=url;this.naturalWidth=options.w;this.naturalHeight=options.h;
    queueMicrotask(()=>options.broken?this.onerror():this.onload());
   }
  },
  document:{
   body:{appendChild(node){node.attached=true}},
   createElement(kind){
    if(kind==='a')return {click(){clicks.push(this)},remove(){this.attached=false}};
    if(kind!=='canvas')throw Error('Unexpected element '+kind);
    return {
     getContext(){return {
      fillRect(...args){draws.push(['background',this.fillStyle,...args])},
      drawImage(...args){draws.push(['draw',...args])}
     }},
     toDataURL(type,quality){
      encoded.push([type,quality]);
      if(options.large&&type==='image/png')return 'x'.repeat(2800001);
      return 'data:'+type+';base64,local-encoded-pixels';
     }
    };
   }
  },
  setTimeout(fn){timers.push(fn)}
 };
 const vault=vm.runInNewContext(script+'\nVault',screen);
 return {vault,options,urls,revoked,timers,draws,clicks,encoded};
}
test('The local photo URL is revoked on success, invalid dimensions and decoding failure',async()=>{
 const {vault,options,revoked}=browserFixture();
 const file={type:'image/png',size:1024};
 const image=await vault.readPhoto(file);
 assert.equal(image.source,'blob:fixture-1');
 assert.deepEqual(revoked,['blob:fixture-1']);
 options.w=9000;options.h=6000;
 await assert.rejects(vault.readPhoto(file),/尺寸|像素/);
 options.w=1;options.h=10;
 await assert.rejects(vault.readPhoto(file),/尺寸|像素/);
 options.broken=true;
 await assert.rejects(vault.readPhoto(file),/解码/);
 assert.deepEqual(revoked,['blob:fixture-1','blob:fixture-2','blob:fixture-3','blob:fixture-4']);
});
test('Raster storage keeps only the bounded selected pixels and flattens transparency',()=>{
 const {vault,draws,options,encoded}=browserFixture();
 const image={naturalWidth:6200,naturalHeight:4000,metadata:'private filename and location'};
 const crop={x:100,y:300,w:4096,h:2048};
 const result=vault.raster(image,crop);
 assert.equal(result.w,2048);
 assert.equal(result.h,1024);
 assert.deepEqual(draws[0],['background','white',0,0,2048,1024]);
 assert.deepEqual(draws[1],['draw',image,100,300,4096,2048,0,0,2048,1024]);
 assert.equal(result.data.includes(image.metadata),false);
 assert.equal(result.data,'data:image/png;base64,local-encoded-pixels');
 options.large=true;
 const fallback=vault.raster(image,{x:20,y:10,w:2000,h:2800});
 assert.equal(fallback.h,2048);
 assert.equal(fallback.w,Math.round(2048*2000/2800));
 assert.equal(encoded.at(-1)[0],'image/jpeg');
 assert.equal(fallback.data,'data:image/jpeg;base64,local-encoded-pixels');
});
test('Project download creates one local blob, removes its temporary anchor and eventually revokes the object URL',async()=>{
 const {vault,urls,clicks,timers,revoked}=browserFixture();
 const body=V.body(building());
 vault.download(body,'application/json','户型.json');
 assert.equal(urls.length,1);
 assert.ok(urls[0] instanceof Blob);
 assert.equal(await urls[0].text(),body);
 assert.equal(clicks.length,1);
 assert.equal(clicks[0].href,'blob:fixture-1');
 assert.equal(clicks[0].download,'户型.json');
 assert.equal(clicks[0].attached,false);
 assert.equal(revoked.length,0);
 assert.equal(timers.length,1);
 timers[0]();
 assert.deepEqual(revoked,['blob:fixture-1']);
});
