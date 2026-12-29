'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../src/home'),G=require('../src/geometry'),C=require('../src/catalog');
const E=require('../src/engine'),S=require('../src/search');
const goals=['area','target','mean','point:2','rooms','floor'];
function compare(left,right){
 for(let i=0;i<left.length;i++)if(Math.abs(left[i]-right[i])>1e-8)return right[i]-left[i];
 return 0;
}
function reference(m,goal){
 switch(goal){
  case 'area':return [m.coverage,m.low,m.min,m.avg];
  case 'target':return [m.min,m.mean,m.coverage,m.low];
  case 'mean':return [m.mean,m.min,m.coverage,m.low];
  case 'point:2':return [m.targets[2],m.min,m.coverage,m.mean];
  case 'rooms':return [m.roomScore,m.coverage,m.low,m.min];
  case 'floor':return [Math.min(...m.floors.map(f=>f.coverage)),m.coverage,m.low,m.min];
 }
}
function verify(s,result){
 const c=E.setup(s);
 assert.deepEqual(result.base.stats,E.stats(s,c));
 assert.equal(result.samples,result.base.stats.count);
 assert.ok(result.ranked.length>0&&result.ranked.length<=3);
 if(result.validCurrent)assert.ok(compare(result.ranked[0].score,result.base.score)<=0);
 for(const [j,choice] of result.ranked.entries()){
  const {aps,stats,score,sensitivity}=choice;
  assert.deepEqual(stats,E.stats(s,c,aps));
  assert.deepEqual(score,reference(stats,result.goal));
  if(j)assert.ok(compare(result.ranked[j-1].score,score)<=0);
  for(const [i,a] of aps.entries()){
   const orig=s.aps[i];
   if(result.extended&&i===s.aps.length){
    assert.equal(a.power,18);assert.equal(a.z,1.3);assert.equal(a.beam,360);
    assert.equal(a.locked,false);assert.ok(s.aps.every(p=>p.id!==a.id));
   }else assert.deepEqual({...a,x:orig.x,y:orig.y,floor:orig.floor},orig);
   if(!result.indices.includes(i))assert.deepEqual(a,orig);
   else{
    assert.ok(S.allowed(s,a,aps,i));
    if(!result.crossFloors&&orig)assert.equal(a.floor,orig.floor);
    if(result.only)assert.ok(H.floorOf(s,a.floor).sockets.some(p=>p.x===a.x&&p.y===a.y));
   }
  }
  assert.equal(sensitivity.delta,.25);
  assert.ok(sensitivity.count>=0&&sensitivity.count<=8*result.indices.length);
  assert.ok(sensitivity.min<=stats.coverage&&sensitivity.max>=stats.coverage&&sensitivity.worst<=stats.min);
 }
}
function rooms(){
 const s=H.blank(18,10),f=s.floors[0];
 Object.assign(s.aps[0],{x:1,y:1.5});s.threshold=-61;
 for(const x of [6,12])f.walls.push(H.wall(G.pt(x,0),G.pt(x,10),'concrete',[{kind:'open',width:1.2,t:.5}]));
 for(let i=0;i<3;i++){
  f.rooms.push({x:6*i,y:0,w:6,h:10,weight:i+1,name:'分区'+i});
  s.targets.push(H.target(f.id,[2,9,16][i],4,'常用点'+i,i+1));
 }
 return H.validate(s);
}
function duplex(){
 const s=H.blank(12,8),a=s.floors[0],b=H.floor(8,6,'二层');
 s.floors.push(b);
 Object.assign(b,{ox:2,oy:1,slab:'heavy'});
 a.walls=[H.wall(G.pt(6,0),G.pt(6,8),'brick')];
 a.sockets=[G.pt(1,1),G.pt(8.764321,6),G.pt(11,2)];
 b.sockets=[G.pt(1,1),G.pt(6,4)];
 a.rooms=[{x:0,y:0,w:6,h:8,weight:1,name:'客厅'},{x:6,y:0,w:6,h:8,weight:3,name:'卧室'}];
 b.rooms=[{x:0,y:0,w:8,h:6,weight:4,name:'书房'}];
 s.aps=[H.ap(a.id,1,1),H.ap(a.id,11,2,'无线节点','mesh')];
 s.targets=[H.target(a.id,3,4),H.target(a.id,9,6),H.target(b.id,6,4,'楼上',5)];
 s.threshold=-57;
 return H.validate(s);
}

