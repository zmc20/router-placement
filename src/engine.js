'use strict';
// All link budgets use metres, dB losses and dBm power. Heights are floor-local.
const RF=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry.js'):G;
 const C=node?require('./catalog.js'):Catalog;
 const M=node?require('./measure.js'):Measure;
 const {bands,FREQ,materials,openings,inside,area,cross,mix,pt,clamp}=R;
 // Illustrative per-plate losses. Users may specify their own value on each storey.
 const slabTypes={
  light:{name:'轻型楼板',loss:[5,7,8]},
  concrete:{name:'混凝土楼板',loss:[11,15,17]},
  heavy:{name:'厚钢筋混凝土',loss:[16,21,24]}
 };
 const EPS=1e-8,TAU=2*Math.PI,DEG=Math.PI/180;
 const localHeight=(p,f,defaultZ)=>clamp(p.z??defaultZ,.01,f.rise-.01);
 // A traced doorway may already be empty space between two segments.
 // Only pair free, nearly collinear ends. This augments the same-floor
 // ray kernel without changing saved walls, reflections or placement rules.
 function inferredOpenings(lines){
  const ends=[],extra=[];
  for(const w of lines){
   if(w.outer||w.parts.length||w.len<.5||!w.base)continue;
   for(const u of [0,1]){
    const p=u?w.b:w.a,sign=u?1:-1;
    if(lines.some(v=>v!==w&&R.project(p,v.a,v.b).d<.15))continue;
    ends.push({w,u,p,x:sign*w.dx/w.len,y:sign*w.dy/w.len});
   }
  }
  for(const [i,left] of ends.entries())for(let j=0;j<i;j++){
   const right=ends[j];
   if(left.used||right.used||left.w===right.w||left.w.mat!==right.w.mat||left.w.base!==right.w.base)continue;
   const a=left.p,b=right.p,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
   if(len<.65||len>1.25||dx*left.x+dy*left.y<=0||dx*right.x+dy*right.y>=0)continue;
   if(Math.abs(dx*left.y-dy*left.x)>.02||Math.abs(dx*right.y-dy*right.x)>.02)continue;
   if(lines.some(w=>w!==left.w&&w!==right.w&&R.intersects(a,b,w.a,w.b)))continue;
   // A zero-width part only locates the edge on the shadow side. A
   // separate, lossless span covers the clear side, once per opening.
   const tip={kind:'open',half:0,lo:0,hi:2.1,loss:0};
   for(const q of [left,right]){
    q.w.parts.push({...tip,t:q.u});q.w.door=true;q.w.inferred=true;q.used=true;
   }
   extra.push({a,b,dx,dy,len,mat:left.w.mat,i:left.w.i,door:true,span:true,inferred:true,
    x0:Math.min(a.x,b.x),x1:Math.max(a.x,b.x),y0:Math.min(a.y,b.y),y1:Math.max(a.y,b.y),
    base:left.w.base,parts:[{...tip,t:.5,half:.5}]});
  }
  return extra;
 }
 function compile(s){
  const bi=bands.indexOf(s.band),levels=[],byId=new Map();
  if(bi<0)throw Error('请选择受支持的频段。');
  let base=0,maxWalls=0;
  for(const floor of s.floors){
   const {id,outline,outer,rise,ox=0,oy=0}=floor;
   const facade=R.exteriorGaps(floor);
   const boundary=R.edges(outline).map((e,i)=>({...e,mat:outer,cm:materials[outer].cm,gaps:facade[i],outer:true}));
   const lines=floor.walls.concat(boundary).map((w,i)=>{
    const dx=w.b.x-w.a.x,dy=w.b.y-w.a.y,len=Math.sqrt(dx*dx+dy*dy);
    return {a:w.a,b:w.b,dx,dy,len,i,mat:w.mat,outer:!!w.outer,
     door:s.enhanced===true&&!w.outer&&w.gaps.some(g=>g.kind==='open'),
     x0:Math.min(w.a.x,w.b.x),x1:Math.max(w.a.x,w.b.x),
     y0:Math.min(w.a.y,w.b.y),y1:Math.max(w.a.y,w.b.y),
     base:R.wallLoss(w,s.band),parts:w.gaps.map(g=>({
      t:g.t,half:g.width/(2*len),kind:g.kind,
      lo:g.kind==='window'?.8:0,hi:g.kind==='window'?2.3:2.1,
      loss:g.kind==='open'?0:[2,3,4][bi]
     }))};
   });
   const signs=outline.map((b,i)=>cross(outline[(i+outline.length-1)%outline.length],b,outline[(i+1)%outline.length]));
   const convex=signs.every(x=>x>=-EPS)||signs.every(x=>x<=EPS);
   const items=[],stairs=[];
   for(let i=0;i<floor.items.length;i++){
    const p=floor.items[i];
    if(p.kind==='stairs'){stairs.push(p);continue}
    const loss=C.loss(p,s.band);
    if(loss>0){
     const item={name:p.name,kind:p.kind,i,x:p.x,y:p.y,X:p.x+p.w,Y:p.y+p.h,height:p.height,loss};
     // A traced TV unit leaves space on both ends of the shelf. An AP
     // on one end must not incur a loss through the screen on every ray.
     if(s.enhanced===true&&p.kind==='tv'&&p.screenRatio!=null&&p.loss==null&&p.height>.6){
      const horizontal=p.w>=p.h,length=horizontal?p.w:p.h,start=horizontal?p.x:p.y;
      const edge=length*(1-p.screenRatio)/2;
      item.screen={horizontal,lo:start+edge,hi:start+length-edge,top:.6};
     }
     items.push(item);
    }
   }
   const slab=slabTypes[floor.slab]||slabTypes.concrete;
   const spans=s.enhanced===true&&(floor.bg||floor.hasImage)?inferredOpenings(lines):[];
   const indoor=convex&&!floor.exterior?.length?lines.slice(0,floor.walls.length):lines;
   const level={id,outline,ox,oy,rise,index:levels.length,base,top:base+rise,lines,
    local:indoor.concat(spans),indoor:indoor.length,inferred:spans.length,items,stairs,
    slabLoss:floor.slabLoss??slab.loss[bi],slabName:slab.name};
   levels.push(level);byId.set(id,level);base+=rise;
   maxWalls=Math.max(maxWalls,lines.length,level.local.length);
  }
  const lambda=299792458/(FREQ[bi]*1e9);
  return {byId,levels,band:s.band,rx:s.rx,n:s.exponent,lambda,oneMeter:20*Math.log10(4*Math.PI/lambda),
   // Per-call scratch space. The non-recursive ray kernel runs synchronously within one worker.
   seenT:new Float64Array(maxWalls),seenLoss:new Float64Array(maxWalls)};
 }
 function level(world,obj,fallback=world.levels[0]){
  if(obj.floor==null)return fallback;
  const f=world.byId.get(obj.floor);
  if(!f)throw Error('此位置对应的楼层已不存在。');
  return f;
 }
 function clipRay(world,from,to){
  const first=level(world,from),last=level(world,to,first);
  const x=from.x+first.ox,y=from.y+first.oy,z=localHeight(from,first,1.3)+first.base;
  const dx=to.x+last.ox-x,dy=to.y+last.oy-y,dz=localHeight(to,last,world.rx)+last.base-z;
  const order=first.index<=last.index?1:-1,out=[];
  for(let i=first.index;;i+=order){
   const f=world.levels[i];
   const t0=i===first.index?0:((order===1?f.base:f.top)-z)/dz;
   const t1=i===last.index?1:((order===1?f.top:f.base)-z)/dz;
   const point=t=>({x:x+t*dx-f.ox,y:y+t*dy-f.oy,z:z+t*dz-f.base,floor:f.id});
   out.push({floor:f.id,a:point(t0),b:point(t1),t0,t1});
   if(i===last.index)break;
  }
  return out;
 }
 function openingAt(w,u,z){
  for(let i=0;i<w.parts.length;i++){
   const q=w.parts[i];
   if(Math.abs(u-q.t)<q.half-1e-9&&z>=q.lo&&z<=q.hi)return q;
  }
  return null;
 }
 // Local single-edge approximation for a marked open doorway. Use the
 // shortest route through the nearer vertical jamb and the signed path
 // excess (ITU-R P.526 knife-edge J). Limit the model to the vicinity of
 // the opening. All other obstacles are still counted on the direct ray.
 function doorLoss(w,u,x,y,z,dx,dy,dz,lambda,base){
  let offset=Infinity;
  for(const q of w.parts){
   if(q.kind!=='open')continue;
   const o=(q.t+(u<q.t?-q.half:q.half)-u)*w.len;
   if(Math.abs(o)<Math.abs(offset))offset=o;
  }
  const distance=Math.abs(offset);
  if(distance>=1.5||!w.base)return base;
  const ex=w.a.x+(u+offset/w.len)*w.dx-x,ey=w.a.y+(u+offset/w.len)*w.dy-y;
  const a=Math.sqrt(ex*ex+ey*ey),b=Math.sqrt((dx-ex)**2+(dy-ey)**2);
  if(z+dz*a/(a+b)>2.1)return base;
  const excess=Math.sqrt((a+b)**2+dz*dz)-Math.sqrt(dx*dx+dy*dy+dz*dz);
  const v=(base===0?-1:1)*Math.sqrt(4*Math.max(0,excess)/lambda);
  const edge=v<=-.78?0:Math.max(0,6.9+20*Math.LOG10E*Math.asinh(v-.1));
  // A lossy but permeable wall caps the added loss. Fade back to the
  // direct estimate beyond 0.5 m, including near-grazing incidences.
  return base+(Math.min(w.base,edge)-base)*Math.min(1,1.5-distance);
 }
 function gainPenalty(a,dx,dy){
  if(!a.beam||a.beam===360||dx*dx+dy*dy<1e-8)return 0;
  const d=Math.atan2(dy,dx)-(a.angle||0)*DEG;
  return Math.min(20,12*(Math.atan2(Math.sin(d),Math.cos(d))/(DEG*a.beam))**2);
 }
 // A vertical 3-D ray segment intersects a facility only over a nonzero chord.
 // Entry/exit are clipped to this floor's vertical interval before counting a loss.
 function boxes(f,x,y,z,dx,dy,dz,start,end,hits){
  let sum=0;
  for(let i=0;i<f.items.length;i++){
   const q=f.items[i];
   let lo=start,hi=end;
   if(Math.abs(dx)<EPS){
    if(x<=q.x+EPS||x>=q.X-EPS)continue;
   }else if(dx>0){lo=Math.max(lo,(q.x-x)/dx);hi=Math.min(hi,(q.X-x)/dx)}
   else{lo=Math.max(lo,(q.X-x)/dx);hi=Math.min(hi,(q.x-x)/dx)}
   if(hi<=lo+EPS)continue;
   if(Math.abs(dy)<EPS){
    if(y<=q.y+EPS||y>=q.Y-EPS)continue;
   }else if(dy>0){lo=Math.max(lo,(q.y-y)/dy);hi=Math.min(hi,(q.Y-y)/dy)}
   else{lo=Math.max(lo,(q.Y-y)/dy);hi=Math.min(hi,(q.y-y)/dy)}
   if(hi<=lo+EPS)continue;
   if(Math.abs(dz)<EPS){if(z>=q.height-EPS)continue}
   else if(dz>0)hi=Math.min(hi,(q.height-z)/dz);
   else lo=Math.max(lo,(q.height-z)/dz);
   if(hi<=lo+EPS)continue;
   if(q.screen&&z+lo*dz>=q.screen.top-EPS){
    // Union of the low cabinet and the central screen. Count a facility
    // at most once even if the path passes through both parts.
    const t=q.screen,b=t.horizontal?x:y,d=t.horizontal?dx:dy;
    const cabinet=dz< -EPS?Math.max(lo,(t.top-z)/dz):Infinity;
    let screen=Infinity;
    if(Math.abs(d)<EPS){
     if(b>t.lo+EPS&&b<t.hi-EPS)screen=lo;
    }else{
     const t0=(t.lo-b)/d,t1=(t.hi-b)/d,enter=Math.max(lo,Math.min(t0,t1));
     if(Math.min(hi,Math.max(t0,t1))>enter+EPS)screen=enter;
    }
    lo=Math.min(cabinet,screen);
    if(hi<=lo+EPS)continue;
   }
   sum+=q.loss;
   if(hits)hits.push({floor:f.id,x:x+lo*dx,y:y+lo*dy,z:z+lo*dz,t:lo,
    kind:'item',name:q.name,loss:q.loss,item:q.i});
  }
  return sum;
 }
 // A ray crossing two segments at exactly the same joint incurs the larger
 // attenuation once. Tangential contacts with concave exterior corners are ignored.
 function walls(world,f,x,y,z,dx,dy,dz,start,end,same,hits){
  const lines=same?f.local:f.lines,n=lines.length;
  if(!n||dx*dx+dy*dy<1e-18)return 0;
  const left=x+dx*(dx>=0?start:end)-EPS,right=x+dx*(dx>=0?end:start)+EPS;
  const top=y+dy*(dy>=0?start:end)-EPS,bottom=y+dy*(dy>=0?end:start)+EPS;
  const tArray=world.seenT,lossArray=world.seenLoss,k=hits?hits.length:0;
  let seen=0,sum=0;
  for(let i=0;i<n;i++){
   const w=lines[i];
   if(w.x0>right||w.x1<left||w.y0>bottom||w.y1<top)continue;
   const det=dx*w.dy-dy*w.dx;
   if(Math.abs(det)<1e-10)continue;
   const ox=w.a.x-x,oy=w.a.y-y,t=(ox*w.dy-oy*w.dx)/det;
   if(t<=start+EPS||t>=end-EPS)continue;
   const u=(ox*dy-oy*dx)/det;
   if(u< -EPS||u>1+EPS)continue;
   if(w.outer&&(u<EPS||u>1-EPS)){
    const dt=Math.min(.00001,(t-start)/2,(end-t)/2);
    if(inside(f.outline,pt(x+dx*(t-dt),y+dy*(t-dt)))===inside(f.outline,pt(x+dx*(t+dt),y+dy*(t+dt))))continue;
   }
   const gap=w.parts.length?openingAt(w,u,z+t*dz):null;
   if(w.span&&!gap)continue;
   const straight=gap?gap.loss:w.base;
   const loss=same&&w.door&&(!gap||gap.kind==='open')&&z+t*dz<=2.1?
    doorLoss(w,u,x,y,z,dx,dy,dz,world.lambda,straight):straight;
   if(w.span&&!loss)continue;
   let j=0;
   while(j<seen&&Math.abs(t-tArray[j])>1e-7)j++;
   if(j<seen){
    if(loss<=lossArray[j])continue;
    sum-=lossArray[j];
   }else{tArray[j]=t;seen++}
   lossArray[j]=loss;sum+=loss;
   if(hits)hits[k+j]={floor:f.id,x:x+t*dx,y:y+t*dy,z:z+t*dz,t,loss,wall:w.i,
     kind:gap?gap.kind:w.outer?'exterior':'wall',
     ...(loss!==straight?{diffraction:true,straight,inferred:!!w.inferred}:{}),
     name:loss!==straight&&w.inferred?'墙端缺口 · 绕射估算':(w.outer?'外墙 · ':'')+(gap?openings[gap.kind]:materials[w.mat].name)+(loss!==straight?' · 门边绕射':'')};
  }
  return sum;
 }
 function plate(upper,lower,X,Y,t,hits){
  const p=pt(X-upper.ox,Y-upper.oy);
  const inUpper=inside(upper.outline,p,true);
  if(!inUpper&&!inside(lower.outline,pt(X-lower.ox,Y-lower.oy),true))return 0;
  // A non-overlapping footprint may still cross the roof of the lower room.
  const open=inUpper&&upper.stairs.some(r=>R.inRect(p,r));
  const loss=open?0:upper.slabLoss;
  if(hits)hits.push({floor:upper.id,x:p.x,y:p.y,z:0,t,
   kind:open?'stairs':'slab',loss,name:open?'楼梯开口':inUpper?upper.slabName:'下层顶板',
   lower:lower.id,below:{x:X-lower.ox,y:Y-lower.oy,floor:lower.id,z:lower.rise}});
  return loss;
 }
 function budget(world,a,p,details,hits,beta,best=-Infinity){
  const first=level(world,a),last=level(world,p,first);
  const same=first===last,xa=a.x+first.ox,ya=a.y+first.oy;
  const za=localHeight(a,first,1.3)+first.base;
  const dx=same?p.x-a.x:p.x+last.ox-xa,dy=same?p.y-a.y:p.y+last.oy-ya;
  const dz=localHeight(p,last,world.rx)+last.base-za;
  const d=Math.sqrt(dx*dx+dy*dy+dz*dz),l=Math.log10(Math.max(1,d));
  const aim=gainPenalty(a,dx,dy),path=world.oneMeter+10*world.n*l;
  // With non-negative obstacle losses the uncalibrated direct path is an
  // upper bound. A heat-map pixel needs only the best link, not every loser.
  const ceiling=a.power-path-aim,cut=beta?-Infinity:best;
  if(ceiling<=cut)return cut;
  let wl=0,sl=0,it=0;
  if(same){
   wl=walls(world,first,a.x,a.y,za-first.base,dx,dy,dz,0,1,true,hits);
   if(d>EPS&&first.items.length)it=boxes(first,a.x,a.y,za-first.base,dx,dy,dz,0,1,hits);
  }else{
   const order=first.index<last.index?1:-1;
   let start=0;
   for(let i=first.index;;i+=order){
    const f=world.levels[i],x=xa-f.ox,y=ya-f.oy,z=za-f.base;
    const end=i===last.index?1:((order>0?f.top:f.base)-za)/dz;
    wl+=walls(world,f,x,y,z,dx,dy,dz,start,end,false,hits);
    if(f.items.length)it+=boxes(f,x,y,z,dx,dy,dz,start,end,hits);
    if(i===last.index)break;
    const above=order>0?i+1:i;
    sl+=plate(world.levels[above],world.levels[above-1],xa+dx*end,ya+dy*end,end,hits);
    if(ceiling-wl-sl-it<=cut)return cut;
    start=end;
   }
  }
  if(hits)hits.sort((a,b)=>a.t-b.t);
  const wall=wl+sl+it,raw=a.power-path-wall-aim;
  if(details)return {d,l,wall,aim,path,raw,slab:sl,items:it,walls:wl};
  return beta?raw+M.correction({d,l,wall,walls:wl,slab:sl,items:it,raw},beta):raw;
 }
 const direct=(world,tx,p,hits=null)=>budget(world,tx,p,true,hits,null);
 function setup(s){
  const world=compile(s),models=s.aps.map(a=>M.fit(s,a,(tx,p)=>direct(world,tx,p)));
  return {world,models,betas:models.map(m=>m.use?m.beta:null)};
 }
 function power(ctx,a,i,p,detail=false){
  const beta=ctx.betas[i];
  if(!detail)return budget(ctx.world,a,p,false,null,beta);
  const hits=[],link=direct(ctx.world,a,p,hits),adjust=beta?M.correction(link,beta):0;
  return {...link,adjust,value:link.raw+adjust,hits};
 }
 function backhauls(ctx,aps){
  return aps.map((a,i)=>!i||a.type!=='mesh'?Infinity:power(ctx,aps[0],0,a));
 }
 function at(ctx,aps,backs,p,detail=false){
  if(p.floor==null)p={...p,floor:ctx.world.levels[0].id};
  let value=-Infinity,index=0,air=-Infinity;
  const links=detail?[]:null;
  for(let i=0;i<aps.length;i++){
   if(!detail&&backs[i]<=value)continue;
   const link=detail?power(ctx,aps[i],i,p,true):budget(ctx.world,aps[i],p,false,null,ctx.betas[i],value);
   const r=detail?link.value:link,net=Math.min(r,backs[i]);
   if(detail)links.push({...link,net,back:backs[i]});
   if(net>value){value=net;index=i;air=r}
  }
  return detail?{value,index,air,links,back:backs[index]}:value;
 }
 // Even/odd scanline intervals preserve concavities. Sampling starts at the
 // actual outline bounds; white margins in a floor-plan image never shift the grid.
 function spans(poly,y){
  const intersections=[];
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[i],b=poly[j];
   if((a.y>y)!==(b.y>y))intersections.push(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y));
  }
  return intersections.sort((a,b)=>a-b);
 }
 function witness(poly,box){
  // Fallback for very narrow or rotated outlines, or a room between grid centres.
  const bottom=box.y+box.h;
  const cuts=[box.y,bottom,...poly.map(p=>p.y).filter(y=>y>box.y&&y<bottom)];
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[i],b=poly[j];
   for(const x of [box.x,box.x+box.w]){
    if((a.x>x)===(b.x>x))continue;
    const y=a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x);
    if(y>box.y&&y<bottom)cuts.push(y);
   }
  }
  cuts.sort((a,b)=>a-b);
  let best=0,point=null;
  for(let i=1;i<cuts.length;i++){
   const dy=cuts[i]-cuts[i-1];
   if(dy<EPS)continue;
   const y=cuts[i]-.5*dy,ints=spans(poly,y);
   for(let k=0;k<ints.length-1;k+=2){
    const x0=Math.max(box.x,ints[k]),x1=Math.min(box.x+box.w,ints[k+1]);
    if((x1-x0)*dy>best){
     point=pt((x0+x1)*.5,y);
     best=(x1-x0)*dy;
    }
   }
  }
  return point;
 }
 function sampleFloor(f,z,step){
  if(!(step>0)||!Number.isFinite(step))return [];
  const box=R.bounds(f.outline);
  const nx=Math.max(1,Math.ceil(box.w/step)),ny=Math.max(1,Math.ceil(box.h/step));
  const dx=box.w/nx,dy=box.h/ny,pts=[];
  for(let row=0;row<ny;row++){
   const y=box.y+(row+.5)*dy,ints=spans(f.outline,y);
   for(let k=0;k<ints.length-1;k+=2){
    const left=Math.max(0,Math.ceil((ints[k]-box.x)/dx-.5));
    const right=Math.min(nx,Math.ceil((ints[k+1]-box.x)/dx-.5));
    for(let col=left;col<right;col++){
     pts.push({x:box.x+(col+.5)*dx,y,z,floor:f.id,areaWeight:0});
    }
   }
  }
  if(!pts.length){
   const p=witness(f.outline,box);
   if(p)pts.push({...p,z,floor:f.id,areaWeight:0});
  }
  const w=area(f.outline)/(pts.length||1);
  for(const p of pts)p.areaWeight=w;
  return pts;
 }
 function gridFloor(s,floor,budget=2400){
  const f=typeof floor==='string'?s.floors.find(t=>t.id===floor):floor;
  if(!f||!(budget>0))return [];
  const a=area(f.outline);
  return sampleFloor(f,s.rx,Math.max(.12,Math.sqrt(a/budget)));
 }
 function gridFor(s,budget=2400){
  if(!(budget>0))return [];
  const areas=s.floors.map(f=>area(f.outline)),sum=areas.reduce((a,b)=>a+b,0);
  const minCount=Math.min(64,budget/(s.floors.length*4));
  const rest=budget-minCount*s.floors.length;
  return s.floors.flatMap((f,i)=>gridFloor(s,f,minCount+rest*areas[i]/sum));
 }
 const empty=()=>({count:0,coverage:null,avg:null,floor:null,low:null});
 function prepare(s,points){
  const layers=s.floors.map(f=>({floor:f.id,area:area(f.outline),indices:[],rooms:f.rooms.map(()=>[])}));
  const ids=new Map(s.floors.map((f,i)=>[f.id,i]));
  const saved=points.slice();
  points.forEach((p,i)=>{
   const k=ids.get(p.floor??s.floors[0].id);
   if(k==null)throw Error('采样点所在楼层不存在。');
   const entry=layers[k],f=s.floors[k];
   if(p.floor==null)saved[i]={...p,floor:f.id};
   entry.indices.push(i);
   for(let j=0;j<f.rooms.length;j++)if(R.inRect(p,f.rooms[j]))entry.rooms[j].push(i);
  });
  layers.forEach((layer,i)=>{
   if(!layer.indices.length)return;
   const f=s.floors[i];
   layer.rooms.forEach((indices,j)=>{
    if(indices.length)return;
    // Never give a tiny unsampled room extra weight in the building-wide area.
    const p=witness(f.outline,f.rooms[j]);
    if(p){indices.push(saved.length);saved.push({...p,floor:f.id,z:s.rx})}
   });
  });
  const offset=saved.length;
  return {layers,saved:saved.concat(s.targets),offset,count:points.length};
 }
 function summarize(indices,values,cut){
  let sum=0,n=0,floor=Infinity;
  const count=indices.length;
  if(!count)return {summary:empty(),ordered:[]};
  const ordered=new Float64Array(count);
  for(let i=0;i<count;i++){
   const val=values[indices[i]];
   sum+=val;ordered[i]=val;
   if(val<floor)floor=val;
   if(val>=cut)n++;
  }
  ordered.sort();
  return {summary:{count,coverage:100*n/count,avg:sum/count,floor,low:ordered[Math.floor(count*.10)]},ordered};
 }
 function weightedLow(floors,sorted,total){
  if(floors.length===1)return floors[0].low;
  const next=new Uint32Array(floors.length);
  let sum=0,last=0;
  while(sum<=total*.10+1e-10){
   let min=Infinity,index=-1;
   for(let i=0;i<floors.length;i++){
    const a=sorted[i];
    if(next[i]<a.length&&a[next[i]]<min){index=i;min=a[next[i]]}
   }
   if(index===-1)break;
   sum+=floors[index].area/floors[index].count;
   next[index]++;last=min;
  }
  return last;
 }
 function aggregate(s,plan,values,backs){
  const floors=[],sorted=[];
  let roomMass=0,roomSum=0,areaSum=0,meanSum=0,coverageSum=0,worstFloor=Infinity,floor=Infinity;
  for(let i=0;i<plan.layers.length;i++){
   const layer=plan.layers[i],f=s.floors[i];
   const {summary,ordered}=summarize(layer.indices,values,s.threshold);
   const rooms=layer.rooms.map((indices,j)=>{
    const room=summarize(indices,values,s.threshold).summary;
    const r=f.rooms[j],weight=r.weight??1;
    if(room.count){roomMass+=weight;roomSum+=room.coverage*weight}
    return {...room,weight,name:r.name,supplemental:!!indices.length&&indices[0]>=plan.count};
   });
   floors.push({...summary,id:f.id,name:f.name,area:layer.area,rooms});sorted.push(ordered);
   if(!summary.count)continue;
   areaSum+=layer.area;meanSum+=layer.area*summary.avg;
   coverageSum+=layer.area*summary.coverage;
   worstFloor=Math.min(worstFloor,summary.coverage);
   floor=Math.min(floor,summary.floor);
  }
  const ready=areaSum>0&&floors.every(t=>t.count>0);
  const coverage=ready?clamp(coverageSum/areaSum,0,100):null;
  const avg=ready?meanSum/areaSum:null;
  const low=ready?weightedLow(floors,sorted,areaSum):null;
  const targets=[];
  let sum=0,weights=0;
  for(let i=0;i<s.targets.length;i++){
   const w=s.targets[i].weight??1,value=values[plan.offset+i];
   targets.push(value);sum+=w*value;weights+=w;
  }
  return {coverage,avg,floor:ready?floor:null,low,
   min:targets.length?Math.min(...targets):low,mean:weights?sum/weights:avg,
   roomScore:roomMass?roomSum/roomMass:null,worstFloor:ready?worstFloor:null,
   count:plan.count,targets,backs,floors};
 }
 // Score many layouts on the same grid. Cache only field strengths, never the
 // wireless backhaul: moving the root changes every one-hop wireless link.
 function scorer(s,ctx,points,cacheSize=0){
  const plan=prepare(s,points),all=plan.saved;
  const buffer=new Float64Array(all.length),cache=new Map();
  function strengths(ap,i){
   const pos=[ap.floor,ap.x,ap.y,ap.z,ap.power,ap.beam,ap.angle,ctx.betas[i]?i:-1];
   const key=JSON.stringify(pos),old=cache.get(key);
   if(old){cache.delete(key);cache.set(key,old);return old}
   const arr=new Float64Array(all.length);
   for(let k=0;k<all.length;k++)arr[k]=power(ctx,ap,i,all[k]);
   if(cache.size>=cacheSize)cache.delete(cache.keys().next().value);
   cache.set(key,arr);return arr;
  }
  return aps=>{
   const backs=backhauls(ctx,aps);
   buffer.fill(-Infinity);
   for(let i=0;i<aps.length;i++){
    const ap=aps[i],limit=backs[i],field=cacheSize?strengths(ap,i):null;
    for(let k=0;k<all.length;k++)if(limit>buffer[k]){
     const db=field?field[k]:budget(ctx.world,ap,all[k],false,null,ctx.betas[i],buffer[k]);
     if(db>buffer[k])buffer[k]=Math.min(db,limit);
    }
   }
   return aggregate(s,plan,buffer,backs);
  };
 }
 function stats(s,ctx,aps=s.aps,pts=gridFor(s)){
  return scorer(s,ctx,pts)(aps);
 }
 // A single mirror-source demonstration for one floor. No reflected path is used
 // in the main heat map, attachment score, residual calibration or optimisation.
 function reflections(ctx,ap,p,coefficient=.48){
  const world=ctx.world,f=level(world,ap);
  if(level(world,p,f)!==f||!(coefficient>0))return [];
  const orig=direct(world,ap,p),lambda=world.lambda,paths=[];
  const start=localHeight(ap,f,1.3),dz=localHeight(p,f,world.rx)-start;
  for(const edge of f.lines){
   if(cross(edge.a,edge.b,ap)*cross(edge.a,edge.b,p)<=0)continue;
   const u=((ap.x-edge.a.x)*edge.dx+(ap.y-edge.a.y)*edge.dy)/(edge.len**2);
   const foot=mix(edge.a,edge.b,u),mirror=pt(2*foot.x-ap.x,2*foot.y-ap.y);
   const left=cross(edge.a,edge.b,mirror),right=cross(edge.a,edge.b,p);
   const t=left/(left-right),hit={...mix(mirror,p,t),floor:f.id,z:start+t*dz};
   const pr=R.project(hit,edge.a,edge.b);
   if(pr.d>.0001||pr.t<.02||pr.t>.98||openingAt(edge,pr.t,hit.z)||R.dist(ap,hit)<.05||R.dist(p,hit)<.05)continue;
   const d=Math.hypot(mirror.x-p.x,mirror.y-p.y,dz);
   const first=direct(world,ap,hit);
   const second=direct(world,{...hit,power:0,beam:360},p);
   const db=ap.power-world.oneMeter-10*world.n*Math.log10(Math.max(1,d))-first.aim-first.wall-second.wall+20*Math.log10(coefficient);
   const phase=TAU*(d-orig.d)/lambda+Math.PI;
   // Normalise amplitudes to avoid overflows even for unrealistic loss overrides.
   const pivot=Math.max(orig.raw,db),a=10**((orig.raw-pivot)/20),b=10**((db-pivot)/20);
   const sum=pivot+10*Math.log10(Math.max(1e-12,a*a+b*b+2*a*b*Math.cos(phase)));
   paths.push({hit,d,db,sum,i:edge.i,phase,delta:d-orig.d,base:orig.raw,lambda});
  }
  return paths.sort((a,b)=>b.db-a.db);
 }
 return {bands,FREQ,slabTypes,compile,setup,direct,power,at,backhauls,clipRay,
  sampleFloor,gridFloor,gridFor,stats,scorer,reflections};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RF;
