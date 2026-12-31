'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const H=require('../src/home'),RF=require('../src/engine'),G=require('../src/geometry'),K=require('../src/catalog');

function room(kind='open'){
 const s=H.blank(12,8),f=s.floors[0];
 f.walls=[H.wall(G.pt(6,0),G.pt(6,8),'concrete',[{kind,t:.5,width:.9}])];
 Object.assign(s.aps[0],{x:1.5,y:4.89});
 s.targets=[H.target(f.id,10.5,4)];
 return s;
}
const ray=s=>RF.power(RF.setup(s),s.aps[0],0,s.targets[0],true);
const approx=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);

test('Legacy files, saved flags and switching back preserve the original geometry and model',()=>{
 const s=H.validate(room()),original=ray(s);
 assert.equal(s.enhanced,undefined);
 const on=H.validate(JSON.parse(JSON.stringify({...s,enhanced:true})));
 assert.equal(on.enhanced,true);
 assert.ok(ray(on).hits[0].diffraction);
 assert.deepEqual(H.validate({...on,enhanced:false}),s);
 assert.deepEqual(ray({...on,enhanced:false}),original);
 assert.throws(()=>H.validate({...s,enhanced:'false'}));
});

test('Two centimetres at the jamb no longer trigger a full 17 dB jump',()=>{
 const s=H.validate(room()),a=s.aps[0];
 const sweep=enhanced=>[4.89,4.90,4.91].map(y=>{a.y=y;return ray({...s,enhanced})});
 const basic=sweep(false),on=sweep(true);
 assert.ok(basic[0].value-basic[2].value>17);
 assert.ok(on[0].value>on[1].value&&on[1].value>on[2].value);
 approx(on[0].value-on[2].value,.339,.001);
 approx(on[1].walls,6.033,.01);
 assert.deepEqual(on.map(v=>v.hits[0].straight),[0,17,17]);
 assert.ok(on.every(v=>v.hits[0].diffraction&&v.hits[0].name.includes('绕射')));
});

test('Bounded, reciprocal open doorway loss for all bands and oblique paths',()=>{
 const s=room();s.enhanced=true;
 const a=s.aps[0],p=s.targets[0];
 for(s.band of G.bands){
  const ctx=RF.setup(s),cap=G.wallLoss(s.floors[0].walls[0],s.band);
  for(let y=.5;y<7.5;y+=.04){
   a.y=y;
   const d=RF.power(ctx,a,0,p,true);
   assert.ok(d.walls>=0&&d.walls<=cap);
   approx(d.walls,RF.direct(ctx.world,{...a,...p},a).walls);
   approx(RF.power(ctx,a,0,p),d.value);
   approx(RF.at(ctx,s.aps,[Infinity],p),d.value);
  }
  a.y=4;approx(ray(s).walls,0);
  a.y=p.y=6.2;approx(ray(s).walls,cap);p.y=4;
 }
});

test('No false doorway through glass, closed wood, above the lintel or on a different floor',()=>{
 for(const kind of ['door','window']){
  const s=room(kind);
  for(const y of [4.89,4.91]){
   s.aps[0].y=y;
   assert.deepEqual(ray({...s,enhanced:true}),ray(s));
  }
 }
 const s=room();
 s.aps[0].z=s.targets[0].z=2.45;
 assert.equal(ray({...s,enhanced:true}).walls,17);
 s.floors.push(H.floor(12,8,'二层','second'));
 s.aps[0].z=s.targets[0].z=.4;s.targets[0].floor='second';
 assert.deepEqual(ray({...s,enhanced:true}),ray(s));
 const q=room();q.floors[0].walls[0].gaps=[];
 assert.deepEqual(ray({...q,enhanced:true}),ray(q));
});

test('Only the affected wall changes, including zero-loss overrides and reversed segments',()=>{
 const s=room(),f=s.floors[0],w=f.walls[0];
 s.enhanced=true;
 const loss=ray(s).walls;
 [w.a,w.b]=[w.b,w.a];
 f.walls.push(H.wall(G.pt(8,0),G.pt(8,8),'brick'));
 approx(ray(s).walls,loss+9);
 w.loss=0;approx(ray(s).walls,9);
 assert.equal(ray(s).hits.some(h=>h.diffraction),false);
});

test('An image with facing wall ends uses the same jamb as a marked aperture, with no structural edits',()=>{
 const s=room(),f=s.floors[0],a=s.aps[0];
 s.enhanced=true;
 const original=H.clone(s);
 f.hasImage=true;
 f.walls=[H.wall(G.pt(6,0),G.pt(6,3.55),'concrete'),H.wall(G.pt(6,8),G.pt(6,4.45),'concrete')];
 const before=H.clone(s);
 assert.equal(RF.setup(s).world.levels[0].inferred,1);
 assert.equal(ray(s).hits[0].inferred,true);
 assert.deepEqual(before,s);
 for(const y of [4,4.89,4.9,4.91,6]){
  a.y=original.aps[0].y=y;
  approx(ray(s).walls,ray(original).walls);
 }
 a.y=4.89;
 assert.equal(ray({...s,enhanced:false}).walls,0);
 f.hasImage=false;assert.equal(ray(s).walls,0);
 f.hasImage=true;
 f.walls.push(H.wall(G.pt(4,4),G.pt(7,4)));
 assert.equal(RF.setup(s).world.levels[0].inferred,0);
 f.walls.pop();f.walls[1].a.x=f.walls[1].b.x=6.10;
 assert.equal(RF.setup(s).world.levels[0].inferred,0);
});

test('A clear reference point beside a traced TV does not falsely count as screened',()=>{
 for(const vertical of [false,true]){
  const s=H.blank(9,9),f=s.floors[0];
  const pos=(x,y,z=1.1)=>vertical?{x:y,y:x,z}:{x,y,z};
  const tv=K.make('tv',3,3,{w:vertical?.4:2,h:vertical?2:.4});
  tv.screenRatio=.6;f.items=[tv];
  const tx=Object.assign(s.aps[0],pos(3.2,3.2,1.3));
  s.targets=[{...H.target(f.id,1,1),...pos(3.2,5)}];
  assert.equal(ray(s).items,2);
  s.enhanced=true;
  assert.equal(ray(s).items,0);
  const target=s.targets[0];Object.assign(target,pos(6,3.2));
  assert.equal(ray(s).items,2);
  assert.ok(ray(s).hits[0].t>0);
  const ctx=RF.setup(s);
  for(const z of [.2,.6,1.1,1.7])for(const y of [3.2,4,5]){
   const p={...target,...pos(6,y,z)};
   const a=RF.power(ctx,tx,0,p,true),b=RF.direct(ctx.world,{...tx,...p},tx);
   assert.equal(a.items,b.items);
   assert.ok(a.items===0||a.items===2);
   approx(RF.power(ctx,tx,0,p),a.value);
  }
  tx.z=.3;Object.assign(target,pos(3.2,5,.3));
  assert.equal(ray(s).items,2);
  tx.z=1.3;target.z=1.1;tv.loss=7;
  assert.equal(ray(s).items,7);
 }
});
