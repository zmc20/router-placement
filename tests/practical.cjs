'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../src/home'),C=require('../src/catalog'),G=require('../src/geometry'),S=require('../src/search');
const E=require('../src/engine'),L=require('../src/layout'),X=require('../src/experiment');
function plan(){
 const s=H.blank(10,8),f=s.floors[0];
 f.walls.push(H.wall(G.pt(4.5,0),G.pt(4.5,8),'brick',[{kind:'door',width:1,t:.5}]));
 f.exterior=[{a:G.pt(1,0),b:G.pt(2,0),kind:'open'}];
 f.zones=[{x:7,y:1,w:1.5,h:6}];
 f.items=[C.make('clutter',2,4)];
 f.sockets=[[5,4],[1.5,.5],[7.2,3],[2.4,4.4],[3,1],[9,6]].map(([x,y])=>G.pt(x,y));
 return H.validate(s);
}
test('门口与通道限制覆盖原位复核、插座穷举、自由搜索、微调和中心对照',()=>{
 for(const placement of ['balanced','signal'])for(const sockets of [false,true]){
  const s=plan(),r=S.run(s,{placement,sockets,quick:true});
  assert.equal(r.validCurrent,false);
  if(sockets)assert.equal(r.precise,2);
  for(const [i,c] of r.ranked.entries()){
   assert.equal(S.review(s,c.aps[0]).blocked,'');
   assert.deepEqual(c.stats,E.stats(s,E.setup(s),c.aps));
   assert.deepEqual(c.score,S.metric(c.stats));
   const center=X.compare(s,r,i).center;
   assert.equal(S.review(s,center[0]).blocked,'');
   let count=0;
   for(let k=0;k<8;k++){
    const a=c.aps[0],p={...a,x:a.x+.25*Math.cos(k*Math.PI/4),y:a.y+.25*Math.sin(k*Math.PI/4)};
    if(!S.review(s,p).blocked)count++;
   }
   assert.equal(c.sensitivity.count,count);
  }
 }
});
test('禁止在入户门、门口、杂物和禁放区上增设，锁定原位不擅自移动',()=>{
 const s=plan();s.aps[0].locked=true;
 const before=H.clone(s);
 const r=S.extend(s,{placement:'balanced',sockets:true});
 for(const c of r.ranked){
  assert.deepEqual(c.aps[0],before.aps[0]);
  assert.match(S.review(s,c.aps[0]).blocked,/门口/);
  assert.equal(S.review(s,c.aps[1],c.aps,1).blocked,'');
 }
 assert.deepEqual(before,s);
 s.floors[0].sockets.length=4;
 assert.throws(()=>S.extend(s,{placement:'balanced',sockets:true}),/门口/);
});
test('信号相同时宁选台面而非空地，不改写信号统计，排序偏好可关',()=>{
 const s=H.blank(8,6),f=s.floors[0];s.threshold=-90;
 f.items=[C.make('desk',1,1)];f.sockets=[G.pt(1.7,1.4)];
 const q=S.run(s,{placement:'balanced'}).ranked[0];
 assert.equal(q.stats.coverage,100);assert.equal(q.penalty,0);
 assert.ok(G.inRect(q.aps[0],f.items[0]));
 const pure=S.run(s,{placement:'signal'}).ranked[0];
 assert.equal(pure.preference,pure.stats.coverage);
 assert.ok(!G.inRect(pure.aps[0],f.items[0]));
});
test('仅限插座时避开贴着高杂物的位置，降低堆放高度后不再提示遮挡',()=>{
 const s=H.blank(10,8),f=s.floors[0];s.threshold=-90;
 f.sockets=[G.pt(5,4),G.pt(2,4)];
 f.items=[C.make('clutter',5.15,3.75,{height:1.7})];
 const opt={placement:'balanced',sockets:true};
 assert.match(S.review(s,s.aps[0]).warnings.join(''),/杂物/);
 const result=S.run(s,opt);
 assert.equal(result.ranked[0].aps[0].x,2);
 f.items[0].height=.5;
 assert.doesNotMatch(S.review(s,s.aps[0]).warnings.join(''),/杂物/);
 assert.equal(S.run(s,opt).ranked[0].aps[0].x,5);
});
test('比较挪动和增设时，推荐结果按独立摆放偏好排序，保留信号数值',()=>{
 const s=L.preset('flat'),r=S.decide(s,{placement:'balanced',quick:true});
 assert.equal(r.ranked.length,3);
 for(const [n,c] of r.ranked.entries()){
  if(n)assert.ok(c.preference<=r.ranked[n-1].preference+1e-8);
  assert.equal(c.score[0],c.stats.coverage);
  assert.ok(c.preference<=c.score[0]&&c.preference>=c.score[0]-3);
  for(const i of c.indices)assert.equal(S.review(s,c.aps[i],c.aps,i).blocked,'');
 }
});
