'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const P=require('../src/placement'),H=require('../src/home'),C=require('../src/catalog'),G=require('../src/geometry');
const at=(x,y,z=1.3)=>({x,y,z});
const door=(x,kind='door')=>H.wall(G.pt(x,0),G.pt(x,8),'brick',[{kind,t:.5,width:1}]);
const warnings=v=>v.warnings.join(' ');

test('内门、敞开门洞双侧留空，窗户不当作门，旋转门洞可绘制',()=>{
 const f=H.floor();
 f.walls=[door(2),door(5,'open'),door(8,'window')];
 f.walls.push(H.wall(G.pt(9,2),G.pt(11,4),'brick',[{kind:'door',t:.5,width:1}]));
 const original=H.clone(f),site=P.prepare(f);
 assert.equal(site.doors.length,3);
 for(const {a,b,polygon} of site.doors){
  assert.equal(polygon.length,4);
  assert.ok(Math.abs(G.area(polygon)-1.5)<1e-7);
  for(const side of [-1,1]){
   const p=G.mix(a,b,.5);
   const move=d=>at(p.x+side*d*(b.y-a.y),p.y-side*d*(b.x-a.x),2.4);
   assert.match(site(move(.74)).blocked,/门口/);
   assert.equal(site(move(.8)).blocked,'');
   assert.match(warnings(site(move(.8))),/门口/);
  }
 }
 assert.equal(site(at(2.3,4.6)).blocked,'');
 assert.doesNotMatch(warnings(site(at(8.3,4))),/门口/);
 assert.deepEqual(f,original);
});
test('入户门端点顺序不影响避让，隔墙不会把门前区域延伸到另一间屋',()=>{
 const f=H.floor();
 const opening={a:G.pt(3.5,0),b:G.pt(2.5,0),kind:'door'};
 f.exterior=[opening,{a:G.pt(7,0),b:G.pt(8,0),kind:'window'}];
 assert.match(P.prepare(f)(at(3,.7)).blocked,/门口/);
 f.walls=[H.wall(G.pt(1,.35),G.pt(5,.35))];
 const site=P.prepare(f);
 assert.equal(site.doors.length,1);
 assert.match(site(at(3,.25)).blocked,/门口/);
 assert.equal(site(at(3,.7)).blocked,'');
 assert.doesNotMatch(warnings(site(at(3,.7))),/门口/);
 assert.equal(site(at(7.5,.5)).blocked,'');
 assert.doesNotMatch(site(at(7.5,.5)).positives.join(''),/靠近墙边/);
});
test('两门之间只软提示直线路径，有墙、家具、距离过远或方向不符时不连接',()=>{
 const f=H.floor();
 f.walls=[door(2),door(7)];
 const site=P.prepare(f),p=at(5,4),advice=site(p);
 assert.equal(site.routes.length,1);
 assert.equal(advice.blocked,'');
 assert.match(warnings(advice),/过道/);
 assert.ok(advice.penalty>site(at(5,4.5)).penalty);
 f.items=[C.make('desk',3.2,4.35)];
 assert.equal(P.prepare(f).routes.length,0);
 f.items=[];f.walls.push(H.wall(G.pt(4,0),G.pt(4,8)));
 assert.equal(P.prepare(f).routes.length,0);
 f.walls=[door(1),door(9)];
 assert.equal(P.prepare(f).routes.length,0);
 f.walls=[door(2),H.wall(G.pt(3,6),G.pt(9,6),'brick',[{kind:'open',t:.5,width:1}])];
 assert.equal(P.prepare(f).routes.length,0);
});
test('高柜、杂物和插座只算同侧相邻物，设备高于遮挡物后不提示遮挡',()=>{
 const f=H.floor();
 f.items=[C.make('closet',3.15,3.75),C.make('clutter',7,4,{height:1.5})];
 f.sockets=[G.pt(3.2,4)];
 const p=at(2.8,4),open=P.prepare(f);
 assert.match(warnings(open(p)),/衣柜/);assert.match(open(p).positives.join(''),/插座/);
 assert.match(warnings(open(at(6.88,4.2))),/杂物堆/);
 assert.ok(open(at(6.88,4.2)).penalty>open(at(6.88,4.2,1.8)).penalty);
 assert.doesNotMatch(warnings(open(at(6.88,4.2,1.8))),/杂物堆/);
 f.walls=[H.wall(G.pt(3,0),G.pt(3,8))];
 const shielded=P.prepare(f)(p);
 assert.doesNotMatch(warnings(shielded),/衣柜/);
 assert.doesNotMatch(shielded.positives.join(''),/插座/);
 f.items[0].x=3;
 assert.doesNotMatch(warnings(P.prepare(f)(p)),/衣柜/);
 f.walls=[door(3,'window')];
 assert.doesNotMatch(warnings(P.prepare(f)(p)),/衣柜/);
});
test('避开楼梯、明确标出的走廊及过道中心，宽过道边缘仍可核对使用',()=>{
 const f=H.floor();
 f.rooms=[{name:'入户过道',x:0,y:0,w:1.4,h:4},{name:'走廊 2',x:0,y:5,w:8,h:2.8}];
 f.items=[C.make('stairs',5,1)];
 const site=P.prepare(f);
 assert.match(site(at(.3,2)).blocked,/过道/);
 assert.match(site(at(3,6.4)).blocked,/走廊/);
 assert.equal(site(at(3,5.3)).blocked,'');
 assert.match(warnings(site(at(3,5.3))),/走廊/);
 assert.match(site(at(5.6,2)).blocked,/楼梯/);
 assert.match(warnings(site(at(5.6,3.85))),/楼梯/);
});
test('同等信号时台面、标好插座和靠边位置优先，桌沿和过低安装会提醒',()=>{
 const f=H.floor();
 f.items=[C.make('desk',2,2),C.make('tv',5,2)];
 f.sockets=[G.pt(8,3)];
 const site=P.prepare(f),desk=site(at(2.7,2.4)),blank=site(at(9,6)),edge=site(at(10,.35));
 assert.match(desk.positives.join(''),/书桌/);
 assert.match(warnings(site(at(2.7,2.4,.5))),/高度/);
 assert.match(warnings(site(at(2.01,2.4))),/边缘/);
 assert.match(warnings(site(at(5.8,2.2))),/屏幕后方/);
 assert.match(warnings(blank),/支撑/);
 assert.ok(desk.penalty<edge.penalty&&edge.penalty<blank.penalty);
 assert.ok(site(at(8,3)).penalty<blank.penalty);
});
