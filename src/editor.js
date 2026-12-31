'use strict';
// Edits are transactions. Work on a copy, check every floor and all references,
// then offer to repair movable devices. The calling controller can cancel at any step.
const Edit=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry.js'):G,H=node?require('./home.js'):Home,C=node?require('./catalog.js'):Catalog;
 const Places=node?require('./placement.js'):Placement;
 const {dist,pt,clamp}=R;
 const structural=k=>['walls','gaps','vertices','outline','items'].includes(k);
 const collection=(s,f,k)=>k==='vertices'?f.outline:['aps','targets','samples'].includes(k)?s[k]:f[k];
 // Use only after an outline edit. Loading a project remains strict.
 function pruneExterior(f){
  if(!f.exterior?.length)return 0;
  const edges=R.edges(f.outline),count=f.exterior.length;
  f.exterior=f.exterior.filter(g=>edges.some(w=>R.project(g.a,w.a,w.b).d<1e-7&&R.project(g.b,w.a,w.b).d<1e-7));
  return count-f.exterior.length;
 }
 function locate(s,f,sel){
  if(!sel)return null;
  const {kind:k,i,j}=sel;
  return k==='gaps'?f.walls[i]?.gaps[j]:collection(s,f,k)?.[i];
 }
 function repair(input){
  const s=H.validate(input,{allowConflicts:true}),moves=[];
  for(const o of H.conflicts(s)){
   if(o.ap.locked)throw Error(o.message+'。请先解锁、移动这台设备，或调整墙体。');
   const next=H.nearest(s,o.floor,o.ap,o.index,.2,Places.prepare(o.floor));
   if(!next)throw Error(o.message+'，而且没有附近的可用位置。请重新调整墙体或设备位置。');
   moves.push(o.ap.name+' 移至 '+o.floor.name+' ('+(+next.x.toFixed(2))+', '+(+next.y.toFixed(2))+') m');
   Object.assign(o.ap,next);
  }
  return {s:moves.length?H.validate(s):s,moves};
 }
 function setEndpoints(f,changes,skip=-1){
  for(let i=0;i<f.walls.length;i++){
   const w=f.walls[i];
   for(const key of ['a','b']){
    const ch=changes.find(({start})=>dist(start,w[key])<.002);
    if(ch&&i!==skip)w[key]={...ch.end};
   }
  }
 }
 function field(s,v,key,value){
  const t=H.clone(s),f=H.floorOf(t,v.floor),[scope,k]=key.split('.'),q=locate(t,f,v.sel);
  const kind=v.sel?.kind;
  if(scope==='global'){
   if(!['name','band','threshold','exponent','rx','learn','enhanced'].includes(k))throw Error('未识别的参数。');
   t[k]=value;
  }else if(scope==='floor'){
   if(!['name','ox','oy','slab','slabLoss','rise','outer','opacity'].includes(k))throw Error('未识别的楼层参数。');
   if(k==='opacity')f.bg.opacity=value/100;
   else{
    f[k]=value;if(k==='slab')f.slabLoss=null;
    if(k!=='name')t.revision++;
   }
  }else if(scope==='obj'&&q){
   if(!['name','x','y','z','floor','beam','power','angle','locked','type','weight','w','h','height','loss','block','mat','cm','kind','width','mid','ax','ay','bx','by','tx','ty','value','site','batch','holdout'].includes(k))throw Error('未识别的属性。');
   if(kind==='aps'&&q.locked&&['x','y','z','floor'].includes(k))throw Error('先解除这台设备的位置锁定。');
   if(k==='mat'){q.mat=value;q.cm=R.materials[value].cm;q.loss=null}
   else if(k==='mid')q.t=value/dist(f.walls[v.sel.i].a,f.walls[v.sel.i].b);
   else if(k==='floor'){
    const dest=t.floors[+value];
    if(!dest)throw Error('该楼层不存在。');
    const p=pt(clamp(q.x+f.ox-dest.ox,0,dest.w),clamp(q.y+f.oy-dest.oy,0,dest.h));
    const out=kind==='aps'?H.nearest(t,dest,p,v.sel.i,.2,Places.prepare(dest)):R.inside(dest.outline,p)?p:H.nearest(t,dest,p);
    if(!out)throw Error('没有合适的室内落点。');
    q.floor=dest.id;q.z=Math.min(q.z,dest.rise-.05);Object.assign(q,out);
   }else if(['ax','ay','bx','by'].includes(k)){
    const start={...q[k[0]]},end={...start,[k[1]]:value};setEndpoints(f,[{start,end}]);
   }else if(kind==='vertices'){
    const start={...q};q[k]=value;setEndpoints(f,[{start,end:q}]);pruneExterior(f);
   }else q[k]=value;
   if(structural(kind)&&!['name','block'].includes(k))t.revision++;
  }else throw Error('请重新选择要编辑的对象。');
  return t;
 }
 function wallAt(f,p,tolerance=.22){
  let best=null;
  for(const [i,w] of f.walls.entries()){
   const b=R.project(p,w.a,w.b);
   if(b.d>Math.max(tolerance,w.cm/200+.02)||best?.dist<=b.d)continue;
   const L=dist(w.a,w.b),j=w.gaps.findIndex(g=>Math.abs(g.t-b.t)*L<=g.width/2);
   best={kind:j<0?'walls':'gaps',i,j,dist:b.d,t:b.t};
  }
  return best;
 }
 function snap(f,p,tol,origin,free=false,ignore=-1){
  const limit=a=>pt(clamp(a.x,0,f.w),clamp(a.y,0,f.h));
  if(free)return limit(p);
  const q=limit(pt(Math.round(p.x*20)/20,Math.round(p.y*20)/20));
  const near=tol*1.2;
  if(origin){
   if(Math.abs(origin.x-q.x)<near)q.x=origin.x;
   if(Math.abs(origin.y-q.y)<near)q.y=origin.y;
  }
  const edges=[...R.edges(f.outline),...f.walls.filter((w,i)=>i!==ignore)];
  let best=tol,out=q;
  for(const w of edges)for(const a of [w.a,w.b]){
   const d=dist(q,a);
   if(d<=best){out=a;best=d}
  }
  if(out===q)for(const w of edges){
   const a=R.project(q,w.a,w.b);
   if(a.d<best){out=a;best=a.d}
  }
  return limit(out);
 }
 function relocate(s,id,sel,dx,dy,parameters={}){
  const t=H.clone(s),f=H.floorOf(t,id),{kind:k,i}=sel,q=locate(t,f,sel);
  if(!q)throw Error('该对象已被移除。');
  const {end,free=false,tol=.04,size=false}=parameters;
  if(k==='aps'&&q.locked)throw Error('这台设备的位置已锁定。');
  const tidy=x=>free?x:+(Math.round(x*20)/20).toFixed(2);
  const shift=p=>pt(clamp(tidy(p.x+dx),0,f.w),clamp(tidy(p.y+dy),0,f.h));
  if(k==='walls'){
   if(end){
    const start={...q[end]},dest=snap(f,pt(start.x+dx,start.y+dy),tol,q[end==='a'?'b':'a'],free,i);
    setEndpoints(f,[{start,end:dest}]);
   }else{
    const a=shift(q.a),b=pt(a.x+q.b.x-q.a.x,a.y+q.b.y-q.a.y);
    setEndpoints(f,[{start:{...q.a},end:a},{start:{...q.b},end:b}]);
   }
  }else if(k==='gaps'){
   const w=f.walls[i],p=R.mix(w.a,w.b,q.t),delta=(q.width/2)/dist(w.a,w.b);
   q.t=clamp(R.project(pt(p.x+dx,p.y+dy),w.a,w.b).t,delta,1-delta);
  }else if(k==='vertices'){
   const start={...q},dest=shift(q);
   setEndpoints(f,[{start,end:dest}]);Object.assign(q,dest);pruneExterior(f);
  }else if(size){
   q.w=clamp(tidy(q.w+dx),.08,f.w-q.x);
   q.h=clamp(tidy(q.h+dy),.08,f.h-q.y);
  }else{
   const p=shift(q);
   q.x=Math.min(p.x,f.w-(q.w||0));q.y=Math.min(p.y,f.h-(q.h||0));
  }
  if(structural(k))t.revision++;
  return t;
 }
 function itemAt(f,p,kind,rotation){
  const a=C.make(kind,0,0,{angle:rotation});
  if(a.w>f.w||a.h>f.h)throw Error(a.name+' 比画布大，请先调整楼层尺寸或旋转设施。');
  a.x=clamp(p.x-a.w/2,0,f.w-a.w);a.y=clamp(p.y-a.h/2,0,f.h-a.h);return a;
 }
 function place(s,v,p,first=null,tol=.2){
  const t=H.clone(s),f=H.floorOf(t,v.floor),k=v.tool;
  let sel={kind:k};
  if(!['rooms','zones','gaps','walls'].includes(k)&&!R.inside(f.outline,p,true))throw Error('请在外轮廓以内放置。');
  const z=s.rx,n=f.name;
  if(k==='gaps'){
   const h=wallAt(f,p,tol);
   const edge=R.edges(f.outline).map(w=>({...w,...R.project(p,w.a,w.b)})).sort((a,b)=>a.d-b.d)[0];
   if(edge&&edge.d<=tol&&(!h||edge.d<h.dist)){
    const L=dist(edge.a,edge.b),half=v.openWidth/(2*L);
    if(half>.5)throw Error('门窗比这段外墙还宽，请在户型页减小开口宽度。');
    const center=clamp(edge.t,half,1-half);
    f.exterior??=[];
    const facade=f.exterior.push({a:R.mix(edge.a,edge.b,center-half),b:R.mix(edge.a,edge.b,center+half),kind:v.openKind})-1;
    R.exteriorGaps(f,true);
    t.revision++;
    return {t,sel:null,facade};
   }
   if(!h)throw Error('请点内墙或外墙放置门窗。');
   const w=f.walls[h.i],length=dist(w.a,w.b),width=Math.min(v.openWidth,length);
   if(width<v.openWidth-1e-5)throw Error('门窗比这面墙还宽，请在侧栏减小宽度。');
   const d=width/(2*length),g={kind:v.openKind,t:clamp(h.t,d,1-d),width};
   if(!R.gapOK(w,g))throw Error('这里与已有的门窗重叠。请换个位置或减小宽度。');
   sel={kind:k,i:h.i,j:w.gaps.push(g)-1};
  }else{
   const arr=collection(t,f,k);let q;
   if(k==='items')q=itemAt(f,p,v.item,v.angle);
   else if(k==='walls')q=H.wall(first,p,v.wall);
   else if(k==='aps'){
    if(t.aps.length>=H.limits.aps)throw Error('最多可以放 8 台路由器。');
    if(t.aps.some(a=>a.floor===f.id&&dist(a,p)<.01))throw Error('这里已经有路由器，请换个位置。');
    q=H.ap(f.id,p.x,p.y,H.routerName(t.aps),v.apType);
   }
   else if(k==='sockets')q=pt(p.x,p.y);
   else if(k==='targets')q=H.target(f.id,p.x,p.y,'位置 '+(t.targets.length+1),1,z);
   else if(k==='labels')q={...p,name:'标注 '+(arr.length+1)};
   else if(k==='rooms'||k==='zones'){
    q={x:Math.min(first.x,p.x),y:Math.min(first.y,p.y),w:Math.abs(first.x-p.x),h:Math.abs(first.y-p.y)};
    if(q.w<.15||q.h<.15)throw Error('请点击另一个对角，宽度和进深至少 15 cm。');
    if(k==='rooms')Object.assign(q,{name:'房间 '+(arr.length+1),weight:1});
   }else throw Error('请先选择要放置的工具。');
   sel.i=arr.push(q)-1;
  }
  if(structural(k))t.revision++;
  return {t,sel};
 }
 function erase(s,id,sel){
  const t=H.clone(s),f=H.floorOf(t,id),{kind:k,i,j}=sel;
  if(k==='gaps')f.walls[i].gaps.splice(j,1);
  else{
   const arr=collection(t,f,k);
   if(k==='aps'){
    if(i===0)throw Error('主路由必须保留。可先将另一台有线设备设为主路由。');
    if(arr[i].locked)throw Error('请先解除位置锁定。');
    t.samples=t.samples.filter(q=>q.ap!==arr[i].id);
   }
   arr.splice(i,1);
   if(k==='vertices')pruneExterior(f);
  }
  if(structural(k))t.revision++;
  return t;
 }
 function rotate(s,v){
  const t=H.clone(s),f=H.floorOf(t,v.floor),a=locate(t,f,v.sel);
  const {w,h}=a;
  if(w>f.h||h>f.w)throw Error('旋转后超出画布，请先缩小设施。');
  a.x=clamp(a.x+(w-h)/2,0,f.w-h);a.y=clamp(a.y+(h-w)/2,0,f.h-w);
  a.w=h;a.h=w;a.angle=(a.angle+90)%360;t.revision++;return t;
 }
 function floorAdd(s,id,{name,where,copy,w,h,rise,slab}){
  if(s.floors.length>=H.limits.floors)throw Error('最多支持 6 层。');
  const t=H.clone(s),i=t.floors.findIndex(f=>f.id===id),f=t.floors[i];
  const q=copy==='empty'?H.floor(w,h,name):H.clone(f);
  q.id=H.uid();q.name=name;q.rise=rise;q.slab=slab;q.slabLoss=null;
  q.ox=f.ox;q.oy=f.oy;q.bg=null;
  if(copy==='shell'){q.items=[];q.sockets=[];q.zones=[];q.labels=[]}
  t.floors.splice(i+(where==='above'?1:0),0,q);t.revision++;
  return {t,floor:q.id};
 }
 function floorDelete(s,id){
  if(s.floors.length===1)throw Error('需至少保留一层。');
  if(s.aps[0].floor===id)throw Error('主路由在本层。请先在设备属性中把主路由移至其他楼层。');
  if(s.aps.some(a=>a.floor===id&&a.locked))throw Error('本层有锁定设备，请先解锁或移动。');
  const t=H.clone(s),i=t.floors.findIndex(q=>q.id===id);
  t.floors.splice(i,1);
  const gone=t.aps.filter(a=>a.floor===id).map(a=>a.id);
  t.aps=t.aps.filter(a=>a.floor!==id);
  t.samples=t.samples.filter(r=>r.floor!==id&&r.tx.floor!==id&&!gone.includes(r.ap));
  t.targets=t.targets.filter(q=>q.floor!==id);
  t.revision++;
  return {t,floor:t.floors[Math.min(i,t.floors.length-1)].id};
 }
 return {locate,collection,repair,field,wallAt,snap,relocate,itemAt,place,erase,rotate,floorAdd,floorDelete,structural,pruneExterior};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Edit;
