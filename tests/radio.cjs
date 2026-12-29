'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../src/home'),G=require('../src/geometry'),K=require('../src/catalog'),E=require('../src/engine');
function close(a,b,tol=1e-8){assert.ok(Math.abs(a-b)<=tol,a+' ≠ '+b)}
const pos=(floor,x,y,z=1.1)=>({floor:floor.id,x,y,z});
const tx=(f,x,y,z=1.1)=>({...H.ap(f.id,x,y),z});
const vwall=(x,mat='brick')=>H.wall({x,y:0},{x,y:8},mat);

test('1 m reference, frequency order, bounded distance and horizontal directionality',()=>{
 const s=H.blank(),f=s.floors[0],a=tx(f,5,4),out=[];
 for(const band of G.bands){
  s.band=band;
  const c=E.setup(s),one=E.power(c,a,0,pos(f,6,4),true);
  close(one.value,18-20*Math.log10(4*Math.PI*G.FREQ[G.bands.indexOf(band)]*1e9/299792458));
  close(E.power(c,a,0,a),one.value);
  close(E.power(c,a,0,pos(f,7,4)),one.value-10*s.exponent*Math.log10(2));
  assert.deepEqual(one.hits,[]);
  assert.equal(one.adjust,0);
  out.push(one.value);
 }
 assert.ok(out[0]>out[1]&&out[1]>out[2]);
 const c=E.setup(s);
 a.beam=60;
 const penalty=(x,y,z)=>E.direct(c.world,a,pos(f,x,y,z)).aim;
 close(penalty(6,4),0);close(penalty(5+Math.sqrt(3),5),3);
 close(penalty(4,4),20);close(penalty(5,4,2.7),0);
 a.angle=-90;close(penalty(5,3),0);
 a.angle=270;close(penalty(5,3),0);
 assert.throws(()=>E.direct(c.world,a,{floor:'missing',x:0,y:0}),/楼层/);
});

test('Doors and windows replace a wall only within the width and height of the opening',()=>{
 const s=H.blank(),f=s.floors[0],w=vwall(6);
 w.gaps=[{t:1.5/8,kind:'open',width:1},{t:.5,kind:'door',width:1},{t:6.5/8,kind:'window',width:1}];
 f.walls=[w];
 const link=(y,z)=>E.power(E.setup(s),tx(f,1,y,z),0,pos(f,11,y,z),true);
 assert.equal(link(1.5,1.1).hits[0].kind,'open');
 close(link(1.5,1.1).walls,0);close(link(2,1.1).wall,9);
 close(link(1.5,2.2).walls,9);close(link(4,1.1).wall,3);
 close(link(6.5,.6).wall,9);close(link(6.5,1.1).wall,3);
 close(link(6.5,2.5).wall,9);
 w.cm=36;close(link(3,1.1).walls,18);
 w.loss=6.25;close(link(3,1.1).walls,6.25);
 w.loss=0;close(link(3,1.1).walls,0);
 s.band=6;close(link(4,1.1).wall,4);
});

test('Shared joints count once and a concave exterior distinguishes real crossings from tangency',()=>{
 const s=H.blank(10,10),f=s.floors[0];
 f.walls=[H.wall(G.pt(4,0),G.pt(4,4),'light'),H.wall(G.pt(4,4),G.pt(4,8),'concrete')];
 const j=E.power(E.setup(s),tx(f,1,4),0,pos(f,9,4),true);
 close(j.walls,17);assert.equal(j.hits.length,1);assert.equal(j.hits[0].wall,1);
 f.walls=[];
 f.outline=[[0,0],[10,0],[10,4],[4,4],[4,10],[0,10]].map(([x,y])=>G.pt(x,y));
 const c=E.setup(s),outside=E.power(c,tx(f,8,2),0,pos(f,2,8),true);
 close(outside.wall,34);assert.deepEqual(outside.hits.map(q=>q.kind),['exterior','exterior']);
 close(E.direct(c.world,tx(f,6,2),pos(f,2,6)).wall,0);
});

