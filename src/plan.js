'use strict';
// Rectilinear plans with lightly tinted room fills. Colour may partition a
// room for statistics, but never creates an RF wall by itself.
const PlanReader=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry'):G,H=node?require('./home'):Home;
 const limits=H.limits;
 function tint(f,rgba,w,h,cut=128){
  const W=f.w,T=f.h,ux=w/W,uy=h/T,N=w*h;
  if(Math.min(ux,uy)<14)return null;
  const fill=new Uint8Array(N),ink=new Uint8Array(N),dark=new Uint8Array(N),pale=new Uint8Array(N);
  let count=0;
  for(let i=0,j=0;i<N;i++,j+=4){
   const r=rgba[j],g=rgba[j+1],b=rgba[j+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
   if(rgba[j+3]<140)continue;
   if(d>=10&&d<85&&lo>149){fill[i]=1;count++}
   if(hi<cut+62&&d<31)ink[i]=1;
   if(hi<cut-23)dark[i]=1;
   if(hi>235&&d<10)pale[i]=1;
  }
  if(count<N*.17)return null;
  // Axes come from line support and transitions to unpainted space.
  // Locate them in native pixels first, before snapping to the plan.
  function cuts(vertical){
   const L=vertical?w:h,M=vertical?h:w,u=vertical?ux:uy,v=vertical?uy:ux;
   const d=vertical?w:1,unit=vertical?1:w;
   const cols=new Int32Array(L),long=new Int32Array(L),candidates=[];
   for(let a=0;a<L;a++){
    let n=0;
    for(let j=a*unit,b=0;b<M;b++,j+=d){
     cols[a]+=fill[j];n=ink[j]?n+1:0;if(n>long[a])long[a]=n;
    }
   }
   for(let i=0;i<L;){
    if(long[i]<.26*v){i++;continue}
    let j=i;while(j<L&&long[j]>=.26*v)j++;
    if(j-i>=Math.max(2,.017*u)&&j-i<.47*u)candidates.push({x:(i+j)/2,s:Math.max(...long.subarray(i,j))/v+2});
    i=j;
   }
   const wing=Math.max(1,Math.round(.046*u));
   for(let i=0;i<=L;i+=wing){
    const dif=Math.abs((cols[i-wing]||0)-(cols[i+wing]||0))/v;
    if(i>=wing&&i+wing<L){
     let n=0;
     for(let j=(i-wing)*unit,b=0;b<M;b++,j+=d){
      const k=j+2*wing*unit;
      if(fill[j]&&fill[k]&&Math.max(Math.abs(rgba[j*4]-rgba[k*4]),Math.abs(rgba[j*4+1]-rgba[k*4+1]),Math.abs(rgba[j*4+2]-rgba[k*4+2]))>27)n++;
     }
     if(n>v*.65)candidates.push({x:i,s:Math.min(1.85,n/v)});
    }
    if(dif>.48)candidates.push({x:i,s:Math.min(1.8,dif)});
   }
   const chosen=[];
   for(const q of candidates.sort((a,b)=>b.s-a.s)){
    if(chosen.every(x=>Math.abs(x-q.x)>=u*(q.s>2?.085:.22)))chosen.push(q.x);
    if(chosen.length>48)return [];
   }
   chosen.sort((a,b)=>a-b);
   if(!chosen.length||chosen[0]>.24*u)chosen.unshift(0);
   if(chosen.at(-1)<L-.24*u)chosen.push(L);
   return chosen;
  }
  const X=cuts(true),Y=cuts(false),A=X.length-1,B=Y.length-1;
  if(A<1||B<1||A*B>900)return null;
  const idx=(x,y)=>y*A+x,occ=new Int16Array(A*B),colors=[];
  for(let y=0;y<B;y++)for(let x=0;x<A;x++){
   let n=0,k=0,r=0,g=0,b=0;
   const skip=Math.max(1,Math.floor(Math.min(X[x+1]-X[x],Y[y+1]-Y[y])/32));
   for(let j=Math.ceil(Y[y]);j<Y[y+1];j+=skip)for(let i=Math.ceil(X[x]);i<X[x+1];i+=skip){
    n++;const p=j*w+i;if(fill[p]){k++;r+=rgba[p*4];g+=rgba[p*4+1];b+=rgba[p*4+2]}
   }
   if(k>n*.36){occ[idx(x,y)]=1;colors[idx(x,y)]=[r/k,g/k,b/k]}
  }
  const on=(x,y)=>x>=0&&x<A&&y>=0&&y<B&&!!occ[idx(x,y)];
  // Tiny cells can land entirely on a dimension arrow. Bridge isolated
  // holes only between occupied neighbours on the short axis.
  for(let y=0;y<B;y++)for(let x=0;x<A;x++)if(!on(x,y)){
   const j=(X[x+1]-X[x]<ux*.2&&on(x-1,y)&&on(x+1,y))?idx(x-1,y):
    (Y[y+1]-Y[y]<uy*(X[x+1]-X[x]<ux*.2?.4:.2)&&on(x,y-1)&&on(x,y+1))?idx(x,y-1):-1;
   if(j>=0){occ[idx(x,y)]=1;colors[idx(x,y)]=colors[j]}
  }
  const links=new Map();
  const add=(x,y,u,v)=>links.set(y*(A+1)+x,v*(A+1)+u);
  for(let y=0;y<B;y++)for(let x=0;x<A;x++)if(on(x,y)){
   if(!on(x,y-1))add(x,y,x+1,y);
   if(!on(x+1,y))add(x+1,y,x+1,y+1);
   if(!on(x,y+1))add(x+1,y+1,x,y+1);
   if(!on(x-1,y))add(x,y+1,x,y);
  }
  if(!links.size)return null;
  const first=links.keys().next().value,outline=[];
  let last=first,steps=0;
  do{
   const next=links.get(last);if(next===undefined)return null;
   if(next-last!==links.get(next)-next)outline.push({x:X[next%(A+1)]/ux,y:Y[Math.floor(next/(A+1))]/uy});
   last=next;
   if(outline.length>80)return null;
  }while(last!==first&&++steps<links.size);
  if(last!==first||!R.polygonOK(outline)||R.area(outline)<W*T*.22)return null;
  const walls=[],exterior=[];
  const point=(axis,a,b)=>axis?{x:a/ux,y:b/uy}:{x:b/ux,y:a/uy};
  // Classify each interval by actual grey or black strokes perpendicular
  // to the wall. Pale interruptions between two jambs may be openings.
  function read(axis,q,l,r,outside){
   const u=axis?ux:uy,v=axis?uy:ux,band=Math.max(2,Math.ceil(u*.059));
   const cuts=axis?X:Y,near=cuts.findIndex(a=>Math.abs(a-q)<.01);
   const low=near>0?(cuts[near-1]+q)/2:0,high=near>=0&&near<cuts.length-1?(cuts[near+1]+q)/2:Infinity;
   const load=[],paper=[],neutral=[],frames=[],start=Math.ceil(l),end=Math.ceil(r);
   for(let p=start;p<end;p++){
    let n=0,b=0,z=0,gray=0,peaks=0,prev=false;
    for(let a=Math.max(0,Math.round(q)-band);a<=Math.min((axis?w:h)-1,Math.round(q)+band);a++){
     const j=axis?p*w+a:a*w+p;
     const stroke=Math.max(rgba[4*j],rgba[4*j+1],rgba[4*j+2])<207;
     if(stroke&&!prev)peaks++;
     prev=stroke;if(outside||a>=low&&a<high)n+=ink[j];b+=dark[j];z+=pale[j];if(!fill[j]&&!pale[j]&&!dark[j])gray++;
    }
    load.push(outside?b>=Math.max(2,.024*u):n>=Math.max(2.5,.018*u));
    paper.push(z>0);neutral.push(gray>=2);frames.push(peaks);
   }
   const runs=[];
   for(let i=0;i<load.length;){
    let j=i+1;while(j<load.length&&load[j]===load[i])j++;
    const prev=runs.at(-1);
    if(load[i]&&j-i>=Math.max(2,.055*v)){
     if(prev&&i+start-prev.r<=.10*v)prev.r=j+start;
     else runs.push({l:i+start,r:j+start});
    }
    i=j;
   }
   const long=runs.filter(t=>t.r-t.l>=v*.105);
   const gap=(a,b)=>{
    let n=0,z=0,d=0,lines=0;
    for(let j=Math.ceil(a-start);j<b-start;j++){n++;lines+=frames[j]||0;if(paper[j])z++;if(neutral[j])d++}
    const width=(b-a)/v;
    if(width<(outside?.38:.48)||width>6.5||n<4)return null;
    if(outside)return z/n>.47||d/n>.65?{a,b,kind:width<1.7&&lines/n<1.55?'door':'window'}:null;
    if(width>1.45&&z/n<.65||width<=1.45&&z/n<.32)return null;
    return {a,b,kind:'open'};
   };
   if(outside){
    let p=l;
    for(const run of long.concat([{l:r,r:r}])){
     const g=gap(p,run.l);
     if(g&&exterior.length<180)exterior.push({a:point(axis,q,p),b:point(axis,q,run.l),kind:g.kind});
     p=run.r;
    }
    return;
   }
   if(!long.length)return;
   let begin=null,finish=null,gaps=[];
   const commit=()=>{
    if(begin==null)return;
    const a=point(axis,q,begin),b=point(axis,q,finish);
    if(walls.length<limits.walls&&R.canWall({outline,walls},a,b)){
     const line=H.wall(a,b,'brick',[],12);
     for(const g of gaps){
      const item={kind:g.kind,t:((g.a+g.b)/2-begin)/(finish-begin),width:(g.b-g.a)/v};
      if(line.gaps.length<32&&R.gapOK(line,item))line.gaps.push(item);
     }
     walls.push(line);
    }
    begin=null;gaps=[];
   };
   let prev=l;
   for(const run of long.concat([{l:r,r:r}])){
    const a=Math.min(r,run.l),b=Math.min(r,run.r),d=(a-prev)/v;
    const door=gap(prev,a);
    if(door){if(begin==null)begin=prev;gaps.push(door);finish=a}
    else if(d>.155)commit();
    if(b>a){
     if(begin==null)begin=d<=.155?prev:a;
     finish=b;
    }else if(begin!=null&&d<=.155)finish=r;
    prev=b;
   }
   commit();
  }
  for(const e of R.edges(outline)){
   const axis=e.a.x===e.b.x;
   const q=axis?e.a.x*ux:e.a.y*uy,p=axis?e.a.y*uy:e.a.x*ux,s=axis?e.b.y*uy:e.b.x*ux;
   read(axis,q,Math.min(p,s),Math.max(p,s),true);
  }
  for(const axis of [true,false]){
   const P=axis?X:Y,Q=axis?Y:X;
   for(let k=1;k<P.length-1;k++){
    let from=-1;
    for(let j=0;j<Q.length;j++){
     const both=axis?on(k-1,j)&&on(k,j):on(j,k-1)&&on(j,k);
     if(both){if(from<0)from=j}
     else if(from>=0){read(axis,P[k],Q[from],Q[j],false);from=-1}
    }
   }
  }
  // A printed label can contain several short horizontal and vertical
  // strokes. Retain structural runs and the short returns connected to them.
  const edge=R.edges(outline);
  const touches=(a,b)=>R.intersects(a.a,a.b,b.a,b.b)||
   [a.a,a.b].some(p=>R.project(p,b.a,b.b).d<.09)||[b.a,b.b].some(p=>R.project(p,a.a,a.b).d<.09);
  const kept=new Set(walls.filter(line=>R.dist(line.a,line.b)>1.3||edge.some(e=>touches(line,e))));
  for(const line of kept)for(const other of walls)if(!kept.has(other)&&touches(line,other))kept.add(other);
  for(let i=walls.length-1;i>=0;i--)if(!kept.has(walls[i]))walls.splice(i,1);
  // Connected grid cells give physical zones. Use the largest inscribed
  // rectangle for the app's rectangular statistics model.
  const areas=[],rooms=[];
  const visit=(x,y)=>{
   const i=idx(x,y);if(!on(x,y)||occ[i]!==1)return;
   const group=areas.length+2,queue=[[x,y]],part=[];occ[i]=group;
   for(const [a,b] of queue){
    part.push([a,b]);
    for(const [c,d] of [[a+1,b],[a-1,b],[a,b+1],[a,b-1]]){
     const j=idx(c,d);
     if(!on(c,d)||occ[j]!==1)continue;
     const mid={x:(a===c?(X[a]+X[a+1])/2:X[Math.max(a,c)])/ux,y:(b===d?(Y[b]+Y[b+1])/2:Y[Math.max(b,d)])/uy};
     if(walls.some(t=>R.project(mid,t.a,t.b).d<.06))continue;
     if(colors[i].some((z,k)=>Math.abs(z-colors[j][k])>24))continue;
     occ[j]=group;queue.push([c,d]);
    }
   }
   areas.push(part);
   // A large L-shaped common space can have a second usable wing.
   // Split it for statistics without inserting a fictitious partition.
   const used=new Set();
   for(let pass=0;pass<2;pass++){
   let best=0,rect=null,range;
   for(const [a,b] of part){
    let end=A;
    for(let d=b;d<B&&occ[idx(a,d)]===group&&!used.has(idx(a,d));d++){
     let c=a;while(c<end&&occ[idx(c,d)]===group&&!used.has(idx(c,d)))c++;end=c;
     const area=(X[c]-X[a])*(Y[d+1]-Y[b])/(ux*uy);
     if(area>best){best=area;range=[a,b,c,d];rect={x:X[a]/ux,y:Y[b]/uy,w:(X[c]-X[a])/ux,h:(Y[d+1]-Y[b])/uy}}
    }
   }
   if(best<(pass?4.5:1)||Math.min(rect.w,rect.h)<(pass?1.45:.68)||rooms.length>=limits.rooms)break;
   const [x0,y0,x1,y1]=range;
   for(let i=x0;i<x1;i++)for(let j=y0;j<=y1;j++)used.add(idx(i,j));
    const eps=.001;rooms.push({...rect,w:rect.w-eps,h:rect.h-eps,name:'分区 '+(rooms.length+1),weight:1});
   }
  };
  for(let y=0;y<B;y++)for(let x=0;x<A;x++)visit(x,y);
  return walls.length?{walls,rooms,outline,exterior}:null;
 }
 function available(s,f){
  return !f.walls.length&&!f.rooms.length&&!f.items.length&&!f.labels.length&&!f.zones.length&&!f.sockets.length&&!f.exterior?.length&&
   ![...s.samples,...s.targets].some(a=>a.floor===f.id)&&Math.abs(R.area(f.outline)-f.w*f.h)<1e-6;
 }
 function partitions(f,data,w,h,straight){
  // Architectural line drawings may use a solid grey wall and a hollow
  // partition on the same sheet. Test for repeated parallel black outlines.
  // A cabinet rail or dimension line is usually only one pixel wide.
  const ppm=Math.min(w/f.w,h/f.h);
  if(f.walls.length||ppm<64||w*h>2048**2)return null;
  const dark=new Uint8Array(w*h),mask=new Uint8ClampedArray(data);
  let white=0,mid=0;
  for(let i=0,j=0;i<w*h;i++,j+=4){
   const c=data[j],g=data[j+1],b=data[j+2];
   if(data[j+3]<215||Math.max(c,g,b)-Math.min(c,g,b)>5)continue;
   if(g>=247)white++;
   if(g>150&&g<205)mid++;
   dark[i]=g<105;
  }
  if(white<.78*w*h||mid<.015*w*h)return null;
  for(const swap of [false,true]){
   const n=swap?h:w,m=swap?w:h,d=swap?w:1,min=Math.max(2,Math.round(ppm*.015));
   let support=0;
   for(let y=0;y<m;y++){
    const row=swap?y:y*w;
    let prev=-1,left=-1;
    for(let x=0;x<=n;x++){
     if(x<n&&dark[row+x*d]){if(left<0)left=x;continue}
     if(left<0)continue;
     if(x-left>=min&&x-left<=.055*ppm){
      if(prev>=0&&left-prev>=.045*ppm&&left-prev<=.21*ppm){
       support++;
       for(let k=prev;k<left;k++){
        const j=4*(row+k*d);mask[j]=mask[j+1]=mask[j+2]=0;
       }
      }
      prev=x;
     }
     left=-1;
    }
   }
   if(support<1.5*ppm)return null;
  }
  const first=straight.propose(f,data,w,h,190);
  const lines=first.concat(straight.propose({...f,walls:first},mask,w,h,190));
  return lines.length>=4&&lines.length<=60?lines:null;
 }
 function detect(f,rgba,w,h,cut=128,mode='auto'){
  const scan=node?require('./scan.js'):ScanPlan,straight=node?require('./trace.js'):Tracing;
  const methods=mode==='auto'?['tint','scan']:[mode];
  for(const key of methods){
   if(key==='lines')continue;
   try{
    const q=(key==='tint'?tint:scan.detect)(f,rgba,w,h,cut);
    if(!q||!q.walls.length||!q.rooms.length)continue;
    // Pale furniture can cut dozens of holes into a tinted-room mask.
    // In automatic mode avoid replacing an entire floor by that sliver.
    if(mode==='auto'&&q.outline){
     const box=R.bounds(q.outline),area=R.area(q.outline);
     if(key==='tint'&&q.outline.length>20&&q.rooms.length<=2&&area<.55*f.w*f.h)continue;
     // Double lines around furniture can close off a small disconnected
     // part of an otherwise full drawing. Leave manual mode available for
     // genuinely narrow L-shaped plans.
     if(area<.45*f.w*f.h&&area<.55*box.w*box.h)continue;
    }
    const clean=H.cleanFloor({...f,...q,bg:null});
    return {method:key,outline:clean.outline,walls:clean.walls,rooms:clean.rooms,exterior:clean.exterior||[]};
   }catch(e){
    if(mode!=='auto')return {method:'lines',walls:[],rooms:[],exterior:[],warning:'识别结果有重叠或越界，请换一种识别方式。'};
   }
  }
  // On textured drawings a dark floor often crosses the usual threshold.
  // Look for strong black walls AND substantial midtone texture. Never
  // override an explicit threshold or replace user-created partitions.
  let threshold=cut;
  if(mode==='auto'&&cut===128&&f.walls.length===0){
   let black=0,shadow=0,grey=0,n=0;
   for(let i=0;i<rgba.length;i+=16){
    n++;if(rgba[i+3]<180)continue;
    const v=(rgba[i]+2*rgba[i+1]+rgba[i+2])/4;
    if(v<60)black++;
    if(v<128)shadow++;
    else if(v<200)grey++;
   }
   if(black>.025*n&&shadow>.10*n&&grey>.10*n)threshold=96;
  }
  let walls=straight.propose(f,rgba,w,h,threshold);
  if(mode==='auto'&&cut===128&&walls.length<4)walls=partitions(f,rgba,w,h,straight)||walls;
  if(mode==='auto'&&cut===128&&!walls.length){
   const pale=straight.propose(f,rgba,w,h,190);
   if(pale.length>=3&&pale.length<=40)walls=pale;
  }
  let rulers=0;
  // Isolated fringes of a rug can resemble a thin partition. Require
  // substantial repeated transitions along the segment and two free ends.
  if(mode==='auto'&&cut===128)walls=walls.filter(line=>{
   if(line.cm>13||walls.some(w=>w!==line&&R.intersects(w.a,w.b,line.a,line.b)))return true;
   // Long isolated hairlines around a dimensioned drawing are usually
   // rulers. Require a parallel stroke at the same span to avoid removing
   // a lone partition. Keep them available in manual line mode.
   if(line.cm<=6&&walls.length>=12){
    const across=Math.abs(line.b.x-line.a.x)>Math.abs(line.b.y-line.a.y);
    const u=across?'x':'y',v=across?'y':'x',L=across?f.w:f.h,D=across?f.h:f.w;
    const low=Math.min(line.a[u],line.b[u]),high=Math.max(line.a[u],line.b[u]);
    if(high-low>.45*L&&Math.min(line.a[v],D-line.a[v])<.12*D){
     const unit=across?h/f.h:w/f.w;
     if(unit>=50){
      const lengths=[];
      for(let i=1;i<20;i++){
       const p=R.mix(line.a,line.b,i/20);
       for(let j=-Math.ceil(.6*unit);j<=Math.ceil(.6*unit);j++){
        const x=Math.round(p.x*w/f.w)+(across?0:j),y=Math.round(p.y*h/f.h)+(across?j:0);
        if(x<0||x>=w||y<0||y>=h||Math.abs(j)<.1*unit)continue;
        const at=(y*w+x)*4;
        if(rgba[at+3]>180&&rgba[at+1]<190)lengths[j+Math.ceil(.6*unit)]=(lengths[j+Math.ceil(.6*unit)]||0)+1;
       }
      }
      if(lengths.some(n=>n>=16)){rulers++;return false}
     }
    }
   }
   const n=Math.round(Math.hypot((line.a.x-line.b.x)*w/f.w,(line.a.y-line.b.y)*h/f.h));
   let changes=0,last=null;
   for(let i=0;i<n;i++){
    const p=R.mix(line.a,line.b,i/n);
    const value=rgba[(Math.floor(p.y*h/f.h)*w+Math.floor(p.x*w/f.w))*4+1];
    if(last!=null&&Math.abs(last-value)>22)changes++;
    last=value;
   }
   return changes<Math.max(16,.14*n);
  });
  // In dimensioned scans a faint jamb can disappear. Only restore a long
  // segment tied into a partition at one end and aligned with an existing
  // corner across a door-sized gap at the other.
  if(rulers>=2&&!f.walls.length){
   const known=walls.slice();
   const linked=p=>known.some(w=>R.project(p,w.a,w.b).d<=.09);
   function jamb(p,q){
    if(linked(p)||!linked(q))return false;
    const dir=R.dist(p,q);
    return known.some(t=>[t.a,t.b].some(c=>{
     const d=R.dist(c,p);
     return d>.68&&d<1.24&&Math.abs(R.cross(p,q,c))/dir<.08&&R.dist(c,q)>dir;
    }));
   }
   for(const t of straight.propose(f,rgba,w,h,190)){
    const {a,b}=t;
    if(walls.length>=H.limits.walls||R.dist(a,b)<1.8||t.cm<8||!R.canWall({...f,walls},a,b))continue;
    if(jamb(a,b)||jamb(b,a))walls.push(t);
   }
  }
  return {method:'lines',walls,rooms:[],exterior:[],warning:mode==='scan'||mode==='tint'?'所选图类未找到完整户型，已改为只提取直墙。':null};
 }
 return {tint,available,detect};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PlanReader;
