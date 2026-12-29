'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../src/geometry'),W=require('../src/weight');
// Small numerical cross-sections for threshold and coordinate tests only.
const plan={w:4,h:2},w=200,h=100,wall={a:G.pt(0,1),b:G.pt(4,1)};
function pixels(tone){
 const data=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=(y*w+x)*4,v=tone(x,y-50);
  data[p]=data[p+1]=data[p+2]=v??255;data[p+3]=255;
 }
 return data;
}
test('粗线提示仅覆盖持续的实心笔画，不改变墙体、开口或材料',()=>{
 const data=pixels((x,y)=>Math.abs(y)<(x<100?6:2)?25:255);
 const walls=[{...wall,mat:'brick',cm:10,gaps:[]}],copy=JSON.stringify(walls);
 const spans=W.segments(plan,walls,data,w,h);
 assert.equal(spans.length,1);assert.equal(spans[0].i,0);
 assert.ok(Math.abs(spans[0].b.x-2)<.04);assert.equal(spans[0].a.y,1);
 assert.deepEqual(W.find(plan,walls,data,w,h),[0]);
 assert.equal(JSON.stringify(walls),copy);
});
test('沿墙采样跳过窗、门、交叉口，反向边无开口列表也可处理',()=>{
 const data=pixels((x,y)=>Math.abs(y)<5?24:255);
 const crossing={a:G.pt(2,0),b:G.pt(2,2)};
 const gaps=[{t:.25,width:.6,kind:'window'},{t:.75,width:.6,kind:'door'}];
 const spans=W.segments(plan,[{...wall,gaps},crossing],data,w,h);
 assert.equal(spans.length,4);
 for(const s of spans){
  assert.equal(s.i,0);
  for(const [x,d] of [[1,.3],[2,.08],[3,.3]])assert.ok(s.b.x<=x-d||s.a.x>=x+d);
 }
 assert.deepEqual(W.find(plan,[{a:wall.b,b:wall.a},crossing],data,w,h),[0]);
});
test('细隔墙、双线、断续字迹、浅色和透明像素均不算粗实线',()=>{
 const cases=[
  (x,y)=>Math.abs(y)<2?0:255,
  (x,y)=>Math.abs(y)===5?0:255,
  (x,y)=>Math.abs(y)<6&&x%10<7?0:255,
  (x,y)=>Math.abs(y)<6?155:255,
  ()=>0
 ];
 for(const tone of cases)assert.deepEqual(W.find(plan,[wall],pixels(tone),w,h),[]);
 assert.deepEqual(W.find(plan,[wall],new Uint8Array(w*h*4),w,h),[]);
 assert.deepEqual(W.find(plan,[wall],new Uint8Array(10),w,h),[]);
});
test('纵向墙以实际横向定标计算线宽，过低分辨率不猜测',()=>{
 const data=pixels(x=>Math.abs(x-100)<5?20:255);
 const walls=[{a:G.pt(2,0),b:G.pt(2,2)}];
 assert.deepEqual(W.find(plan,walls,data,w,h),[0]);
 assert.deepEqual(W.find({w:12,h:2},walls,data,w,h),[]);
});