test('Every objective agrees with an independent enumeration of all two-floor socket assignments',()=>{
 const s=duplex(),original=H.clone(s),ctx=E.setup(s);
 const sockets=s.floors.flatMap(f=>f.sockets.map(p=>({...p,floor:f.id})));
 const oracle=[];
 for(const p of sockets)for(const q of sockets){
  if(p===q)continue;
  const aps=[{...s.aps[0],...p},{...s.aps[1],...q}];
  oracle.push(E.stats(s,ctx,aps));
 }
 for(const goal of goals){
  const result=S.run(s,{goal,sockets:true,crossFloors:true});
  assert.equal(result.precise,20);assert.ok(result.exhaustive&&result.validCurrent);
  const expected=oracle.map(m=>reference(m,goal)).sort(compare)[0];
  assert.equal(compare(result.ranked[0].score,expected),0);
  verify(s,result);
 }
 assert.deepEqual(s,original);
});

test('Search obeys walls, doors, mounting heights, exclusion areas and same-floor separation',()=>{
 const s=duplex(),[a,b]=s.floors;
 a.walls[0].gaps=[{kind:'open',t:.5,width:1}];
 a.zones=[{x:2,y:2,w:1,h:1}];
 a.items=[C.make('bed',4,5,{w:1,h:1}),C.make('metal',8,3,{block:false})];
 const ok=(x,y,floor=a.id)=>S.allowed(s,{x,y,floor},s.aps,0);
 assert.equal(ok(-.1,1),false);assert.equal(ok(.19,1),false);assert.equal(ok(.2,1),true);
 assert.equal(ok(6,4),false);assert.equal(ok(3,3),false);assert.equal(ok(4.5,5.5),false);
 assert.equal(ok(8.5,3.2),true);assert.equal(ok(11,2.699),false);assert.equal(ok(11,2.7),true);
 assert.equal(ok(4.5,5.5,b.id),true);assert.equal(ok(5,4,'missing'),false);
 s.aps[0].z=2.5;b.rise=2;
 assert.equal(ok(1,1,b.id),false);
 const result=S.run(s,{goal:'point:2',index:0,sockets:true,crossFloors:true});
 assert.equal(result.precise,2);assert.equal(result.ranked[0].aps[0].floor,a.id);
 verify(s,result);
});

test('Moving devices across storeys is opt-in. Locks and single-device scope are preserved',()=>{
 const s=duplex(),[lo,hi]=s.floors;
 s.aps[1].locked=true;
 const stay=S.run(s,{goal:'point:2',sockets:true});
 const move=S.run(s,{goal:'point:2',sockets:true,crossFloors:true});
 assert.equal(stay.ranked[0].aps[0].floor,lo.id);assert.equal(move.ranked[0].aps[0].floor,hi.id);
 assert.ok(move.ranked[0].score[0]>stay.ranked[0].score[0]);
 verify(s,move);verify(s,stay);
 s.aps[1].locked=false;
 const single=S.run(s,{index:1,sockets:true,crossFloors:true});
 assert.deepEqual(single.indices,[1]);verify(s,single);
 const unrestricted=S.run(s,{goal:'point:2',index:0,crossFloors:true});
 assert.equal(unrestricted.ranked[0].aps[0].floor,hi.id);verify(s,unrestricted);
});
test('Continuous search improves the three-room layout without changing the project or hiding a baseline regression',()=>{
 const s=rooms(),original=H.clone(s);
 for(const goal of goals){
  const log=[],result=S.run(s,{goal},n=>log.push(n));
  assert.equal(log.at(-1),result.checks);
  assert.ok(log.every((n,i)=>!i||n>=log[i-1]));
  assert.equal(result.exhaustive,false);
  assert.ok(result.validCurrent);
  assert.ok(result.ranked[0].score[0]>result.base.score[0]+3);
  verify(s,result);
 }
 const repeat=S.run(s,{quick:true});
 assert.deepEqual(repeat,S.run(s,{quick:true}));verify(s,repeat);
 assert.deepEqual(s,original);
});