test('A facility needs a positive 3-D chord. Placement flags and RF loss are independent',()=>{
 const s=H.blank(),f=s.floors[0];
 const q=K.make('fridge',4,3,{w:2,h:2,height:1.3,block:false});
 f.items=[q];
 const ray=(y=4,z=1.1)=>E.power(E.setup(s),tx(f,1,y,z),0,pos(f,9,y,z),true);
 const entry=ray();
 close(entry.items,11);close(entry.hits[0].x,4);close(entry.hits[0].z,1.1);
 assert.equal(entry.hits[0].kind,'item');
 close(ray(3).items,0);close(ray(5).items,0);close(ray(4,1.3).items,0);
 const vertical=E.power(E.setup(s),tx(f,5,4,2),0,pos(f,5,4,.4),true);
 close(vertical.items,11);close(vertical.hits[0].z,1.3);
 q.block=true;q.loss=0;close(ray().items,0);
 q.loss=22.5;close(ray().items,22.5);
 q.height=0;close(ray().items,0);
});

function house(){
 const s=H.blank(),lo=s.floors[0],mi=H.floor(12,8,'中层'),hi=H.floor(12,8,'顶层');
 s.floors.push(mi,hi);
 Object.assign(mi,{rise:4,ox:1,oy:2,slabLoss:7});
 Object.assign(hi,{ox:2,oy:1,slabLoss:11});
 lo.walls.push(vwall(2,'light'),vwall(8));
 mi.walls.push(vwall(1),vwall(4));
 hi.walls.push(vwall(4),vwall(7,'concrete'));
 lo.items.push(K.make('pillar',5,3.75,{height:10}));
 s.aps[0]=tx(lo,1,4,1);
 s.targets=[H.target(hi.id,8,3,'楼上',1,2)];
 return H.validate(s);
}

test('World coordinates, unequal storey heights, per-floor clipping and upper-floor stair openings',()=>{
 const s=house(),[lo,mi,hi]=s.floors,a=s.aps[0],p=s.targets[0];
 const c=E.setup(s),parts=E.clipRay(c.world,a,p);
 assert.deepEqual(parts.map(q=>q.floor),[lo.id,mi.id,hi.id]);
 close(parts[0].t1,.25);close(parts[1].t1,.75);
 close(parts[1].a.x,2.25);close(parts[1].a.y,2);close(parts[1].a.z,0);
 close(parts[2].a.x,5.75);close(parts[2].a.y,3);
 const r=E.power(c,a,0,p,true);
 close(r.d,Math.hypot(9,8));close(r.walls,4+9+17);close(r.slab,7+11);close(r.items,0);
 assert.deepEqual(r.hits.map(q=>q.kind),['wall','slab','wall','slab','wall']);
 close(r.hits[1].below.x,3.25);close(r.hits[3].below.z,4);
 close(r.wall,r.hits.reduce((n,h)=>n+h.loss,0));
 const rev=E.power(c,tx(hi,8,3,2),0,a,true);
 close(rev.raw,r.raw);close(rev.slab,r.slab);close(rev.items,0);
 lo.items.push(K.make('stairs',3,3.5,{w:.5,h:1}));
 close(E.power(E.setup(s),a,0,p,true).slab,18);
 mi.items.push(K.make('stairs',2,1.5,{w:.5,h:1}));
 const stair=E.power(E.setup(s),a,0,p,true);
 close(stair.slab,11);assert.equal(stair.hits[1].kind,'stairs');
 close(stair.raw-r.raw,7);
 hi.slabLoss=0;close(E.power(E.setup(s),a,0,p,true).slab,0);
});

