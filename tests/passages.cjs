'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../src/home'),G=require('../src/geometry'),S=require('../src/search');
function house(width=.9,offset=0){
 const s=H.blank(8,6),f=s.floors[0];
 Object.assign(s.aps[0],{x:1,y:1});
 f.walls=[H.wall(G.pt(4,0),G.pt(4,3-width/2)),H.wall(G.pt(4+offset,6),G.pt(4+offset,3+width/2))];
 return s;
}
test('独立墙段间疑似门洞避让覆盖网格、细化和增设设备的中心起点',()=>{
 for(const s of [house(.65),house(.9,.04),house(1.25)]){
  const f=s.floors[0],original=H.clone(s);
  for(const result of [S.run(s),S.extend(s)])for(const q of result.ranked){
   assert.ok(G.project(q.aps.at(-1),f.walls[0].b,f.walls[1].b).d>.65);
  }
  assert.deepEqual(s,original);
 }
});
test('疑似通道不覆盖用户指定的插座、原位置或锁定设备',()=>{
 const s=house(),f=s.floors[0];
 f.sockets=[G.pt(4,3)];
 assert.equal(S.run(s,{sockets:true}).ranked[0].aps[0].x,4);
 assert.ok(S.extend(s,{sockets:true}).ranked.every(q=>q.aps.at(-1).y===3));
 f.sockets=[];Object.assign(s.aps[0],{x:4,y:3});
 const r=S.run(s,{placement:'signal'});
 assert.ok(r.validCurrent);
 assert.deepEqual(r.ranked[0].aps,s.aps);
 s.aps[0].locked=true;
 for(const q of S.extend(s).ranked)assert.deepEqual(q.aps[0],s.aps[0]);
});
test('宽开间、偏离同一直线和转角不按门洞排除',()=>{
 const corner=house();
 corner.floors[0].walls[1].a=G.pt(7,3.45);
 for(const s of [house(1.5),house(.9,.25),corner]){
  const f=s.floors[0];
  f.zones=[{x:0,y:0,w:3.95,h:6},{x:4.05,y:0,w:3.95,h:6},{x:0,y:0,w:8,h:2.95},{x:0,y:3.05,w:8,h:2.95}];
  const result=S.run(s);
  assert.ok(G.dist(result.ranked[0].aps[0],G.pt(4,3))<.08);
 }
});
