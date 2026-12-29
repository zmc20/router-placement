'use strict';
// Standalone editor and planning advice tests. Only Node built-ins and the
// application's pure modules are needed. No browser, DOM or local storage.
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../src/geometry'),C=require('../src/catalog'),H=require('../src/home');
const D=require('../src/editor'),L=require('../src/layout'),I=require('../src/insights');
const E=require('../src/engine'),S=require('../src/search');
const {pt}=G;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' differs from '+b);
const sel=(kind,i=0,j=0)=>({kind,i,j});
const view=(s,kind,i=0,j=0,f=0)=>({floor:s.floors[f].id,sel:sel(kind,i,j)});
const tool=(s,tool,options={})=>({floor:s.floors[0].id,tool,...options});
const valid=t=>D.repair(t).s;
const metrics=s=>E.stats(s,E.setup(s));
const primary=s=>s.aps[0];
const first=s=>s.floors[0];
function twoFloors(){
 const s=H.blank(12,8);
 s.floors.push(H.floor(9,7,'二层','up'));
 return s;
}
test('editing fields creates a new document and marks only structural edits stale',()=>{
 const s=H.blank(),f=first(s);
 f.walls.push({...H.wall(pt(2,0),pt(2,7)),loss:25});
 f.items.push(C.make('bed',8,1));
 f.slabLoss=22;
 s.samples.push(H.reading(s,0,pt(3,6),-55));
 const original=H.clone(s),v=view(s,'items');
 for(const [key,value] of [['global.name','新家'],['global.band',2.4],['global.threshold',-72],['global.rx',1.45],['floor.name','客房层'],['obj.name','双人床'],['obj.block',false]]){
  const t=valid(D.field(s,v,key,value));
  assert.equal(t.revision,s.revision,key);assert.deepEqual(s,original);
 }
 for(const [key,value] of [['floor.ox',1.25],['floor.oy',-3],['floor.rise',3.6],['floor.slab','light'],['floor.outer','wood'],['obj.x',8.5],['obj.height',1.25],['obj.loss',6]]){
  const t=valid(D.field(s,v,key,value));
  assert.equal(t.revision,s.revision+1,key);assert.equal(t.samples[0].revision,s.revision);
  if(key==='floor.slab')assert.equal(first(t).slabLoss,null);
  assert.deepEqual(s,original);
 }
 const t=valid(D.field(s,view(s,'walls'),'obj.mat','concrete')),wall=first(t).walls[0];
 assert.equal(wall.mat,'concrete');assert.equal(wall.cm,G.materials.concrete.cm);assert.equal(wall.loss,null);
 assert.ok(D.structural('gaps'));assert.equal(D.structural('rooms'),false);
 for(const k of ['global.revision','floor.id','obj.source'])assert.throws(()=>D.field(s,v,k,1));
 assert.throws(()=>D.field(s,{floor:f.id},'obj.name','失去选择'));
 assert.equal(D.locate(s,f,null),null);
 assert.equal(D.collection(s,f,'vertices'),f.outline);
 assert.equal(D.collection(s,f,'targets'),s.targets);
});
test('snapping honors vertex and edge precedence, 5 cm increments, bypass, and floor limits',()=>{
 const f=H.floor(12,8);
 f.walls.push(H.wall(pt(2,2),pt(8,2)));
 assert.deepEqual(D.snap(f,pt(2.04,1.98),.15),pt(2,2));
 assert.deepEqual(D.snap(f,pt(4.02,2.07),.18),pt(4,2));
 assert.deepEqual(D.snap(f,pt(4.02,2.07),.18,null,false,0),pt(4,2.05));
 assert.deepEqual(D.snap(f,pt(4.02,2.07),.18,null,true),pt(4.02,2.07));
 assert.deepEqual(D.snap(f,pt(6.08,6.08),.12,pt(6,7)),pt(6,6.1));
 assert.deepEqual(D.snap(f,pt(-.01,8.6),.05,null,true),pt(0,8));
 assert.equal(D.wallAt(f,pt(4,4)),null);
 assert.equal(D.wallAt(f,pt(4,2.08),.01).kind,'walls');
});
test('dragging and numeric endpoint changes preserve joints, including outline vertices',()=>{
 const s=H.blank(),f=first(s);
 f.walls.push(H.wall(pt(0,0),pt(4,2)),H.wall(pt(4,2),pt(4,7)),H.wall(pt(4,2),pt(9,1)));
 const original=H.clone(s),sameJoint=(t,a)=>{
  const [a0,a1,a2]=first(t).walls;
  assert.deepEqual(a0.b,a);assert.deepEqual(a1.a,a);assert.deepEqual(a2.a,a);assert.equal(t.revision,2);
 };
 sameJoint(valid(D.relocate(s,f.id,sel('walls'),.47,.18,{end:'b'})),pt(4.45,2.2));
 sameJoint(valid(D.field(s,view(s,'walls'),'obj.bx',4.78)),pt(4.78,2));
 sameJoint(valid(D.relocate(s,f.id,sel('walls',1),.3,.35)),pt(4.3,2.35));
 for(const t of [valid(D.relocate(s,f.id,sel('vertices'),.25,0)),valid(D.field(s,view(s,'vertices'),'obj.x',.25))]){
  assert.deepEqual(first(t).outline[0],pt(.25,0));
  assert.deepEqual(first(t).walls[0].a,first(t).outline[0]);
 }
 assert.deepEqual(s,original);
 assert.throws(()=>D.relocate(s,f.id,sel('walls',100),0,1));
});
test('openings are positioned along the wall, separated, clamped to ends and individually removable',()=>{
 const s=H.blank(),q=D.place(s,tool(s,'walls',{wall:'brick'}),pt(9,2),pt(1,2));
 assert.deepEqual(q.sel,{kind:'walls',i:0});
 const t=valid(q.t),f=first(t),v=tool(t,'gaps',{openKind:'door',openWidth:1});
 const g=D.place(t,v,pt(3,2.1)),u=valid(g.t),wall=first(u).walls[0];
 assert.deepEqual(g.sel,{kind:'gaps',i:0,j:0});
 close(D.locate(u,first(u),g.sel).t,.25);
 assert.equal(D.wallAt(first(u),pt(3.4,2.05)).kind,'gaps');
 assert.equal(D.wallAt(first(u),pt(5,2.05)).kind,'walls');
 assert.throws(()=>D.place(u,v,pt(3.4,2)),/重叠/);
 assert.throws(()=>D.place(u,v,pt(5,4)),/内墙/);
 assert.throws(()=>D.place(u,{...v,openWidth:9},pt(6,2)),/宽/);
 const moved=valid(D.relocate(u,f.id,g.sel,20,4)),last=first(moved).walls[0].gaps[0];
 close(last.t,1-.5/8);
 const edited=valid(D.field(u,view(u,'gaps'),'obj.mid',5));
 close(first(edited).walls[0].gaps[0].t,5/8);
 const withWindow=valid(D.place(u,{...v,openKind:'window'},pt(6,2)).t);
 assert.throws(()=>valid(D.relocate(withWindow,f.id,sel('gaps',0,1),-3,0)));
 const after=valid(D.erase(withWindow,f.id,g.sel));
 assert.equal(first(after).walls[0].gaps[0].kind,'window');
 assert.equal(first(valid(D.erase(after,f.id,q.sel))).walls.length,0);
 assert.equal(wall.gaps.length,1);assert.equal(s.revision,1);
 for(const [a,b] of [[pt(1,2),pt(7,2)],[pt(1,3),pt(1,3.1)],[pt(0,0),pt(0,6)]]){
  assert.throws(()=>valid(D.place(t,tool(t,'walls',{wall:'brick'}),b,a).t));
 }
});
test('placement handles all point and rectangle tools, reverse drag, size minima and rotation',()=>{
 const s=H.blank(),id=first(s).id;
 for(const k of ['labels','sockets','targets','aps']){
  const {t,sel:q}=D.place(s,tool(s,k,{apType:'mesh'}),pt(1.2,2.3));
  const u=valid(t),p=D.locate(u,first(u),q);
  assert.equal(p.x,1.2);assert.equal(p.y,2.3);assert.equal(u.revision,1);
  if(k==='targets'){assert.equal(p.z,s.rx);assert.equal(p.floor,id)}
  if(k==='aps'){assert.equal(p.type,'mesh');assert.equal(p.floor,id)}
  assert.deepEqual(valid(D.erase(u,id,q)),s);
 }
 for(const k of ['rooms','zones']){
  const v=tool(s,k),{t,sel:q}=D.place(s,v,pt(1,1),pt(4,3));
  const u=valid(t),r=D.locate(u,first(u),q);
  assert.deepEqual([r.x,r.y,r.w,r.h],[1,1,3,2]);
  assert.equal(u.revision,1);if(k==='rooms')assert.equal(r.weight,1);
  const resized=valid(D.relocate(u,id,q,-12,9,{size:true}));
  assert.equal(first(resized)[k][0].w,.08);assert.equal(first(resized)[k][0].h,7);
  const end=valid(D.relocate(u,id,q,10,20));
  assert.deepEqual([first(end)[k][0].x,first(end)[k][0].y],[9,6]);
  assert.throws(()=>D.place(s,v,pt(.01,.12),pt(0,0)));
 }
 const v=tool(s,'items',{item:'closet',angle:90});
 const placed=D.place(s,v,pt(3,3)),t=valid(placed.t),orig=first(t).items[0],active=view(t,'items');
 assert.equal(orig.angle,90);assert.equal(orig.w,C.items.closet.h);assert.equal(orig.h,C.items.closet.w);
 let rotated=t;
 for(let n=1;n<=4;n++){
  rotated=valid(D.rotate(rotated,active));
  const i=first(rotated).items[0];
  close(i.x+i.w/2,3);close(i.y+i.h/2,3);assert.equal(i.angle,(90+n*90)%360);
 }
 assert.equal(rotated.revision,t.revision+4);
 const clipped=D.itemAt(first(s),pt(12,8),'bed',0);
 close(clipped.x+clipped.w,12);close(clipped.y+clipped.h,8);
 assert.throws(()=>D.itemAt(H.floor(2,2),pt(1,1),'car',0));
 assert.throws(()=>D.place(s,v,pt(-1,1)));
 const narrow=H.blank(2.5,7),car=valid(D.place(narrow,tool(narrow,'items',{item:'car',angle:0}),pt(1.25,3)).t);
 assert.throws(()=>D.rotate(car,view(car,'items')),/旋转/);
});
test('concave exterior prevents invisible equipment after insertion, rotation and dragging',()=>{
 const s=H.blank(10,8),f=first(s);
 f.outline=[pt(0,0),pt(10,0),pt(10,4),pt(6,4),pt(6,8),pt(0,8)];
 primary(s).x=2;primary(s).y=2;
 const v=tool(s,'items',{item:'bed',angle:0});
 assert.throws(()=>valid(D.place(s,v,pt(5.8,6)).t));
 const t=valid(D.place(s,v,pt(3,6)).t);
 assert.throws(()=>valid(D.relocate(t,f.id,sel('items'),5,0)));
 const q=valid(D.place(s,tool(s,'items',{item:'closet',angle:90}),pt(5.55,6)).t);
 assert.throws(()=>valid(D.rotate(q,view(q,'items'))));
 assert.deepEqual(first(s).items,[]);
 assert.throws(()=>valid(D.place(s,tool(s,'walls',{wall:'brick'}),pt(9,3),pt(5,7)).t));
});
test('wall conflicts relocate only unlocked devices; open door gaps are traversable',()=>{
 const s=H.blank(),f=first(s),wall=H.wall(pt(6,0),pt(6,8),'brick',[{kind:'open',width:.92,t:.5}]);
 f.walls.push(wall);s.samples.push(H.reading(s,0,pt(9,6),-55));
 assert.equal(D.repair(s).moves.length,0);
 const t=D.field(s,view(s,'gaps'),'obj.kind','door'),original=H.clone(t);
 assert.throws(()=>H.validate(t));
 const repaired=D.repair(t);
 assert.equal(repaired.moves.length,1);assert.equal(H.conflicts(repaired.s).length,0);
 assert.ok(G.dist(primary(repaired.s),primary(s))>0);
 assert.deepEqual(t,original);
 assert.equal(repaired.s.samples[0].tx.x,6);assert.equal(repaired.s.samples[0].revision,1);
 const locked=H.clone(t);primary(locked).locked=true;
 assert.throws(()=>D.repair(locked),/解锁/);
 const full=H.clone(t);first(full).zones.push({x:0,y:0,w:12,h:8});
 assert.throws(()=>D.repair(full),/可用位置/);
 // Regression: at x=5.842 the nearest coarse sample permitted by a .19 m
 // margin is too close to a brick wall for the .20 m optimizer margin.
 const nearWall=H.blank();primary(nearWall).x=5.842;
 first(nearWall).walls.push(H.wall(pt(5.842,0),pt(5.842,8),'brick'));
 const fixed=valid(nearWall);assert.ok(S.allowed(fixed,primary(fixed)));
});
test('locked devices keep their position and dependent readings are deleted only with their own AP',()=>{
 const s=H.blank(),id=first(s).id;
 s.aps.push(H.ap(id,2,3,'分机','mesh','child'));s.aps[1].locked=true;
 s.samples.push(H.reading(s,0,pt(2,6),-66),H.reading(s,1,pt(10,2),-74));
 const v=view(s,'aps',1);
 for(const key of ['x','y','z','floor'])assert.throws(()=>D.field(s,v,'obj.'+key,1));
 assert.equal(valid(D.field(s,v,'obj.power',14)).aps[1].power,14);
 assert.throws(()=>D.relocate(s,id,v.sel,1,0));
 assert.throws(()=>D.erase(s,id,v.sel));
 assert.throws(()=>D.erase(s,id,sel('aps')));
 const u=valid(D.field(s,v,'obj.locked',false)),t=valid(D.erase(u,id,v.sel));
 assert.equal(t.aps.length,1);assert.deepEqual(t.samples,[s.samples[0]]);
 assert.equal(t.revision,s.revision);assert.equal(s.samples.length,2);
});
test('cross-storey moves preserve world coordinates and clamp heights and blocked outlets',()=>{
 const s=twoFloors(),[src,dst]=s.floors;
 src.ox=-.5;src.oy=1.25;dst.ox=1.5;dst.oy=.25;dst.rise=2;
 primary(s).z=2.75;s.targets.push(H.target(src.id,5,3,'测试',3,2.35));
 s.samples.push(H.reading(s,0,pt(5,6),-68));
 for(const k of ['aps','targets']){
  const t=valid(D.field(s,view(s,k),'obj.floor',1)),p=t[k][0];
  assert.equal(p.floor,dst.id);close(p.x+dst.ox,s[k][0].x+src.ox);close(p.y+dst.oy,s[k][0].y+src.oy);
  close(p.z,dst.rise-.05);assert.equal(t.revision,s.revision);assert.deepEqual(t.samples,s.samples);
 }
 dst.items.push(C.make('metal',3.5,4.7));
 const u=valid(D.field(s,view(s,'aps'),'obj.floor',1));
 assert.ok(!G.inRect(primary(u),dst.items[0]));assert.ok(S.allowed(u,primary(u)));
 dst.zones.push({x:0,y:0,w:9,h:7});
 assert.throws(()=>D.field(s,view(s,'aps'),'obj.floor',1),/落点/);
 assert.throws(()=>D.field(s,view(s,'aps'),'obj.floor',20),/楼层/);
});
test('floor insertion copies the requested structure and clears the old drawing and slab calibration',()=>{
 const s=L.preset('flat'),f=first(s);
 f.ox=-.55;f.oy=2.3;f.slabLoss=24;
 f.bg={data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',opacity:.7};
 f.labels.push({...pt(3,3),name:'入口'});f.zones.push({x:0,y:0,w:1,h:1});
 for(const copy of ['empty','shell','full'])for(const where of ['above','below']){
  const a=D.floorAdd(s,f.id,{name:'扩建层',where,copy,w:11,h:5,rise:3.4,slab:'heavy'});
  const t=valid(a.t),q=H.floorOf(t,a.floor);
  assert.equal(t.floors[where==='above'?1:0].id,a.floor);assert.notEqual(q.id,f.id);
  assert.equal(q.ox,f.ox);assert.equal(q.oy,f.oy);assert.equal(q.rise,3.4);assert.equal(q.slab,'heavy');
  assert.equal(q.slabLoss,null);assert.equal(q.bg,null);assert.equal(t.revision,s.revision+1);
  assert.deepEqual(t.targets,s.targets);assert.deepEqual(t.aps,s.aps);
  assert.deepEqual(q.walls,copy==='empty'?[]:f.walls);assert.deepEqual(q.rooms,copy==='empty'?[]:f.rooms);
  for(const k of ['items','sockets','zones','labels'])assert.deepEqual(q[k],copy==='full'?f[k]:[]);
  if(copy==='empty'){assert.equal(q.w,11);assert.equal(q.h,5)}
  else assert.notEqual(q.walls[0],f.walls[0]);
 }
 const t=L.make({floors:6,area:480});
 assert.throws(()=>D.floorAdd(t,first(t).id,{}),/6/);
});
test('floor deletion blocks removing the last floor, root or a lock, then removes orphan receivers, TX snapshots and AP IDs',()=>{
 const s=twoFloors(),[f,g]=s.floors;
 assert.throws(()=>D.floorDelete(H.blank(),f.id));
 assert.throws(()=>D.floorDelete(s,f.id),/主路由/);
 s.aps.push(H.ap(g.id,1,1,'二层分机','wired','obsolete'));
 s.aps[1].locked=true;assert.throws(()=>D.floorDelete(s,g.id),/锁定/);
 s.aps[1].locked=false;
 s.targets.push(H.target(f.id,6,5),H.target(g.id,3,3));
 const keep=H.reading(s,0,pt(3,3),-45);
 s.samples.push(keep,H.reading(s,0,{...pt(3,3),floor:g.id},-72),
  {...keep,tx:{...keep.tx,x:1,y:1,floor:g.id}},{...keep,ap:'obsolete'});
 const q=D.floorDelete(s,g.id),t=valid(q.t);
 assert.equal(q.floor,f.id);assert.equal(t.floors.length,1);assert.equal(t.targets.length,1);
 assert.equal(t.aps.length,1);assert.deepEqual(t.samples,[keep]);assert.equal(t.revision,s.revision+1);
 assert.equal(s.samples.length,4);
});
test('advice separates item, exclusion, close-device and weak-backhaul warnings',()=>{
 const s=H.blank(),f=first(s);
 primary(s).locked=true;f.items.push(C.make('fridge',5.7,3.8));
 let tip=I.tips(s,metrics(s))[0];
 assert.equal(tip.act,'pick:aps:0');assert.match(tip.text,/冰箱/);assert.match(tip.text,/锁定/);
 f.items=[];f.zones=[{x:5,y:3,w:2,h:2}];
 assert.match(I.tips(s,metrics(s))[0].text,/禁放区/);
 f.zones=[];s.aps.push(H.ap(f.id,6.3,4,'中继','mesh','repeater'));
 assert.match(I.tips(s,metrics(s))[0].text,/70/);
 s.aps[1].x=10.4;f.walls.push({...H.wall(pt(8,0),pt(8,8),'metal'),loss:45});
 s.targets.push(H.target(f.id,11,4,'书桌'));
 const m=metrics(s),tips=I.tips(s,m);
 assert.ok(m.backs[1]<s.threshold);
 assert.ok(tips.some(t=>t.act==='pick:aps:1'&&/中继/.test(t.name+t.text)));
 assert.ok(tips.some(t=>t.act==='path:0'&&/书桌/.test(t.name)));
 assert.equal(I.tips(s,{...m,coverage:null})[0].act,'tab:edit');
});
test('rankings retain original floor and room indices, ignore unsampled rooms and sort weak first',()=>{
 const s=twoFloors();
 s.targets.push(H.target('up',1,1,'书桌'),H.target(first(s).id,2,2,'卧室'));
 const m={
  coverage:76,targets:[-50,-80],backs:[Infinity,-61,-85],
  floors:[
   {coverage:81,rooms:[{name:'空',coverage:null,low:null},{name:'近',coverage:80,low:-70}]},
   {coverage:48,rooms:[{name:'卧室',coverage:38,low:-72},{name:'书房',coverage:38,low:-84}]}
  ]
 };
 const r=I.rank(s,m);
 assert.deepEqual(r.rooms.map(q=>[q.floor,q.i]),[[1,1],[1,0],[0,1]]);
 assert.deepEqual(r.floors.map(q=>q.i),[1,0]);assert.deepEqual(r.targets.map(q=>q.i),[1,0]);assert.deepEqual(r.links.map(q=>q.i),[2,1]);
 assert.equal(m.floors[1].rooms[0].name,'卧室');
 const noNodes={...m,backs:[Infinity]};
 const tips=I.tips(s,noNodes);
 assert.ok(tips.some(q=>q.act==='floor:1'));assert.ok(tips.some(q=>q.act==='weakRoom:1:1'));
});
test('weakest point is the minimum of the unobstructed room samples, with fallback for tiny regions',()=>{
 const s=L.preset('duplex'),f=s.floors[1],r=f.rooms[0],ctx=E.setup(s),m=E.stats(s,ctx);
 const p=I.weakest(s,ctx,m,s.aps,1,0);
 assert.equal(p.floor,f.id);assert.ok(G.inRect(p,r));assert.ok(G.freePosition(f,p,.22));
 const values=E.gridFloor(s,f,1600)
  .filter(q=>G.inRect(q,r)&&G.freePosition(f,q,.22)&&!f.items.some(b=>b.block&&b.height>=s.rx&&G.inRect(q,b)))
  .map(q=>E.at(ctx,s.aps,m.backs,q));
 close(E.at(ctx,s.aps,m.backs,p),Math.min(...values));
 const t=H.blank(),b=first(t),room={name:'角落',x:2.101,y:1.201,w:.02,h:.02,weight:1};
 b.rooms.push(room);
 const z=I.weakest(t,E.setup(t),metrics(t),t.aps,0,0);
 assert.ok(G.inRect(z,room));
 const u=L.preset('ell'),e=first(u);
 e.rooms.push({name:'轮廓以外',x:e.w*.9,y:e.h*.9,w:.08,h:.08,weight:1});
 assert.throws(()=>I.weakest(u,E.setup(u),metrics(u),u.aps,0,e.rooms.length-1),/轮廓|边界/);
});
test('what-if comparisons share raw data, preserve windows, never mutate a project and re-evaluate wireless backhauls',()=>{
 const s=L.preset('duplex'),f=first(s),wall=f.walls.find(w=>w.gaps.length&&G.dist(w.a,w.b)>2.5);
 wall.gaps.push({kind:'window',width:.62,t:.65});
 assert.doesNotThrow(()=>H.validate(s));
 for(let i=0;i<8;i++)s.samples.push(H.reading(s,0,pt(2+i,.8),-52-i,{site:'点'+i}));
 const snapshot=H.clone(s),rows=I.scenarios(s);
 assert.deepEqual(s,snapshot);
 const raw={...s,samples:[],learn:false};
 assert.deepEqual(rows.map(q=>q.kind),['base','band','band','doors','doors','wired','slab','slab','walls']);
 assert.deepEqual(rows[0].m,metrics(raw));
 assert.ok(rows.find(q=>q.kind==='wired').m.backs.every(v=>v===Infinity));
 const doors=rows.filter(q=>q.kind==='doors');
 for(const [i,kind] of ['open','door'].entries()){
  const t=H.clone(raw);
  for(const floor of t.floors)for(const w of floor.walls)for(const g of w.gaps)if(g.kind!=='window')g.kind=kind;
  assert.deepEqual(doors[i].m,metrics(t));
 }
 const slabs=rows.filter(q=>q.kind==='slab');
 assert.ok(slabs[0].m.avg>=slabs[1].m.avg);
 assert.ok(rows.find(q=>q.kind==='walls').m.avg<=rows[0].m.avg);
 assert.deepEqual(I.scenarios(H.blank()).map(r=>r.kind),['base','band','band']);
 const wired=s.aps.map(a=>({...a,type:'wired'}));assert.ok(!I.scenarios(s,wired).some(q=>q.kind==='wired'));
 assert.deepEqual(s,snapshot);
});
test('user-facing metric values, deltas, location hints and unchanged alternatives',()=>{
 const s=L.preset('ell'),m=metrics(s);
 close(I.area(s),124);assert.equal(I.where(s,primary(s)),first(s).name);
 assert.equal(I.pct(null),'—');assert.equal(I.pct(45.25),'45.3%');
 for(const goal of ['area','rooms','floor','target','mean','point:0']){
  assert.equal(I.value(m,goal),S.metric(m,goal)[0]);
  assert.equal(I.percent(goal),['area','rooms','floor'].includes(goal));
  assert.ok(I.unit(m,goal).endsWith(I.percent(goal)?'%':' dBm'));assert.ok(I.names(s,goal));
 }
 assert.ok(I.names(s,'point:0').includes(s.targets[0].name));
 assert.equal(I.change(80,80.01),'基本持平');assert.equal(I.change(null,70),'—');
 assert.match(I.change(75,78),/\+3.*百分点/);assert.match(I.change(-60,-64,false),/-4.*dB/);
 const t=twoFloors(),a=primary(t),b={...a,x:a.x+2.1,y:a.y-.35};
 assert.equal(I.directions(t,a,a),'原位保留');assert.match(I.directions(t,a,b),/向右2.1 m.*向上0.35 m/);
 assert.match(I.directions(t,a,{...b,floor:'up'}),/一层.*二层/);
 assert.ok(!I.differs([a],[{...a}]));assert.ok(I.differs([a],[b]));assert.ok(I.differs([a],[]));assert.ok(I.differs([a],[{...a,floor:'up'}]));
});