test('Small socket sets can force a root swap and preserve sub-millimetre input precision',()=>{
 const s=duplex(),[lo,hi]=s.floors;
 s.aps[0].floor=hi.id;
 s.aps[1].z=2.5;hi.rise=2;
 lo.sockets=[G.pt(8.764321,6)];hi.sockets=[G.pt(2.135791,1)];
 const result=S.run(s,{sockets:true,crossFloors:true});
 assert.equal(result.validCurrent,false);assert.equal(result.precise,1);
 assert.equal(result.ranked[0].aps[1].x,8.764321);
 assert.equal(result.ranked[0].aps[0].x,2.135791);
 verify(s,result);
});

test('Seven occupied sockets still permit exchanging the root when exhaustive enumeration would be large',()=>{
 const s=H.blank(15,4),f=s.floors[0];s.aps=[];
 for(let i=0;i<7;i++){
  const x=1.5+i*2;f.sockets.push(G.pt(x,2));
  s.aps.push({...H.ap(f.id,x,2),power:i?0:30});
 }
 s.targets=[H.target(f.id,1,1),H.target(f.id,7.5,1),H.target(f.id,13.5,2)];
 const result=S.run(s,{goal:'point:2',sockets:true});
 assert.equal(result.exhaustive,false);assert.equal(result.ranked[0].aps[0].x,13.5);
 assert.ok(result.ranked[0].score[0]>result.base.score[0]+10);
 verify(s,result);
});

test('A slightly displaced socket tests real placement tolerance, with no spurious alternatives',()=>{
 const s=H.blank(),f=s.floors[0];
 f.sockets=[G.pt(.21,.21),G.pt(.21,.21)];
 const result=S.run(s,{sockets:true});
 assert.equal(result.precise,1);assert.equal(result.ranked.length,1);
 assert.equal(result.ranked[0].sensitivity.count,3);
 verify(s,result);
});

test('Missing data and impossible assignments report actionable errors',()=>{
 const s=H.blank(),f=s.floors[0];
 assert.throws(()=>S.run(s,{goal:'rooms'}),/房间/);
 assert.throws(()=>S.run(s,{goal:'target'}),/常用点/);
 assert.throws(()=>S.run(s,{goal:'mean'}),/常用点/);
 assert.throws(()=>S.run(s,{goal:'point:3'}),/目标/);
 assert.throws(()=>S.run(s,{sockets:true}),/插座/);
 s.aps[0].locked=true;assert.throws(()=>S.run(s),/解锁/);
 s.aps[0].locked=false;
 s.aps.push(H.ap(f.id,9,2));f.sockets=[G.pt(1,2),G.pt(1,2.1)];
 assert.throws(()=>S.run(s,{sockets:true}),/插座组合/);
 f.zones=[{x:0,y:0,w:12,h:8}];
 assert.throws(()=>S.run(s),/可行位置/);
});

