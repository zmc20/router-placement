'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../src/geometry'),S=require('../src/search'),E=require('../src/engine');
const Store=require('../src/storage'),Placement=require('../src/placement');
// Tiny unit geometry, independent of the furnished floor plans used for QA.
const F=require('../src/furniture'),H=require('../src/home'),C=require('../src/catalog');
function symbols(m=60,consoleWidth=null){
 const f=H.floor(8,6),w=8*m,h=6*m,data=new Uint8ClampedArray(4*w*h).fill(255);
 function rect(x,y,a,b){
  const X=Math.round(x*m),Y=Math.round(y*m),U=Math.round((x+a)*m),V=Math.round((y+b)*m);
  for(let j=Y;j<=V;j++)for(let i=X;i<=U;i++)if(i===X||i===U||j===Y||j===V){
   const k=4*(j*w+i);data[k]=data[k+1]=data[k+2]=100;
  }
 }
 rect(1,1,1.5,2);
 rect(1.10,1.05,.59,.31);rect(1.81,1.05,.59,.31);
 rect(1,1.46,1.5,.13);
 rect(.6,1,.4,.39);rect(2.5,1,.4,.39);
 rect(4,1,2.4,.84);
 rect(4,1,2.4,.15);
 for(let i=0;i<3;i++)rect(4.12+i*.72,1.15,.72,.69);
 rect(1,4,1.8,.59);rect(1,4.29,1.8,0);
 for(let i=0;i<11;i++)rect(1.1+i*.16,4.05,0,.48);
 if(consoleWidth!==null){
  rect(4.2,4,2,.4);
  if(consoleWidth>0)rect(5.2-consoleWidth/2,4.15,consoleWidth,.1);
 }
 return {f,data,w,h};
}

test('按尺度读出三类家具，方向及占地使用楼层坐标，输入不变',()=>{
 for(const ppm of [32,60,90]){
  const {f,data,w,h}=symbols(ppm),before=data.slice();
  const rows=F.detect(f,data,w,h);
  assert.deepEqual(rows.map(r=>r.item.kind).sort(),['bed','closet','sofa']);
  for(const {item,likely,score} of rows){
   assert.ok(item.block&&likely&&score>0&&score<=1);
   const p={bed:[1.7,2],closet:[2,4.3],sofa:[5,1.5]}[item.kind];
   assert.ok(G.inRect(G.pt(...p),item));
   if(item.kind==='bed')assert.ok(item.h>item.w);
   else assert.ok(item.w>item.h);
  }
  assert.deepEqual(f.items,[]);assert.deepEqual(data,before);
 }
});
test('已识别或用户画过的占地、墙线与外轮廓冲突不会再加入',()=>{
 const {f,data,w,h}=symbols();
 const scan=()=>F.detect(f,data,w,h).map(o=>o.item);
 const items=scan();f.items=items;
 assert.deepEqual(scan(),[]);
 f.items=[C.make('custom',1,1,{w:1.4,h:2})];
 assert.ok(!scan().some(t=>t.kind==='bed'));
 f.items=[];
 f.walls=[H.wall(G.pt(0,2),G.pt(8,2))];
 assert.deepEqual(scan().map(t=>t.kind).sort(),['closet','sofa']);
 f.walls=[];f.outline=G.rectPoly({x:0,y:0,w:3,h:6});
 assert.deepEqual(scan().map(t=>t.kind).sort(),['bed','closet']);
 f.items=Array(H.limits.items).fill(C.make('custom',0,0));
 assert.deepEqual(scan(),[]);
});
test('空白、透明图、尺寸异常及分辨率过低时不猜家具',()=>{
 const {f,data,w,h}=symbols();
 for(let i=3;i<data.length;i+=4)data[i]=0;
 for(const v of [data,null,new Uint8Array(1),data.slice().fill(255)])assert.deepEqual(F.detect(f,v,w,h),[]);
 assert.deepEqual(F.detect(H.floor(40,30),data,w,h),[]);
 assert.deepEqual(F.detect(f,data,0,h),[]);
});
test('确认后保存重开，单机和增设都避开三类占地，高柜参与信号损耗',()=>{
 const {data,w,h}=symbols(),s=H.blank(8,6),f=s.floors[0];
 f.items=F.detect(f,data,w,h).map(t=>t.item);
 const saved=Store.restore(Store.body(s)).s;
 assert.deepEqual(saved.floors[0].items,f.items);
 for(const item of f.items){
  const p={...s.aps[0],x:item.x+item.w/2,y:item.y+item.h/2};
  assert.ok(S.review(saved,p).blocked);
  f.sockets.push(G.pt(p.x,p.y));
 }
 f.sockets.push(G.pt(6,4));
 for(const r of [S.run(s,{sockets:true}),S.extend(s,{sockets:true})]){
  assert.ok(r.ranked.length);
  for(const t of r.ranked)assert.equal(t.aps.at(-1).x,6);
 }
 const loss=y=>E.power(E.setup(saved),H.ap(f.id,.5,y),0,{floor:f.id,x:7,y,z:1.1},true).items;
 assert.equal(loss(4.3),3);
 assert.equal(loss(2),0);
});
test('有底图的长窄夹道给出提醒，墙另一侧、普通空地不误判，线程复核一致',()=>{
 const f=H.floor(9,7);
 f.bg={};f.items.push(C.make('closet',2,2,{w:.6,h:2.4}));
 f.walls=[H.wall(G.pt(4,1),G.pt(4,6))];
 const check=Placement.prepare(f),worker=Placement.prepare({...f,bg:null,hasImage:true});
 const p=G.pt(3.3,3);
 assert.match(check(p).warnings.join(''),/狭窄过道/);
 assert.deepEqual(worker(p),check(p));assert.equal(check(p).blocked,'');
 assert.doesNotMatch(check(G.pt(4.4,3)).warnings.join(''),/狭窄过道/);
 assert.doesNotMatch(check(G.pt(3.3,5.8)).warnings.join(''),/狭窄过道/);
});
test('带底图的垂直墙端留有门宽缺口时，自动搜索让出通道，指定插座仍保留',()=>{
 const s=H.blank(8,6),f=s.floors[0];
 f.walls=[H.wall(G.pt(0,3),G.pt(3.5,3)),H.wall(G.pt(4.5,0),G.pt(4.5,6))];
 Object.assign(s.aps[0],{x:1,y:1});f.hasImage=true;
 const door=G.pt(4,3);
 const result=S.run(s,{quick:true,placement:'signal'});
 for(const r of result.ranked)assert.ok(G.dist(r.aps[0],door)>.65);
 f.sockets.push(door);
 assert.equal(S.run(s,{sockets:true}).ranked[0].aps[0].x,4);
});

