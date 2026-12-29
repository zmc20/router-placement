'use strict';
// Adjustable illustrative priors. Physical dimensions in m, loss in dB per crossing.
// block only controls auto placement. A low object can block placement without
// touching the radio path. Stairs describe a slab opening, not a source of gain.
const Catalog=(()=>{
 const items=Object.create(null),groups=[];
 function group(name,rows){
  groups.push(name);
  for(const [kind,label,w,h,height,block,loss] of rows){
   items[kind]=Object.freeze({name:label,w,h,height,block:!!block,loss:Object.freeze(loss||[0,0,0]),group:name,icon:kind});
  }
 }
 group('卧室书房',[
  ['bed','双人床',1.8,2.1,.68,1],
  ['single','单人床',1.1,2,.63,1],
  ['bunk','上下铺',1.05,2,1.85,1,[2,3,4]],
  ['closet','衣柜',1.8,.62,2.25,1,[2,3,4]],
  ['desk','书桌',1.4,.85,.78,0],
  ['bookshelf','书架',1.35,.38,2,1,[3,5,6]],
  ['mirror','落地镜',1,.12,1.85,1,[4,7,9]]
 ]);
 group('客厅餐厅',[
  ['sofa','沙发',2.5,.92,.88,1,[.5,1,1]],
  ['chair','单人椅',.74,.76,.84,1],
  ['table','茶几',1.16,.62,.47,0],
  ['tv','电视柜与电视',1.7,.42,1.38,0,[1,2,3]],
  ['dining','餐桌椅',1.88,1.55,.85,0],
  ['piano','钢琴',1.54,.65,1.35,1,[3,5,6]],
  ['plant','绿植',.58,.58,1.2,1,[.5,1,1.5]],
  ['aquarium','鱼缸',1.15,.45,1.48,1,[6,10,12]],
  // Mixed storage varies widely. These losses are editable estimates per pile.
  ['clutter','杂物堆',.9,.65,1.4,1,[1,2,3]]
 ]);
 group('厨房家电',[
  ['counter','操作台',1.8,.65,.86,1,[1,2,2]],
  ['fridge','冰箱',.82,.76,1.9,1,[7,11,13]],
  ['washer','洗衣机',.64,.64,.9,1,[4,7,8]],
  ['microwave','微波炉与机架',.6,.49,1.35,1,[3,5,6]],
  ['oven','烤箱高柜',.64,.66,1.85,1,[5,8,10]],
  ['ac','柜式空调',.51,.42,1.8,1,[3,5,6]],
  ['appliance','大型电器',1,.8,1.75,1,[5,8,10]]
 ]);
 group('卫浴用水',[
  ['bath','浴缸',.79,1.58,.57,1,[1,2,2]],
  ['shower','淋浴房',.96,1.05,2,1,[2,3,4]],
  ['sink','洗手台',.8,.54,.86,1],
  ['toilet','坐便器',.49,.74,.78,1],
  ['tank','储水箱',1.25,1,1.6,1,[8,14,17]]
 ]);
 group('结构与隔断',[
  ['stairs','楼梯开口',1.15,2.65,.1,1],
  ['pillar','混凝土柱',.48,.48,3,1,[12,17,20]],
  ['shaft','设备井',1.18,1.2,3,1,[11,16,19]],
  ['lift','电梯井',1.9,2.1,3,1,[16,21,24]],
  ['screen','木屏风',1.6,.15,1.8,1,[1,2,3]],
  ['glass','玻璃隔断',1.7,.09,2.3,1,[2,3,4]],
  ['metal','金属柜',1.28,.57,2.05,1,[9,14,16]],
  ['custom','自定义设施',1,1,1.5,1]
 ]);
 group('车库设备',[
  ['rack','网络机柜',.64,.88,1.98,1,[8,12,14]],
  ['box','弱电箱',.57,.2,1.3,1,[3,5,6]],
  ['shelf','金属货架',1.8,.65,1.85,1,[4,7,8]],
  ['workbench','工作台',1.75,.75,.87,0,[1,2,2]],
  ['car','汽车',1.9,4.5,1.52,1,[6,9,12]]
 ]);
 function make(kind,x,y,overrides={}){
  const d=items[kind];
  if(!d)throw Error('暂不支持这种设施。');
  const angle=overrides.angle??0,swap=angle%180===90;
  return {kind,x,y,w:overrides.w??(swap?d.h:d.w),h:overrides.h??(swap?d.w:d.h),
   name:overrides.name??d.name,angle,height:overrides.height??d.height,
   loss:overrides.loss??null,block:overrides.block??d.block};
 }
 function loss(item,band){
  if(item.kind==='stairs')return 0;
  if(item.loss!=null)return item.loss;
  const i=band===2.4?0:band===6?2:1;
  return items[item.kind]?.loss[i]??0;
 }
 return Object.freeze({items:Object.freeze(items),groups:Object.freeze(groups),make,loss});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Catalog;