test('Exterior gaps do not invent slabs where neither footprint exists',()=>{
 const s=H.blank(4,4),lo=s.floors[0],hi=H.floor(4,4);
 s.floors.push(hi);hi.ox=20;
 const r=E.power(E.setup(s),tx(lo,2,2,1.5),0,pos(hi,2,2,1.5),true);
 close(r.slab,0);close(r.walls,34);
 hi.ox=1.5;hi.oy=1.25;
 const aligned=E.power(E.setup(s),tx(lo,3,3),0,pos(hi,1.5,1.75),true);
 close(aligned.d,3);close(aligned.walls,0);close(aligned.slab,15);
});
test('One-hop wireless backhaul limits attachment and score reuse observes a moved root',()=>{
 const s=H.blank(),f=s.floors[0];
 f.walls=[vwall(6,'concrete')];
 s.aps=[tx(f,1,4),{...tx(f,11,4),type:'mesh'}];
 const c=E.setup(s),p=pos(f,10.6,4),backs=E.backhauls(c,s.aps),r=E.at(c,s.aps,backs,p,true);
 assert.equal(backs[0],Infinity);close(backs[1],E.power(c,s.aps[0],0,s.aps[1]));
 assert.ok(r.links[1].value>backs[1]);close(r.links[1].net,backs[1]);
 close(r.value,E.at(c,s.aps,backs,p));
 const points=E.gridFor(s,200),score=E.scorer(s,c,points,8),first=score(s.aps);
 const moved=[{...s.aps[0],x:8},s.aps[1]],after=score(moved);
 assert.ok(after.backs[1]>first.backs[1]);
 assert.deepEqual(after,E.stats(s,c,moved,points));assert.deepEqual(first,score(s.aps));
 s.aps[1].type='wired';assert.equal(score(s.aps).backs[1],Infinity);
});

test('Area weighting, room priorities and weighted targets remain distinct',()=>{
 const s=H.blank(10,10),big=s.floors[0],small=H.floor(2,2,'阁楼');
 small.slabLoss=60;s.floors.push(small);
 big.rooms=[{x:.01,y:.01,w:.01,h:.01,name:'窄角',weight:5}];
 small.rooms=[{x:0,y:0,w:2,h:2,name:'角落',weight:1}];
 s.targets=[H.target(big.id,5,5,'书桌',1),H.target(small.id,1,1,'卧室',4)];
 const c=E.setup(s),points=E.gridFor(s,500),m=E.stats(s,c,s.aps,points);
 assert.equal(m.count,points.length);assert.equal(m.floors[0].count+m.floors[1].count,m.count);
 close(points.reduce((n,p)=>n+p.areaWeight,0),104);
 close(m.coverage,100*100/104);close(m.worstFloor,0);
 close(m.avg,(m.floors[0].avg*100+m.floors[1].avg*4)/104);
 assert.ok(m.low>=m.floors[0].floor);
 close(m.roomScore,100*5/6);
 assert.equal(m.floors[0].rooms[0].supplemental,true);
 assert.equal(m.floors[0].rooms[0].count,1);
 close(m.mean,(m.targets[0]+4*m.targets[1])/5);
 close(m.min,m.targets[1]);
 const absent=E.stats(s,c,s.aps,[]);
 for(const k of ['coverage','avg','low','floor','roomScore','worstFloor'])assert.equal(absent[k],null);
 assert.equal(absent.floors[0].rooms[0].coverage,null);
 assert.equal(E.stats(s,c,s.aps,points.filter(p=>p.floor===small.id)).coverage,null);
});

test('A small translated outline and an L-shaped polygon both yield valid indoor samples',()=>{
 const s=H.blank(100,100),f=s.floors[0];
 f.outline=H.rectangle(1.2,1.1).map(p=>G.pt(p.x+97.3,p.y+80.6));
 s.aps[0]=tx(f,98,81);
 const points=E.gridFor(H.validate(s));
 assert.ok(points.length>50&&points.every(p=>G.inside(f.outline,p)));
 close(points.reduce((n,p)=>n+p.areaWeight,0),1.32);
 f.outline=[[0,0],[100,0],[100,1],[1,1],[1,100],[0,100]].map(([x,y])=>G.pt(x,y));
 f.rooms=[{x:10,y:10,w:1,h:1,name:'轮廓外',weight:5}];
 s.aps[0]=tx(f,.5,.5);
 assert.deepEqual(E.sampleFloor(f,s.rx,0),[]);
 const q=E.sampleFloor(f,s.rx,150);
 assert.equal(q.length,1);assert.ok(G.inside(f.outline,q[0]));
 close(q[0].areaWeight,199);
 const stats=E.stats(s,E.setup(s),s.aps,q);
 assert.equal(stats.floors[0].rooms[0].count,0);assert.equal(stats.roomScore,null);
});