test('Extension evaluates one independent wired and one wireless alternative against the original network',()=>{
 const s=duplex(),[lo,hi]=s.floors;
 s.aps[0].id='extra-3';s.aps[1].id='extra-4';
 s.aps[1].locked=true;
 const c0=E.setup(s);
 for(let i=0;i<8;i++){
  const p=H.target(lo.id,1.1+i,3);
  s.samples.push(H.reading(s,0,p,E.power(c0,s.aps[0],0,p)+5,{demo:true}));
 }
 const original=H.clone(s),ctx=E.setup(s);
 assert.ok(ctx.models[0].use);
 const log=[],result=S.extend(s,{goal:'point:2',floor:hi.id,crossFloors:true,sockets:true},n=>log.push(n));
 assert.ok(log.every((n,i)=>!i||log[i-1]<=n));assert.equal(log.at(-1),result.checks);
 assert.equal(result.extended,true);assert.deepEqual(result.indices,[2]);
 assert.equal(result.ranked.length,2);assert.equal(result.precise,6);assert.equal(result.exhaustive,true);
 assert.equal(result.ranked[0].aps.at(-1).type,'wired');
 assert.equal(result.ranked[1].aps.at(-1).type,'mesh');
 assert.deepEqual(result.base.aps,s.aps);
 for(const c of result.ranked){
  const extra=c.aps.at(-1);
  assert.equal(extra.id,'extra-5');
  assert.deepEqual(c.aps.slice(0,-1),s.aps);
  const applied=H.validate({...s,aps:c.aps}),updated=E.setup(applied);
  assert.deepEqual(updated.betas.slice(0,2),ctx.betas);
  assert.equal(updated.betas.at(-1),null);
  assert.deepEqual(c.stats,E.stats(applied,updated));
  assert.equal(Number.isFinite(c.stats.backs.at(-1)),extra.type==='mesh');
  const oracle=[{...lo.sockets[1],floor:lo.id},...hi.sockets.map(p=>({...p,floor:hi.id}))]
   .map(p=>reference(E.stats(s,ctx,[...s.aps,{...extra,...p}]),'point:2')).sort(compare)[0];
  assert.equal(compare(c.score,oracle),0);
 }
 verify(s,result);assert.deepEqual(s,original);
});

test('Extension starts on the chosen storey, accepts locked networks and refuses impossible additions',()=>{
 const s=duplex(),[lo,hi]=s.floors;
 for(const a of s.aps)a.locked=true;
 let result=S.extend(s,{goal:'area',floor:hi.id,sockets:true});
 assert.ok(result.ranked.every(c=>c.aps.at(-1).floor===hi.id));verify(s,result);
 hi.sockets=[];
 assert.throws(()=>S.extend(s,{floor:hi.id,sockets:true}),/插座组合/);
 result=S.extend(s,{goal:'floor',floor:hi.id,sockets:true,crossFloors:true});
 assert.ok(result.ranked.every(c=>c.aps.at(-1).floor===lo.id));verify(s,result);
 const fast=S.extend(s,{goal:'target',floor:hi.id,quick:true});
 assert.ok(fast.ranked.every(c=>c.aps.at(-1).floor===hi.id));verify(s,fast);
 assert.throws(()=>S.extend(s,{floor:'unknown'}),/楼层/);
 while(s.aps.length<H.limits.aps)s.aps.push(H.ap(hi.id,s.aps.length,2));
 assert.throws(()=>S.extend(s),/不能再添加/);
});

test('Large room lists and extension cross-checks retain full final scores',()=>{
 const s=duplex(),[lo]=s.floors;
 for(let i=0;i<28;i++)lo.rooms.push({x:.01+i*.35,y:.01,w:.02,h:.02,name:'角落'+i,weight:3});
 const result=S.extend(s,{floor:lo.id,goal:'area',crossFloors:true,quick:true});
 assert.equal(result.ranked[0].aps.at(-1).type,'wired');
 assert.equal(result.ranked[0].stats.floors[0].rooms.length,30);
 assert.ok(result.ranked[0].stats.floors[0].rooms.at(-1).supplemental);
 verify(s,result);
 verify(s,S.run(s,{index:0,goal:'rooms',quick:true}));
});

test('Preferred storey wins equal scores in cross-storey extension',()=>{
 const s=H.blank(),lo=s.floors[0],hi=H.floor(12,8,'二层');
 s.floors.push(hi);lo.sockets=[G.pt(1,1)];hi.sockets=[G.pt(1,1)];
 s.aps[0].power=33;s.threshold=-90;
 s.targets=[H.target(lo.id,6,4),H.target(lo.id,6,4.2),H.target(lo.id,6.2,4)];
 const result=S.extend(s,{goal:'point:2',floor:hi.id,sockets:true,crossFloors:true});
 assert.ok(result.ranked.every(c=>c.aps.at(-1).floor===hi.id));verify(s,result);
});
