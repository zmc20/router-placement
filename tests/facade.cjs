'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../src/geometry'),H=require('../src/home'),F=require('../src/engine'),E=require('../src/editor');
const Vault=require('../src/storage'),Report=require('../src/report');
const p=G.pt,gap=(x,y,u,v,kind='window')=>({a:p(x,y),b:p(u,v),kind});
function example(){
 const s=H.blank(10,8);
 s.floors[0].exterior=[gap(4,0,2,0),gap(10,1,10,2,'door'),gap(6,8,8,8,'open')];
 return s;
}
test('外墙门窗按轮廓边排序，下载后重开保留端点，兼容无开口项目',()=>{
 const s=example(),f=s.floors[0],old=H.blank();
 assert.deepEqual(G.exteriorGaps(f),[[{t:.3,width:2,kind:'window'}],[{t:1.5/8,width:1,kind:'door'}],[{t:.3,width:2,kind:'open'}],[]]);
 assert.deepEqual(Vault.restore(Vault.body(s)).s,s);
 const world=F.compile(s);
 assert.equal(F.direct(world,s.aps[0],p(2,-2)).walls,3);
 assert.equal(F.direct(world,s.aps[0],p(6,-2)).walls,17);
 assert.equal(F.direct(world,s.aps[0],p(3,1)).walls,0);
 assert.deepEqual(H.validate(old),old);assert.deepEqual(G.exteriorGaps(old.floors[0]),[[],[],[],[]]);
 const resized=H.resize(s,f.id,20,4);
 assert.deepEqual(resized.floors[0].exterior,[gap(8,0,4,0),gap(20,.5,20,1,'door'),gap(12,4,16,4,'open')]);
 assert.deepEqual(s,example());
});
test('外墙开口不允许穿角、重复、离墙、过短、非法类型或无限坐标',()=>{
 const s=example(),f=s.floors[0];
 for(const input of [{},null,[null],[gap(1,0,0,1)],[gap(1,1,2,1)],[gap(2,0,2.2,0)],[gap(1,0,3,0,'constructor')],
  [gap(1,0,3,0),gap(4,0,2,0)],[gap(3,0,4,0),gap(4,0,3,0)],[gap(NaN,0,3,0)],[gap(1,0,Infinity,0)],new Array(181).fill({})]){
  f.exterior=input;assert.throws(()=>H.validate(s));assert.doesNotThrow(()=>G.exteriorGaps(f));
 }
 f.exterior=[gap(1,0,2,0),gap(2,0,3,0)];assert.doesNotThrow(()=>H.validate(s));
});
test('移动、删去和插入外框顶点时清理失配开口，保留未触及的边',()=>{
 const s=example(),f=s.floors[0],sel={kind:'vertices',i:0};
 s.aps[0].x=8;
 const moved=E.relocate(s,f.id,sel,1,1);
 const edited=E.field(s,{floor:f.id,sel},'obj.y',1);
 const erased=E.erase(s,f.id,sel);
 for(const t of [moved,edited,erased])assert.deepEqual(H.validate(t).floors[0].exterior,f.exterior.slice(1));
 f.outline.splice(1,0,p(3,0));assert.throws(()=>H.validate(s));assert.equal(E.pruneExterior(f),1);assert.equal(E.pruneExterior(f),0);
 assert.doesNotThrow(()=>H.validate(s));
});
test('凹形户型跨越外墙时，窗、门、敞口按高度和频段替代相应的外墙损耗',()=>{
 const s=H.blank(8,8),f=s.floors[0];
 f.outline=[p(0,0),p(8,0),p(8,8),p(5,8),p(5,3),p(3,3),p(3,8),p(0,8)];
 const tx=Object.assign(s.aps[0],{x:1,y:5,z:1.2}),rx={x:7,y:5,z:1.2};
 assert.equal(F.direct(F.compile(s),tx,rx).walls,34);
 f.exterior=[gap(3,4,3,6),gap(5,4,5,6,'door')];
 for(const [i,band] of G.bands.entries()){
  s.band=band;
  const world=F.compile(H.validate(s)),hits=[];
  assert.equal(F.direct(world,tx,rx,hits).walls,2*[2,3,4][i]);
  assert.deepEqual(hits.map(h=>h.kind),['window','door']);assert.ok(hits.every(h=>h.name.startsWith('外墙')));
  assert.equal(F.direct(world,{...tx,z:.4},{...rx,z:.4}).walls,G.materials.concrete.loss[i]+[2,3,4][i]);
  assert.equal(F.direct(world,{...tx,z:2.6},{...rx,z:2.6}).walls,2*G.materials.concrete.loss[i]);
 }
 f.exterior[0].kind=f.exterior[1].kind='open';
 assert.equal(F.direct(F.compile(s),tx,rx).walls,0);
});
test('外墙玻璃窗和门在正反轮廓均采用不同绘制符号',()=>{
 const s=example(),f=s.floors[0];
 for(let n=0;n<2;n++){
  const colors=new Set();
  const make=(width,height)=>{
   const c=new Proxy({measureText:t=>({width:t.length*10}),stroke(){colors.add(this.strokeStyle)}},
    {get:(o,k)=>o[k]??(()=>{})});
   return {width,height,getContext:()=>c};
  };
  Report.render(s,{layers:{heat:false},scale:1},make);
  assert.ok(colors.has('#39758c'));assert.ok(colors.has('#624b37'));
  f.outline.reverse();
 }
});

test('门窗工具靠近外框时投影到边上，原项目不变且不能重复或跨角',()=>{
 const s=H.blank(10,8),floor=s.floors[0].id;
 const v={floor,tool:'gaps',openKind:'window',openWidth:2};
 const {t,facade,sel}=E.place(s,v,p(.3,-.08));
 assert.equal(facade,0);assert.equal(sel,null);
 assert.equal(t.revision,s.revision+1);
 assert.deepEqual(H.validate(t).floors[0].exterior,[gap(0,0,2,0)]);
 assert.equal(s.floors[0].exterior?.length||0,0);
 assert.throws(()=>E.place(t,v,p(1,0)),/重叠/);
 assert.throws(()=>E.place(s,{...v,openWidth:12},p(2,0)),/减小/);
 assert.throws(()=>E.place(s,v,p(2,2)),/内墙或外墙/);
});
test('门窗工具仍可放在内墙，已有自绘内容不自动改外轮廓',()=>{
 const s=H.blank(10,8),f=s.floors[0],P=require('../src/plan');
 const v={floor:f.id,tool:'gaps',openKind:'door',openWidth:1};
 assert.equal(P.available(s,f),true);
 f.walls.push(H.wall(p(3,0),p(3,4)));
 assert.equal(P.available(s,f),false);
 const {t,sel}=E.place(s,v,p(3,2));
 assert.equal(sel.kind,'gaps');assert.equal(H.validate(t).floors[0].walls[0].gaps.length,1);
 const ext=example();assert.equal(P.available(ext,ext.floors[0]),false);
});
