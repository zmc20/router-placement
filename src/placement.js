'use strict';
// Per-storey placement heuristics in metres. These estimates guide siting only.
// They neither infer furniture from pixels nor change the RF link budget.
const Placement=(()=>{
 const R=typeof module!=='undefined'&&module.exports?require('./geometry.js'):G;
 const approach=.75,obstacleRange=.6;
 const benches=new Set(['desk','workbench','tv','table','dining']);
 const hard=blocked=>({blocked,warnings:[],positives:[],penalty:1});
 function closest(p,r){
  return {x:R.clamp(p.x,r.x,r.x+r.w),y:R.clamp(p.y,r.y,r.y+r.h)};
 }
 function strip(a,b,depth){
  const length=R.dist(a,b);
  const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  const offset=(p,t)=>R.pt(p.x-dy*t,p.y+dx*t);
  return [offset(a,-depth),offset(b,-depth),offset(b,depth),offset(a,depth)];
 }
 // The swing direction is unknown. Reserve the same depth on both faces,
 // including at the facade. The view can clip the polygon to the outline.
 function entrances(f){
  const doors=[];
  function add(a,b){
   if(R.dist(a,b)>1e-7)doors.push({a,b,polygon:strip(a,b,approach)});
  }
  for(const w of f.walls)for(const g of w.gaps){
   if(g.kind==='window')continue;
   const half=g.width/(2*R.dist(w.a,w.b));
   add(R.mix(w.a,w.b,g.t-half),R.mix(w.a,w.b,g.t+half));
  }
  for(const g of f.exterior||[])if(g.kind!=='window')add(g.a,g.b);
  return doors;
 }
 // An object just across a partition is not next to the device in this
 // room. A line ending on a wall (e.g. at an outlet) does not cross it.
 function reachable(p,q,walls,open=true){
  for(const w of walls){
   const a=R.cross(w.a,w.b,p),b=R.cross(w.a,w.b,q);
   if(a*b>=-1e-9)continue;
   const c=R.cross(p,q,w.a),d=R.cross(p,q,w.b);
   if(c*d>0||Math.abs(c-d)<1e-10)continue;
   if(!open||!w.gaps?.length||R.gapAt(w,c/(c-d))?.kind!=='open')return false;
  }
  return true;
 }
 // Only infer short, straight walks between facing openings. Bound the pair
 // search for unusually dense imports and never turn an inference into a ban.
 function walks(f,doors,walls){
  const routes=[];
  if(doors.length>96)return routes;
  const points=doors.map(({a,b})=>{
   const w=R.dist(a,b);
   return {mid:R.mix(a,b,.5),w,x:(b.x-a.x)/w,y:(b.y-a.y)/w};
  }).filter(v=>v.w>=.6);
  for(let i=0;i<points.length;i++)for(let j=0;j<i;j++){
   const u=points[i],v=points[j],a=u.mid,b=v.mid,d=R.dist(a,b);
   if(d<=2*approach||d>6)continue;
   const dx=(b.x-a.x)/d,dy=(b.y-a.y)/d;
   if(Math.abs(dx*u.x+dy*u.y)>.3||Math.abs(dx*v.x+dy*v.y)>.3||Math.abs(u.x*v.x+u.y*v.y)<.92)continue;
   if(!R.inside(f.outline,R.mix(a,b,.5))||!reachable(a,b,walls,false))continue;
   // Project axis-aligned furniture onto the walking strip's two axes,
   // also checking the furniture's own axes for an exact rectangle test.
   const polygon=strip(a,b,.4),box=R.bounds(polygon);
   if(f.items.some(r=>{
    if(r.x>box.x+box.w||r.y>box.y+box.h||r.x+r.w<box.x||r.y+r.h<box.y)return false;
    const x=r.x+r.w/2-a.x,y=r.y+r.h/2-a.y;
    const along=Math.abs(x*dx+y*dy-d/2),across=Math.abs(y*dx-x*dy);
    return along<=d/2+(Math.abs(dx)*r.w+Math.abs(dy)*r.h)/2&&
     across<=.4+(Math.abs(dy)*r.w+Math.abs(dx)*r.h)/2;
   }))continue;
   routes.push({a,b,polygon});
   if(routes.length>=96)return routes;
  }
  return routes;
 }
 // A photo may yield isolated wall segments but no explicit doors. Long,
 // narrow gaps between two such edges or between a wall and bulky furniture
 // are possible walks. They affect ranking only, never generate an RF wall.
 function narrowSpaces(f){
  if(!f.bg&&!f.hasImage)return [];
  const lanes=[],edges=f.walls.map(({a,b})=>({a,b}));
  for(const item of f.items)if(item.block){
   for(const e of R.edges(R.rectPoly(item)))edges.push({...e,item});
  }
  for(const vertical of [false,true]){
   const u=vertical?'y':'x',v=vertical?'x':'y';
   const sides=edges.filter(({a,b})=>Math.abs(a[v]-b[v])<.06&&Math.abs(a[u]-b[u])>=1.2)
    .map(({a,b,item})=>({lo:Math.min(a[u],b[u]),hi:Math.max(a[u],b[u]),at:(a[v]+b[v])/2,item})).sort((a,b)=>a.at-b.at);
   for(let i=0;i<sides.length;i++)for(let j=i+1;j<sides.length;j++){
    const a=sides[i],b=sides[j],gap=b.at-a.at;
    if(gap>1.65)break;
    if(gap<.65||a.item&&b.item)continue;
    // Compare with the edge facing the walk, never through a cabinet.
    if(a.item&&a.at<=a.item[v]+.01||b.item&&b.at>b.item[v]+.01)continue;
    const start=Math.max(a.lo,b.lo),end=Math.min(a.hi,b.hi);
    if(end-start<1.2)continue;
    const mid=(a.at+b.at)/2;
    const left={[u]:(start+end)/2,[v]:a.at},right={...left,[v]:b.at};
    if(!reachable(left,right,f.walls,false))continue;
    lanes.push({u,v,lo:start-.55,hi:end+.55,mid,half:Math.min(.6,gap/2-.08)});
    if(lanes.length>=96)return lanes;
   }
  }
  return lanes;
 }
 // Keep the centre of a television unit free for the screen. This is a
 // possible shelf, never evidence that an outlet or clear surface exists.
 const shelfSpace=r=>Math.max(r.w,r.h)*(1-(r.screenRatio??.62))/2;
 const tooSmall=r=>shelfSpace(r)<.22-1e-8||Math.min(r.w,r.h)<.20;
 function cabinetEnd(r,p,automatic=false){
  const horizontal=r.w>=r.h;
  const dx=Math.min(p.x-r.x,r.x+r.w-p.x),dy=Math.min(p.y-r.y,r.y+r.h-p.y);
  const end=horizontal?dx:dy;
  // Estimate space for a 20 × 15 cm router, long edge along the cabinet.
  const depth=horizontal?dy:dx,D=Math.min(r.w,r.h);
  const free=shelfSpace(r);
  if(tooSmall(r))return false;
  if(automatic&&(Math.abs(end-Math.min(.25,free/2))>.003||depth<D/2-.01))return false;
  // Coordinates are metres. An exact shelf boundary should be identical
  // whether the cabinet is next to the origin or several metres away.
  const eps=1e-8;
  return end>=.11-eps&&depth>=.095-eps&&depth>=D/2-.035-eps&&end<=Math.min(.32,free-.11)+eps;
 }
 function prepare(f){
  const doors=entrances(f),boundary=R.edges(f.outline);
  if(f.exterior?.length)R.exteriorGaps(f).forEach((gaps,i)=>{boundary[i].gaps=gaps});
  const walls=f.walls.concat(boundary);
  const routes=walks(f,doors,walls),lanes=narrowSpaces(f);
  const paths=f.rooms.filter(r=>/^(?:公共|入户|主|室内)?(?:走廊|走道|过道|通道|过廊|楼梯间)[\s\d一二三四五六七八九十]*$/.test(r.name));
  const wet=f.rooms.filter(r=>/^(?:主卫|次卫|客卫|卫浴|卫生间|淋浴间|浴室)/.test(r.name));
  function check(p){
   const z=p.z??1.3,warnings=[],positives=[];
   let traffic='',narrow=false;
   for(const d of doors){
    if(p.x<Math.min(d.a.x,d.b.x)-1.1||p.x>Math.max(d.a.x,d.b.x)+1.1||
       p.y<Math.min(d.a.y,d.b.y)-1.1||p.y>Math.max(d.a.y,d.b.y)+1.1)continue;
    const mid=R.project(p,d.a,d.b);
    if(mid.d>1.1||!reachable(p,mid,walls))continue;
    if(mid.d<=approach+1e-8&&R.inside(d.polygon,p,true))return hard('这里是门口，请留出进出的位置。');
    if((mid.t>0&&mid.t<1)||R.project(p,d.polygon[0],d.polygon[3]).d<=.25||R.project(p,d.polygon[1],d.polygon[2]).d<=.25)
     traffic='离门口较近，请避开开门和进出的范围。';
   }
   if(!traffic&&routes.some(r=>R.inside(r.polygon,p,true)&&reachable(p,R.project(p,r.a,r.b),walls)))
    traffic='这里可能是两个门口之间的过道，建议移到旁边。';
   if(!traffic&&lanes.some(({u,v,lo,hi,mid,half})=>p[u]>=lo&&p[u]<=hi&&Math.abs(p[v]-mid)<=half))
    traffic='这里像是狭窄过道，请确认设备和电线不会挡路。';
   for(const r of paths)if(R.inRect(p,r)){
    const across=r.w<r.h?Math.abs(p.x-r.x-r.w/2):Math.abs(p.y-r.y-r.h/2);
    if(Math.min(r.w,r.h)<=1.65||across<=.6)return hard('这里是「'+r.name+'」的通行区，换到过道外侧。');
    traffic='位于「'+r.name+'」边上，请留出走路的位置。';
   }
   let nearest=Infinity,obstruction=null,count=0,surface=null;
   for(const item of f.items){
    const q=closest(p,item),d=R.dist(p,q);
    if(d>obstacleRange)continue;
    // Probe just inside the footprint when a cabinet sits flush on the
    // opposite face of a wall. A wall outlet, in contrast, is on the face.
    const inside=R.mix(q,R.pt(item.x+item.w/2,item.y+item.h/2),.001);
    if(!reachable(p,inside,walls))continue;
    if(item.kind==='stairs'){
     if(R.inRect(p,item))return hard('这里是楼梯，请避开上下楼的位置。');
     traffic='靠近楼梯，请留出上下楼的位置。';
    }else if(d<1e-8&&!item.block&&benches.has(item.kind)){
     surface=item;
     narrow=Math.min(p.x-item.x,item.x+item.w-p.x,p.y-item.y,item.y+item.h-p.y)<.10;
    }else if(item.height>=z){
     count++;
     if(d<nearest){nearest=d;obstruction=item}
    }
   }
   let penalty=0;
   if(traffic){warnings.push(traffic);penalty+=.58}
   if(obstruction){
    warnings.push('「'+obstruction.name+'」可能遮挡信号，试着移远或抬高设备。');
    penalty+=.35+.45*(1-nearest/obstacleRange)+(count>1?.12:0);
   }
   const nearWater=wet.some(r=>R.inRect(p,r));
   if(nearWater){
    warnings.push('靠近用水区域，优先选干燥的位置。');penalty+=.55;
   }
   const outlet=f.sockets.some(q=>R.dist(p,q)<=.65&&reachable(p,q,walls));
   if(outlet)positives.push('附近有已标插座');
   if(surface){
    const name='「'+surface.name+'」';
    if(surface.kind==='tv'){
     if(tooSmall(surface)){
      warnings.push('按约 20 × 15 厘米的机身估算，电视柜两端空间不足。请另选台面。');penalty+=.95;
     }else if(cabinetEnd(surface,p)){
      const side=surface.w>=surface.h?(p.x<surface.x+surface.w/2?'左':'右'):(p.y<surface.y+surface.h/2?'上':'下');
      warnings.push('图中电视柜'+side+'端可试放约 20 × 15 厘米的设备。请核对底座、散热和电源，避开屏幕后方。');
      penalty+=.06;
     }else{
      warnings.push('避开屏幕后方和台面边缘，建议移到柜子一端的空位。');penalty+=.65;
     }
    }else if(z<surface.height){
     warnings.push('低于'+name+'台面，请核对设备高度。');penalty+=.5;
    }else if(narrow){
     warnings.push('靠近'+name+'边缘，往台面里面挪一点。');penalty+=.2;
    }else if(surface.kind==='dining'||surface.kind==='table'){
     warnings.push('会占用'+name+'台面，请确认不影响日常使用。');penalty+=.22;
    }else{
     positives.push('可利用'+name+'台面，核对实际高度');penalty+=outlet?0:.04;
    }
   }else if(!outlet){
    let distance=Infinity;
    for(const w of walls){
     const q=R.project(p,w.a,w.b);
     if(q.d<distance&&q.d<=.65&&(!w.gaps?.length||!R.gapAt(w,q.t))&&reachable(p,q,walls))distance=q.d;
    }
    if(f.bg||f.hasImage){
     warnings.push(distance<=.44?'这里只看到墙线。请确认墙边有支架或台面，且不挡门。':'这里没有标明台面，可能挡路。请在原图指定能放的位置再比较。');
     penalty+=distance<=.44?.47:.88;
    }else if(distance<=.65){
     positives.push('距墙线约 '+Math.round(distance*100)+' cm，请确认有台面或墙架可用');
     penalty+=.10+.28*R.clamp((distance-.3)/.35,0,1);
    }
    else{
     warnings.push('这里没标出台面，请确认有支撑，电线不会横穿过道。');penalty+=.42;
    }
   }else penalty+=.04;
   const support=!!surface&&!traffic&&!nearWater&&!narrow&&(
    surface.kind==='tv'?cabinetEnd(surface,p):
    (surface.kind==='desk'||surface.kind==='workbench')&&z>=surface.height);
   return {blocked:'',warnings,positives,penalty:Math.min(1,penalty),support};
  }
  check.doors=doors;
  check.routes=routes;
  return check;
 }
 return {prepare,cabinetEnd,tooSmall,shelfSpace};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Placement;
