'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const H=require('../src/home.js');
const M=require('../src/measure.js');
const RF=require('../src/engine.js');
const K=require('../src/catalog.js');

const room=()=>({...H.blank(12,8),enhanced:true});
const flat=()=>({raw:-60,d:10,l:1,wall:0});
const fit=(s,fn=flat)=>M.fit(s,s.aps[0],fn);
const add=(s,x,value,opts={})=>s.samples.push(H.reading(s,0,{x,y:2},value,opts));

test('Calibration needs four distinct locations, meaningful validation gains and an enabled switch',()=>{
 const s=room();
 assert.deepEqual(fit(s).beta,[0,0,0]);
 for(const x of [1,2,3,3])add(s,x,-65);
 assert.equal(fit(s).eligible,false);
 add(s,4,-65);
 const m=fit(s);
 assert.equal(m.method,'bias');
 assert.equal(m.m,4);
 assert.equal(m.use,true);
 assert.deepEqual(m.beta,[-5,0,0]);
 assert.equal(m.after,0);
 assert.equal(fit({...s,learn:false}).use,false);
 const {enhanced,...classic}=s;
 assert.deepEqual(fit({...s,enhanced:false}),fit(classic));
 for(const r of s.samples)r.value=-60.4;
 assert.equal(fit(s).eligible,false);
});

test('Repeated training spikes are ignored only in training and never erased',()=>{
 const s=room();
 for(const x of [1,2,3,4,4])add(s,x,-65);
 add(s,4,-104);
 for(const value of [-65,-65,-104])add(s,6,value,{holdout:true});
 add(s,6.1,-15);
 const original=H.clone(s),m=fit(s);
 assert.deepEqual(s,original);
 assert.equal(m.repeatOutliers,1);
 assert.equal(m.trainingCount,6);
 assert.equal(m.isolated,1);
 assert.equal(m.holdoutCount,1);
 assert.equal(m.holdoutBefore,18);
 assert.equal(m.holdoutApplied,13);
 assert.equal(m.use,true);
 assert.deepEqual(m.beta,[-5,0,0]);
 assert.deepEqual(fit({...s,samples:s.samples.slice().reverse()}),m);
 for(const r of s.samples)if(r.holdout)r.value=-30;
 add(s,8,-20,{revision:0});
 add(s,9,-20,{band:2.4});
 add(s,10,-20,{ap:'other'});
 const changed=fit(s);
 assert.equal(changed.stale,1);
 assert.equal(changed.holdoutApplied,35);
 for(const key of ['beta','method','held','use','txCheck'])assert.deepEqual(changed[key],m[key]);
 add(s,7,-56,{demo:true});
 assert.equal(fit(s).use,false);
});

test('Huber weights bound one erroneous site and a shared loss trend promotes the path model',()=>{
 const s=room();
 for(let x=1;x<=6;x++)add(s,x,x===5?-20:-65);
 const m=fit(s);
 assert.ok(m.use&&Math.abs(m.beta[0]+5)<1);
 s.samples=[];
 for(let x=1;x<=8;x++)add(s,x,x%2?-64:-56);
 const trend=fit(s,(tx,p)=>({...flat(),wall:p.x%2?12:0}));
 assert.ok(trend.use&&trend.after<1.5);
 assert.equal(trend.method,'path');
 assert.ok(trend.beta[2]<0);
});

test('Cross-position validation rejects an offset that would worsen predictions after moving the AP',()=>{
 const s=room();
 for(const x of [1,9]){
  s.aps[0].x=x;
  for(let j=1;j<=6;j++)add(s,j,-60+x,{batch:'B'+x});
 }
 const overfit=fit(s);
 assert.ok(overfit.before-overfit.after>=.5);
 assert.deepEqual(overfit.txCheck,{count:2,before:5,after:8});
 assert.equal(overfit.use,false);
 for(const r of s.samples)r.value=-55;
 assert.deepEqual(fit(s).txCheck,{count:2,before:5,after:0});
 assert.equal(fit(s).use,true);
 for(const r of s.samples)if(r.tx.x===9)r.tx.x=1.1;
 assert.equal(fit(s).txCheck,null);
});

test('Two floors with synthetic opposing wall and slab residuals use separate terms on unseen sites',()=>{
 const s=room();
 s.floors.push(H.floor(12,8,'二层','f2'));
 s.aps[0].x=1;
 s.floors[0].walls.push(H.wall({x:5,y:0},{x:5,y:8},'concrete'));
 const ap=s.aps[0],base=RF.setup(s);
 for(const [j,floor] of s.floors.entries())for(let y=.5;y<8;y++)for(const holdout of [false,true]){
  const p={x:(j?3:7)+Number(holdout),y,floor:floor.id,z:s.rx};
  const value=RF.power(base,ap,0,p)+(j?5:-5);
  s.samples.push(H.reading(s,0,p,value,{holdout}));
 }
 const ctx=RF.setup(H.validate(s)),m=ctx.models[0];
 assert.equal(m.m,16);
 assert.equal(m.holdoutCount,16);
 assert.equal(m.method,'split');
 assert.equal(m.beta[2],0);
 assert.ok(m.beta[3]<0&&m.beta[4]>0);
 assert.equal(m.holdoutBefore,5);
 assert.ok(m.use&&m.holdoutApplied<.5);
 assert.ok(RF.setup({...s,enhanced:false}).models[0].holdoutApplied>4);
 for(const p of s.samples){
  const detailed=RF.power(ctx,ap,0,p,true);
  assert.equal(RF.power(ctx,ap,0,p),detailed.value);
  assert.ok(Math.abs(detailed.value-p.value)<.5);
 }
});

