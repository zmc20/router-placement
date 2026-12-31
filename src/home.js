'use strict';
// Private, versioned data model. All import and edit paths converge at validate().
// Schema version is independent of application version.
const Home=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry.js'):G, K=node?require('./catalog.js'):Catalog;
 const {clamp,pt,dist}=R;
 const limits={floors:6,aps:8,targets:80,samples:500,walls:180,exterior:R.maxExterior,items:200,rooms:60,zones:80,sockets:120,labels:100,bg:6200000,images:20000000};
 let serial=0;
 const uid=()=>Date.now().toString(36)+'-'+(++serial).toString(36)+'-'+Math.random().toString(36).slice(2,8);
 function clone(source){
  if(!source||typeof source!=='object')return source;
  if(Array.isArray(source))return source.map(clone);
  const copy={};
  for(const key of Object.keys(source))if(!['__proto__','constructor','prototype'].includes(key))copy[key]=clone(source[key]);
  return copy;
 }
 function rectangle(w,h){return [pt(0,0),pt(w,0),pt(w,h),pt(0,h)]}
 function routerName(aps){
  let n=2;
  while(aps.some(a=>a.name==='路由器 '+n))n++;
  return '路由器 '+n;
 }
 function ap(floor,x,y,name='主路由',type='wired',id=uid()){
  return {id,name,floor,x,y,z:1.3,type,power:18,angle:0,beam:360,locked:false};
 }
 function target(floor,x,y,name='常用点',weight=1,z=1.1){return {name,floor,x,y,z,weight}}
 function wall(a,b,mat='brick',gaps=[],cm=R.materials[mat].cm){return {a:pt(a.x,a.y),b:pt(b.x,b.y),mat,gaps,cm,loss:null}}
 function floor(w=12,h=8,name='一层',id=uid()){
  return {id,name,w,h,ox:0,oy:0,rise:3,slab:'concrete',slabLoss:null,outer:'concrete',outline:rectangle(w,h),walls:[],zones:[],sockets:[],rooms:[],items:[],labels:[],bg:null};
 }
 function blank(w=12,h=8,name='我的家'){
  const f=floor(w,h,'一层','floor-1');
  return {version:2,name,band:5,threshold:-67,exponent:2.3,learn:true,rx:1.1,revision:1,floors:[f],aps:[ap(f.id,w/2,h/2,'主路由','wired','main')],targets:[],samples:[]};
 }
 function reading(s,index,p,value,extra={}){
  const a=s.aps[index];
  if(!a)throw Error('未找到测量设备。');
  const {x,y,z,floor,power,angle,beam}=a;
  return {x:p.x,y:p.y,z:p.z??s.rx,floor:p.floor??floor,ap:a.id,band:s.band,value,tx:{x,y,z,floor,power,angle,beam},demo:false,batch:'第一批',site:'',holdout:false,revision:s.revision,...extra};
 }
 const fail=t=>{throw Error(t)};
 const typeOf=(v,n)=>v&&typeof v==='object'&&!Array.isArray(v)?v:fail('请检查'+n+'的格式。');
 const num=(v,min,max,n,slack=1e-7)=>Number.isFinite(v)&&v>=min-slack&&v<=max+slack?clamp(v,min,max):fail(n+'需要在 '+(+min.toFixed(3))+'～'+(+max.toFixed(3))+' 之间。');
 const integer=(v,min,max,n)=>Number.isInteger(v)?num(v,min,max,n):fail(n+'需要是整数。');
 const safe=(v,n,max=24,empty=false)=>typeof v==='string'&&(empty||v.trim())&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():fail(n+'需要填写'+(empty?'':'非空')+'文字，最多 '+max+' 个字符。');
 const id=(v,n='编号')=>safe(v,n,60);
 const pick=(v,list,n)=>list.includes(v)?v:fail('无法识别'+n+'。');
 const list=(v,n,what)=>Array.isArray(v)&&v.length<=n?v:fail(what+'格式有误，最多支持 '+n+' 项。');
 const flag=(v,fallback=false)=>v==null?fallback:typeof v==='boolean'?v:fail('开关字段需要为布尔值。');
 const rev=v=>integer(v,0,Number.MAX_SAFE_INTEGER,'户型修订号');
 const category=(v,n='墙体材料')=>pick(v,Object.keys(R.materials),n);
 const optionalLoss=(v,n)=>v==null?null:num(v,0,60,n);
 const bgCache=new Set();
 function cleanImage(b){
  if(!b)return null;
  typeOf(b,'底图');
  const d=b.data;
  if(typeof d!=='string'||d.length>limits.bg||d.length<30)fail('单张底图过大或损坏，请先缩小分辨率。');
  if(!bgCache.has(d)){
   if(!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(d))fail('底图只接受有效的 PNG、JPEG 或 WebP 数据。');
   if(bgCache.size>7)bgCache.clear();bgCache.add(d);
  }
  return {data:d,opacity:num(b.opacity??.72,0,1,'底图透明度')};
 }
 function cleanFloor(obj){
  typeOf(obj,'楼层');
  const f=floor(num(obj.w,2,100,'户型宽度'),num(obj.h,2,100,'户型进深'),safe(obj.name,'楼层名'),id(obj.id,'楼层编号'));
  f.ox=num(obj.ox??0,-150,150,'楼层水平偏移');f.oy=num(obj.oy??0,-150,150,'楼层纵向偏移');f.rise=num(obj.rise??3,2,8,'层高');
  f.slab=pick(obj.slab??'concrete',['light','concrete','heavy'],'楼板材料');
  f.slabLoss=optionalLoss(obj.slabLoss,'楼板损耗');f.outer=category(obj.outer??'concrete');
  const xy=q=>{typeOf(q,'坐标');return pt(num(q.x,0,f.w,'横坐标'),num(q.y,0,f.h,'纵坐标'))};
  const point=q=>{const p=xy(q);if(!R.inside(f.outline,p,true))fail('标记或端点超出外轮廓。');return p};
  const rect=(q,what)=>{const a=xy(q);return {...a,w:num(q.w,.01,f.w-a.x,what+'宽度'),h:num(q.h,.01,f.h-a.y,what+'深度')}};
  f.outline=list(obj.outline,80,'轮廓拐点').map(xy);
  if(!R.polygonOK(f.outline))fail('外轮廓必须闭合、无自交且至少 1 m²。');
  if(obj.exterior!==undefined){
   f.exterior=list(obj.exterior,limits.exterior,'外墙门窗').map(o=>{
    typeOf(o,'外墙开口');
    return {a:xy(o.a),b:xy(o.b),kind:pick(o.kind,Object.keys(R.openings),'外墙开口种类')};
   });
   R.exteriorGaps(f,true);
  }
  for(const o of list(obj.walls,limits.walls,'内墙')){
   typeOf(o,'墙体');
   const a=point(o.a),b=point(o.b);
   if(!R.canWall(f,a,b))fail('第 '+(f.walls.length+1)+' 面墙超出轮廓、重叠或不足 25 cm。');
   const w=wall(a,b,category(o.mat),[],num(o.cm,.5,80,'墙厚'));
   w.loss=optionalLoss(o.loss,'墙体损耗');
   for(const g of list(o.gaps??[],32,'墙上门窗')){
    typeOf(g,'开口');
    const v={kind:pick(g.kind,Object.keys(R.openings),'开口种类'),t:num(g.t,0,1,'开口位置'),width:num(g.width,.25,80,'门窗宽度')};
    if(!R.gapOK(w,v))fail('第 '+(f.walls.length+1)+' 面墙的门窗相互重叠或超过墙长。');
    w.gaps.push(v);
   }
   f.walls.push(w);
  }
  f.sockets=list(obj.sockets??[],limits.sockets,'插座').map(point);
  f.zones=list(obj.zones??[],limits.zones,'禁放区').map(q=>rect(q,'禁放区'));
  f.labels=list(obj.labels??[],limits.labels,'文字标记').map(q=>({...point(q),name:safe(q.name,'标记名称')}));
  f.rooms=list(obj.rooms??[],limits.rooms,'房间').map(q=>({...rect(q,'房间'),name:safe(q.name,'房间名称'),weight:num(q.weight??1,1,5,'房间权重')}));
  f.items=list(obj.items??[],limits.items,'设施').map(q=>{
   const b=rect(q,'设施'),kind=pick(q.kind,Object.keys(K.items),'设施类型'),base=K.items[kind];
   if(!R.inBox(f.outline,b))fail('「'+(base.name||'设施')+'」超出外轮廓，请先移动或缩小设施。');
   return {...b,kind,name:safe(q.name??base.name,'设施名称'),angle:pick(q.angle??0,[0,90,180,270],'旋转角度'),height:num(q.height??base.height,0,10,'设施高度'),loss:optionalLoss(q.loss,'设施损耗'),block:flag(q.block,base.block),
    ...(kind==='tv'&&q.screenRatio!=null?{screenRatio:num(q.screenRatio,0,1,'电视占用比例')}:{})};
  });
  f.bg=cleanImage(obj.bg);
  return f;
 }
 function conflicts(s){
  return s.aps.flatMap((a,index)=>{
   const f=s.floors.find(q=>q.id===a.floor),reason=f?R.wallConflict(f,a):'不在现有楼层';
   return reason?[{index,ap:a,floor:f,reason,message:'「'+a.name+'」'+reason}]:[];
  });
 }
 function validate(obj,options={}){
  if(!obj||typeof obj!=='object'||obj.version!==2)fail('请选择本工具导出的户型项目文件。');
  const s={version:2,name:safe(obj.name,'项目名称',48),band:pick(obj.band,R.bands,'工作频段'),threshold:num(obj.threshold,-90,-40,'达标门槛'),
    exponent:num(obj.exponent,1.5,4,'距离系数'),learn:flag(obj.learn,true),...(flag(obj.enhanced)?{enhanced:true}:{}),
    rx:num(obj.rx??1.1,.1,7.95,'接收高度'),revision:rev(obj.revision??1)};
  if(s.revision===0)fail('当前户型修订号必须从 1 开始。');
  let chars=0;
  s.floors=list(obj.floors,limits.floors,'楼层').map((q,i)=>{
   try{const f=cleanFloor(q);chars+=f.bg?.data.length||0;return f}catch(e){throw Error('楼层 '+(i+1)+' · '+e.message)}
  });
  if(chars>limits.images)fail('全部底图过大，请将图片压缩后再试。');
  if(!s.floors.length||new Set(s.floors.map(f=>f.id)).size!==s.floors.length)fail('至少保留一层，楼层编号不能重复。');
  if(s.floors.some(f=>f.rise<s.rx+.05-1e-7))fail('默认接收高度需比最低层高低至少 5 cm。');
  const floors=new Map(s.floors.map(f=>[f.id,f]));
  const point=(p,label,stale=false,ap=false)=>{
   typeOf(p,label);const f=floors.get(p.floor);
   if(!f)fail(label+'所在的楼层不存在。');
   const q={floor:f.id,x:num(p.x,0,stale?100:f.w,label+'横坐标'),y:num(p.y,0,stale?100:f.h,label+'纵坐标'),z:num(p.z??s.rx,.1,stale?8:f.rise-.05,label+'高度')};
   if(!stale&&!ap&&!R.inside(f.outline,q,true))fail(label+'超出「'+f.name+'」的外轮廓。');
   return q;
  };
  const tx=(a,label,stale=false,ap=false)=>({...point(a,label,stale,ap),power:num(a.power,0,33,'等效发射功率'),angle:num(a.angle,-180,360,'朝向'),beam:pick(a.beam,[60,90,120,180,360],'波束角')});
  s.aps=list(obj.aps,limits.aps,'设备').map((a,i)=>({...tx(a,'设备 '+(i+1),false,true),id:id(a.id,'设备编号'),name:safe(a.name,'设备名称'),type:pick(a.type,i?['wired','mesh']:['wired'],'接入类型，主路由须有线接入'),locked:flag(a.locked)}));
  const deviceIDs=s.aps.map(a=>a.id);
  if(!s.aps.length||new Set(deviceIDs).size!==s.aps.length)fail('至少保留一台主路由，设备编号不能重复。');
  const issues=conflicts(s);
  if(issues.length&&!options.allowConflicts)fail(issues[0].message+'，请将路由器移至室内空地。');
  s.targets=list(obj.targets??[],limits.targets,'常用点').map((q,i)=>({...point(q,'常用点 '+(i+1)),weight:num(q.weight,1,5,'常用点权重'),name:safe(q.name,'常用点名称')}));
  s.samples=list(obj.samples??[],limits.samples,'实测记录').map((r,i)=>{
   typeOf(r,'实测数据');const revision=rev(r.revision??0),stale=revision!==s.revision;
   if(revision>s.revision)fail('记录的户型修订号晚于当前项目，请检查项目来源。');
   return {...point(r,'测量记录 '+(i+1),stale),ap:pick(r.ap,deviceIDs,'测量设备'),band:pick(r.band,R.bands,'测量频段'),value:num(r.value,-120,-10,'实测信号'),
    tx:tx(r.tx,'采样时的路由器',stale),demo:flag(r.demo),batch:safe(r.batch??'第一批','批次名称',32),site:safe(r.site??'','测点编号',32,true),holdout:flag(r.holdout),revision};
  });
  if(s.samples.some(t=>t.demo)&&s.samples.some(t=>!t.demo))fail('模拟和真实读数需要分开保存。');
  return s;
 }
 function migrate(obj,options={}){
  if(obj?.version===2)return validate(obj,options);
  if(obj?.version!==1)fail('这个项目版本暂不支持，请选择本工具导出的 JSON。');
  if(!Number.isFinite(obj.w)||!Number.isFinite(obj.h)||typeof obj.name!=='string'||!Array.isArray(obj.outline)||!Array.isArray(obj.walls))fail('旧版项目缺少户型信息。');
  const s=blank(obj.w,obj.h,obj.name),f=s.floors[0];
  for(const key of ['outer','outline','walls','zones','sockets','labels','bg'])if(obj[key]!==undefined)f[key]=obj[key];
  f.items=list(obj.decor??[],80,'旧版家具').map(q=>{
   if(!K.items[q.kind])fail('旧文件含有无法识别的家具。');
   // Old artwork did not participate in the radio model.
   return K.make(q.kind,q.x,q.y,{w:q.w,h:q.h,angle:Math.round((q.angle??0)/90)*90%360,loss:0,block:false});
  });
  for(const k of ['band','threshold','learn','exponent'])if(obj[k]!==undefined)s[k]=obj[k];
  const add=p=>({...p,z:1.1,floor:f.id});
  s.aps=list(obj.aps,limits.aps,'设备').map(add);s.targets=list(obj.targets??[],limits.targets,'常用点').map(add);
  s.samples=list(obj.samples??[],limits.samples,'读数').map(t=>({...add(t),tx:add(t.tx),revision:1,site:'',batch:'旧版记录',holdout:false}));
  return validate(s,options);
 }
 function resize(s,floorId,w,h){
  const t=clone(s),f=t.floors.find(v=>v.id===floorId);
  if(!f)fail('找不到楼层。');
  num(w,2,100,'宽度');num(h,2,100,'进深');
  if(f.w===w&&f.h===h)return t;
  const rx=w/f.w,ry=h/f.h;
  function scale(p){p.x=clamp(p.x*rx,0,w);p.y=clamp(p.y*ry,0,h)}
  for(const p of [...f.outline,...f.sockets,...f.labels,...f.items,...f.rooms,...f.zones,...t.targets.filter(v=>v.floor===floorId),...t.aps.filter(v=>v.floor===floorId)])scale(p);
  for(const p of [...f.rooms,...f.zones,...f.items]){p.w*=rx;p.h*=ry}
  for(const v of f.walls){const d=dist(v.a,v.b);scale(v.a);scale(v.b);for(const g of v.gaps)g.width*=dist(v.a,v.b)/d}
  for(const g of f.exterior||[]){scale(g.a);scale(g.b)}
  f.w=w;f.h=h;t.revision=s.revision+1;return validate(t);
 }
 function nearest(s,f,p,ignore=-1,margin=.2,site=null){
  const b=R.bounds(f.outline);
  const allowed=q=>R.freePosition(f,q,margin)&&!f.items.some(i=>i.block&&R.inRect(q,i))&&!f.zones.some(z=>R.inRect(q,z))&&!s.aps.some((a,i)=>i!==ignore&&a.floor===f.id&&dist(a,q)<.7)&&!site?.(q).blocked;
  if(allowed(p))return pt(p.x,p.y);
  let best=null,dd=Infinity;
  const dx=Math.max(.12,Math.min(.45,Math.sqrt(b.w*b.h/4000)));
  for(let y=dx/2;y<b.h;y+=dx)for(let x=dx/2;x<b.w;x+=dx){
   const q=pt(+((b.x+x).toFixed(3)),+((b.y+y).toFixed(3))),d=dist(q,p);
   if(d<dd&&allowed(q)){dd=d;best=q}
  }
  return best;
 }
 function floorOf(s,id){return s.floors.find(f=>f.id===id)}
 function elevations(s){let z=0;return s.floors.map(f=>{const base=z;z+=f.rise;return base})}
 return {limits,uid,clone,ap,routerName,target,wall,rectangle,floor,blank,reading,cleanFloor,conflicts,validate,migrate,resize,nearest,floorOf,elevations};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Home;
