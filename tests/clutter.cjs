'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../src/home'),D=require('../src/editor'),Storage=require('../src/storage');
const C=require('../src/catalog'),E=require('../src/engine'),G=require('../src/geometry');

test('杂物堆可点图标记、旋转、调整尺寸和高度，保存后保留遮挡与禁放设置',()=>{
 const s=H.blank(),floor=s.floors[0].id;
 const {t,sel}=D.place(s,{floor,tool:'items',item:'clutter',angle:90},G.pt(3,3));
 const q=t.floors[0].items[0],v={floor,sel};
 assert.equal(q.name,'杂物堆');assert.equal(q.block,true);
 assert.equal(q.w,C.items.clutter.h);assert.equal(q.h,C.items.clutter.w);
 let u=D.relocate(t,floor,sel,.35,.6,{size:true});
 for(const [key,value] of [['height',.6],['loss',0],['name','纸箱'],['block',false]])
  u=D.field(u,v,'obj.'+key,value);
 const r=Storage.restore(Storage.body(u)).s.floors[0].items[0];
 assert.deepEqual(r,{...q,w:1,h:1.5,height:.6,loss:0,name:'纸箱',block:false});
 assert.deepEqual(s.floors[0].items,[]);
});

test('杂物堆只衰减穿过其实际高度和范围的路径，可独立覆盖估算损耗',()=>{
 const s=H.blank(),f=s.floors[0],pile=C.make('clutter',3,3);
 f.items.push(pile);
 const loss=(y=3.3)=>E.power(E.setup(s),H.ap(f.id,1,y),0,{floor:f.id,x:8,y,z:1.1},true).items;
 for(const [i,band] of G.bands.entries()){
  s.band=band;assert.equal(loss(),[1,2,3][i]);assert.equal(loss(4),0);
 }
 pile.block=false;assert.equal(loss(),3);
 pile.loss=4.5;assert.equal(loss(),4.5);
 pile.height=.45;assert.equal(loss(),0);
});