test('Suggestions prefer nearby reference, screened and clear paths and skip blocked furniture',()=>{
 const s=room(),f=s.floors[0],ap=s.aps[0];
 ap.x=1;
 f.walls.push(H.wall({x:6,y:0},{x:6,y:8},'concrete'));
 f.items.push(K.make('bed',2,1));
 const ctx=RF.setup(s),power=p=>RF.power(ctx,ap,0,p,true);
 const opts=[[3,4],[3,2],[5,4],[8,4]].map(([x,y])=>({x,y}));
 assert.ok(M.suggest(s,0,opts,p=>power(p).value,f.id));
 for(const x of [3,8,5]){
  const q=M.suggest(s,0,opts,power,f.id);
  assert.equal(q.x,x);
  assert.equal(q.y,4);
  assert.equal(q.db,power(q).value);
  assert.deepEqual(M.suggest(s,0,opts.slice().reverse(),power,f.id),q);
  // The guided measurement flow reserves points before obtaining RSSI.
  s.samples.push({...q,ap:ap.id,band:s.band,revision:s.revision,demo:false});
 }
 assert.equal(M.suggest(s,0,opts,power,f.id),null);
});

test('After moving, a walk reuses unambiguous original locations and never mixes transmitters',()=>{
 const s=room(),f=s.floors[0];
 for(let j=1;j<=6;j++)add(s,j,-65,{site:'s'+j,holdout:j>4,z:1+j/20});
 assert.deepEqual(M.walkPlan(s,0,f.id,'第一批'),{batch:'第一批',sources:[]});
 s.aps[0].x+=1;
 const plan=M.walkPlan(s,0,f.id,'第一批');
 assert.equal(plan.batch,'复测 1');
 const [{name,points}]=plan.sources;
 assert.equal(name,'第一批');
 assert.equal(points.length,6);
 assert.equal(points.filter(q=>q.holdout).length,2);
 assert.equal(points[1].p.z,1.1);
 assert.ok(points.every(q=>!('value' in q)));
 add(s,1,-60,{batch:plan.batch,site:'s1',z:1.05});
 const resumed=M.walkPlan(s,0,f.id,'第一批',p=>p.x!==3);
 assert.equal(resumed.batch,plan.batch);
 assert.deepEqual(resumed.sources[0].points.map(q=>q.site),['s2','s4','s5','s6']);
 add(s,6,-80,{batch:'第一批'});
 assert.deepEqual(M.walkPlan(s,0,f.id,'第一批').sources,[]);
 s.revision++;
 assert.deepEqual(M.walkPlan(s,0,f.id,'第一批'),{batch:'第一批',sources:[]});
});

test('A guide avoids image margins, excludes occupied areas and falls back on an empty scan',()=>{
 const s=room(),f=s.floors[0],points=RF.gridFloor(s,f,750);
 const width=480,height=320,data=new Uint8ClampedArray(width*height*4).fill(255);
 f.items.push(K.make('bed',3,2));
 const paper={width,height,data},fallback=M.walkGrid(s,f,points);
 assert.deepEqual(M.walkGrid(s,f,points,paper),fallback);
 for(let y=60;y<260;y++)for(let x=80;x<400;x++){
  if(x<88||x>391||y<68||y>251){const k=(y*width+x)*4;data.fill(0,k,k+3)}
 }
 const grid=M.walkGrid(s,f,points,paper);
 assert.ok(grid.length>24&&grid.length<fallback.length);
 assert.ok(grid.every(p=>p.x>2&&p.x<10&&p.y>1.5&&p.y<6.5));
 assert.ok(grid.every(p=>p.y<2||p.y>2+f.items[0].h||p.x<3||p.x>3+f.items[0].w));
});

test('A tinted wood floor still gets walkable points, clear of the margins and dark walls',()=>{
 const s=room(),f=s.floors[0],points=RF.gridFloor(s,f,750);
 const width=480,height=320,data=new Uint8ClampedArray(width*height*4).fill(255);
 for(let y=40;y<280;y++)for(let x=60;x<420;x++){
  const wall=x<70||x>=410||x>=235&&x<245||y<50||y>=270;
  const wood=x<235&&x%9<5?[177,133,85]:[190,143,90];
  data.set(wall?[28,28,28]:x<235?wood:[231,231,231],(y*width+x)*4);
 }
 const grid=M.walkGrid(s,f,points,{width,height,data});
 assert.ok(grid.filter(q=>q.x<6).length>24);
 assert.ok(grid.filter(q=>q.x>6).length>24);
 assert.ok(grid.every(q=>q.x>1.75&&q.x<10.25&&q.y>1.25&&q.y<6.75&&Math.abs(q.x-6)>.125));
 assert.ok(grid.every(q=>q.space>=0&&q.space<=1));
 assert.ok(points.every(q=>!('space' in q)));
 const tight={floor:f.id,x:3,y:3,space:0},clear={...tight,x:4,space:1};
 const pick=on=>M.suggest({...s,enhanced:on},0,[tight,clear],()=>-68,f.id);
 assert.equal(pick(true).x,4);
 assert.equal(pick(false).x,3);
 assert.ok(!('space' in pick(true)));
});