test('沙发对面的电视柜需要屏幕笔画，保存重开保留估计占宽',()=>{
 const detect=n=>{const {f,data,w,h}=symbols(60,n);return F.detect(f,data,w,h).find(r=>r.item.kind==='tv'&&r.likely)?.item};
 assert.equal(detect(0),undefined);
 const tv=detect(1.3),s=H.blank(8,6);
 assert.ok(tv&&Math.abs(tv.screenRatio-.65)<.05);
 s.floors[0].items=[tv];
 assert.deepEqual(Store.restore(Store.body(s)).s.floors[0].items[0],tv);
 tv.screenRatio=1.5;
 assert.throws(()=>H.validate(s),/电视占用比例/);
});
test('横竖电视柜均须留出机身宽度和深度，柜边、电视底座和窄柜均不算可用台面',()=>{
 for(const vertical of [true,false]){
  const f=H.floor(),tv=C.make('tv',2,2,vertical?{w:.4,h:2}:{w:2,h:.4});
  tv.screenRatio=.7;f.items=[tv];
  const point=(x,y)=>vertical?G.pt(2+y,2+x):G.pt(2+x,2+y);
  const check=Placement.prepare(f);
  for(const end of [.15,1.85])assert.ok(check(point(end,.2)).support);
  for(const [x,y] of [[.04,.2],[.15,.03],[.21,.2],[1,.2]])assert.ok(!check(point(x,y)).support);
  tv.screenRatio=.85;
  assert.ok(!check(point(.15,.2)).support);
  assert.match(check(point(.15,.2)).warnings.join(''),/空间不足/);
 }
});
test('带底图的默认选址优先给出能试放的柜面，仍可比较信号取向的空地',()=>{
 const s=H.blank(12,8),f=s.floors[0];
 f.hasImage=true;f.items=[C.make('tv',.5,.5,{w:2,h:.42})];s.threshold=-49;
 const r=S.run(s,{quick:true}),best=r.ranked[0];
 assert.ok(r.preferSurface&&best.supported===1);
 assert.ok(Placement.cabinetEnd(f.items[0],best.aps[0],true));
 assert.ok(r.ranked.some(q=>!q.supported&&q.stats.coverage>best.stats.coverage));
 const signal=S.run(s,{quick:true,placement:'signal'});
 assert.ok(!signal.preferSurface&&signal.ranked[0].stats.coverage>best.stats.coverage);
 f.items[0].screenRatio=.9;
 const small=S.run(s,{quick:true});
 assert.ok(small.ranked.every(q=>!q.supported&&!G.inRect(q.aps[0],f.items[0])));
});
test('指定点只用于本轮比较，排除床、禁放区、重复点，保留原有插座和设备',()=>{
 const s=H.blank(9,7),f=s.floors[0],spot=(x,y)=>({x,y,floor:f.id});
 f.items=[C.make('bed',1,1)];f.zones=[{x:5,y:1,w:1,h:2}];f.sockets=[G.pt(4,4)];
 const sites=[spot(1.4,1.6),spot(5.3,1.4),spot(7,2),spot(7,2),spot(7,5)];
 const before=JSON.stringify(s),r=S.run(s,{sites,quick:true});
 assert.ok(r.only&&r.exhaustive&&!r.validCurrent);
 assert.deepEqual(r.ranked.map(q=>q.aps[0].y).sort(),[2,5]);
 assert.ok(r.ranked.every(q=>q.aps[0].x===7));
 for(const bad of [[],[spot(NaN,3)],[{x:2,y:3,floor:'missing'}],sites.slice(0,2)])assert.throws(()=>S.run(s,{sites:bad}),/位置/);
 assert.equal(JSON.stringify(s),before);
});
test('指定点比较尊重跨层设置、设备锁定和设备间距',()=>{
 const s=H.blank(8,6),f=s.floors[0],top=H.floor(7,6,'二层');
 s.floors.push(top);s.aps[0].locked=true;
 s.aps.push(H.ap(f.id,2,2,'节点'));
 const sites=[{x:4.4,y:3,floor:f.id},{x:4,y:3,floor:top.id}];
 assert.throws(()=>S.run(s,{sites}),/所选位置/);
 const q=S.run(s,{sites,crossFloors:true}).ranked[0];
 assert.deepEqual(q.aps[0],s.aps[0]);assert.equal(q.aps[1].floor,top.id);
});