test('One-bounce demonstration respects geometry, openings and storeys and leaves coverage unchanged',()=>{
 const s=H.blank(10,8),f=s.floors[0],a=tx(f,2,4),p=pos(f,8,4);
 const other=H.floor(10,8,'顶层');s.floors.push(other);
 const c=E.setup(s),before=E.power(c,a,0,p),paths=E.reflections(c,a,p);
 assert.ok(paths.every((ray,i)=>!i||paths[i-1].db>=ray.db));
 const top=paths.find(r=>r.i===0);
 close(top.hit.x,5);close(top.hit.y,0);close(top.d,10);close(top.delta,4);
 close(top.base,before);close(top.lambda,c.world.lambda);
 assert.ok(Number.isFinite(top.sum));close(before,E.power(c,a,0,p));
 assert.equal(E.reflections(c,a,pos(other,8,4)).length,0);
 assert.equal(E.reflections(c,a,p,0).length,0);
 const w=H.wall(G.pt(0,2),G.pt(10,2),'brick');
 f.walls=[w];assert.ok(E.reflections(E.setup(s),a,p).some(r=>r.i===0));
 w.gaps=[{t:.5,width:1,kind:'open'}];
 assert.ok(!E.reflections(E.setup(s),a,p).some(r=>r.i===0));
});

test('Fast best-link selection agrees with full diagnostics, even for positively calibrated links',()=>{
 const s=house(),[lo,mi,hi]=s.floors;
 s.aps.push(tx(mi,2,4),{...tx(hi,1,2),type:'mesh'},tx(lo,10,7),tx(hi,7.5,3));
 const ctx=E.setup(s);
 ctx.betas[4]=[12,1,.25];
 const backs=E.backhauls(ctx,s.aps),points=E.gridFor(s,320);
 for(const p of points){
  const detail=E.at(ctx,s.aps,backs,p,true),fast=E.at(ctx,s.aps,backs,p);
  close(detail.value,fast);
  close(fast,Math.max(...detail.links.map(r=>r.net)));
 }
 const p=G.pt(5,4);
 close(E.at(ctx,s.aps,backs,p),E.at(ctx,s.aps,backs,{...p,floor:lo.id}));
 assert.deepEqual(E.scorer(s,ctx,points,8)(s.aps),E.stats(s,ctx,s.aps,points));
});

test('Seeded reciprocal rays conserve loss, floor coordinates and hit order',()=>{
 const s=house(),fs=s.floors;
 for(const f of fs)f.items.push(K.make('fridge',2.5,2.5,{w:2,h:2,height:1.9}));
 const c=E.setup(s);
 let seed=71431;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const endpoint=f=>tx(f,.2+11.6*random(),.2+7.6*random(),.1+(f.rise-.2)*random());
 for(let i=0;i<300;i++){
  const fa=fs[i%3],fb=fs[Math.floor(i/3)%3],a=endpoint(fa),b=endpoint(fb);
  const r=E.power(c,a,0,b,true),rev=E.power(c,b,0,a,true);
  close(r.raw,rev.raw);close(r.value,E.power(c,a,0,b));close(r.wall,r.walls+r.slab+r.items);
  close(r.wall,r.hits.reduce((sum,h)=>sum+h.loss,0));
  let previous=-1;
  for(const h of r.hits){
   const f=c.world.byId.get(h.floor);
   assert.ok(h.t>=previous&&h.t>=0&&h.t<=1);previous=h.t;
   close(h.x+f.ox,(a.x+fa.ox)*(1-h.t)+(b.x+fb.ox)*h.t);
   close(h.y+f.oy,(a.y+fa.oy)*(1-h.t)+(b.y+fb.oy)*h.t);
   assert.ok(h.z>=-1e-8&&h.z<=f.rise+1e-8);
  }
 }
});
