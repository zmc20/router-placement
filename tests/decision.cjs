'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const L=require('../src/layout'),H=require('../src/home'),P=require('../src/search'),F=require('../src/engine');
const I=require('../src/insights'),V=require('../src/storage'),E=require('../src/experiment'),C=require('../src/catalog');
const d=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' differs from '+b);
test('比较三种选择使用相同的起点和网格，增设保持原位，中心基准使用各路径自己的可移动集合',()=>{
 const s=L.preset('duplex'),raw=V.body(s),ticks=[];
 const cfg={goal:'floor',crossFloors:true},r=P.decide(s,cfg,n=>ticks.push(n));
 const all=[P.run(s,cfg).ranked[0],...P.extend(s,cfg).ranked];
 assert.equal(r.ranked.length,3);assert.equal(ticks.at(-1),r.checks);
 assert.ok(ticks.every((n,i)=>!i||n>=ticks[i-1]));
 assert.equal(r.ranked[0].route,'move');assert.match(I.advice(s,r),/移动/);
 for(const [i,v] of r.ranked.entries()){
  const z=all.find(q=>q.aps.length===v.aps.length&&q.aps.at(-1).type===v.aps.at(-1).type);
  assert.deepEqual(v.aps,z.aps);assert.deepEqual(v.stats,z.stats);
  const m=F.stats(s,F.setup(s),v.aps);d(m.coverage,v.stats.coverage);d(m.worstFloor,v.score[0]);
  const e=E.compare(s,r,i);d(e.rows[0].choice,v.score[0]);d(e.rows[0].base,r.base.score[0]);
  if(v.route==='move'){assert.equal(v.aps.length,s.aps.length);assert.deepEqual(v.indices,[0,1])}
  else{
   assert.equal(v.aps.length,s.aps.length+1);assert.deepEqual(v.indices,[2]);
   assert.deepEqual(v.aps.slice(0,-1),s.aps);assert.deepEqual(e.center.slice(0,-1),s.aps);
  }
  H.validate({...s,aps:v.aps});
 }
 assert.equal(V.body(s),raw);
});
test('插座不足时只隐藏不可行的分支，绝不悄悄放宽限制',()=>{
 const s=H.blank(10,8),f=s.floors[0];
 f.sockets=[{x:5,y:4}];
 const m=P.decide(s,{sockets:true});
 assert.deepEqual(m.ranked.map(q=>q.route),['move']);assert.match(m.unavailable[0],/增设/);
 s.aps.push(H.ap(f.id,8,6,'节点','mesh','node'));
 f.sockets=[{x:2,y:3}];
 const a=P.decide(s,{sockets:true});
 assert.equal(a.ranked.length,2);assert.match(a.unavailable[0],/移动/);
 for(const q of a.ranked){assert.deepEqual(q.aps.slice(0,-1),s.aps);d(q.aps.at(-1).x,2);d(q.aps.at(-1).y,3)}
 f.sockets=[{x:0,y:0}];assert.throws(()=>P.decide(s,{sockets:true}),/插座/);
 assert.throws(()=>P.decide(s,{goal:'point:45'}),/目标/);
});
test('同分优先不加设备，锁定、单点优先与不可跨层约束有效',()=>{
 const d=L.preset('dorm'),tie=P.decide(d,{goal:'area',placement:'signal'});
 assert.equal(tie.ranked[0].route,'move');assert.match(I.advice(d,tie),/保留原位/);
 const s=L.preset('duplex');s.aps[0].locked=true;
 const r=P.decide(s,{floor:s.floors[0].id,goal:'point:0',quick:true});
 for(const q of r.ranked){
  assert.deepEqual(q.aps[0],s.aps[0]);assert.equal(q.aps[1].floor,s.aps[1].floor);
  if(q.aps.length>2)assert.equal(q.aps[2].floor,s.floors[0].id);
  assert.equal(q.score[0],q.stats.targets[0]);
 }
 s.aps[1].locked=true;assert.throws(()=>P.decide(s),/锁定/);
});
test('9 套参考项目无意外摆放冲突。故意设置的跨墙、层间错位、重叠和失效插座会提示',()=>{
 for(const q of L.presets)assert.deepEqual(I.audit(L.preset(q.key)),[],q.key);
 const t=H.blank(10,8),f=t.floors[0],u=H.floor(10,8,'二层','up');
 t.floors.push(u);u.ox=50;u.items.push(C.make('stairs',2,2));
 f.walls.push(H.wall({x:3,y:0},{x:3,y:8}));f.items.push(C.make('fridge',2.65,3));
 t.targets.push(H.target(f.id,3,4,'读数'));f.sockets.push({x:3,y:4});
 f.rooms.push({x:1,y:1,w:2,h:2,name:'书房'},{x:1.5,y:1,w:2,h:2,name:'客厅'});
 const b=H.validate(t),raw=V.body(b),issues=I.audit(b),all=issues.map(q=>q.name).join(' ');
 for(const word of ['横跨内墙','位于墙内','无法选址','重叠','没有重叠','开口悬空'])assert.ok(all.includes(word),word);
 assert.ok(issues.every((q,i)=>!i||q.priority<=issues[i-1].priority));
 assert.equal(V.body(b),raw);
});
test('自定义设施与电梯井能保存、读回并独立改变阻挡与可放置性',()=>{
 const s=H.blank(8,8),a=s.aps[0],p={x:.6,y:4,floor:a.floor,z:1.1};
 const db=()=>F.power(F.setup(V.restore(V.body(s)).s),a,0,p);
 const q=C.make('custom',1.8,3.5,{name:'储物屏风',height:2}),before=db();s.floors[0].items.push(q);
 d(db(),before);assert.equal(P.allowed(s,{floor:a.floor,x:2,y:4}),false);
 q.loss=8;d(before-db(),8);q.block=false;d(before-db(),8);assert.ok(P.allowed(s,{floor:a.floor,x:2,y:4}));
 q.height=.4;d(db(),before);s.floors[0].items[0]=C.make('lift',1.6,3);d(before-db(),21);
});

test('25 cm 试移按所选目标独立重算，标记的设备与方向可复现较弱结果',()=>{
 for(const [key,goal] of [['mesh','area'],['duplex','floor'],['flat','point:0'],['flat','rooms']]){
  const s=L.preset(key),r=P.run(s,{goal,crossFloors:true}),ctx=F.setup(s);
  for(const q of r.ranked){
   const a=q.sensitivity;
   assert.equal(a.goal,goal);const values=[q.score[0]];let marked;
   for(const index of r.indices)for(let k=0;k<8;k++){
    const aps=H.clone(q.aps),p=aps[index];
    p.x+=.25*Math.cos(k*Math.PI/4);p.y+=.25*Math.sin(k*Math.PI/4);
    if(!P.allowed(s,p,aps,index))continue;
    const val=P.metric(F.stats(s,ctx,aps),goal)[0];
    if(index===a.weak?.index&&k===a.weak?.direction)marked=val;
    values.push(val);
   }
   assert.equal(values.length-1,a.count);d(a.low,Math.min(...values));d(a.high,Math.max(...values));
   if(a.weak)d(marked,a.low);
   assert.doesNotMatch(I.toleranceNote(q),/NaN|undefined/);
  }
  if(key==='mesh'){
   const best=I.toleranceBest(r);
   assert.equal(best,-1);assert.ok(r.ranked.every(q=>q.sensitivity.low>98));
   assert.match(I.toleranceNote(r.ranked[0]),/右下挪/);
   const reversed={...r,ranked:r.ranked.slice().reverse()};
   assert.ok(I.toleranceBest(reversed)>0);
  }
 }
});
