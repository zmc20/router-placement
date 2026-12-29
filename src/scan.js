'use strict';
// Raster plans with double-line partitions. All thresholds are physical
// lengths except for the one-pixel tolerance for antialiasing.
const ScanPlan=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const H=node?require('./home.js'):Home,R=node?require('./geometry.js'):G;
 function detect(f,rgba,W,T,cut=128){
  if(W<60||T<60||f.walls.length||f.rooms.length)return null;
  const m=(W/f.w+T/f.h)/2;
  if(!Number.isFinite(m)||!rgba||rgba.length!==W*T*4)return null;
  if(m<20||m>240)return null;
  const mask=new Uint8Array(W*T),grey=new Uint8Array(W*T);
  for(let i=0;i<mask.length;i++){
   const a=rgba[i*4+3]/255;
   grey[i]=a*(.25*rgba[i*4]+.6*rgba[i*4+1]+.15*rgba[i*4+2])+(1-a)*255;
   mask[i]=grey[i]<Math.min(242,cut+40);
  }
  const lines=[];
  const ink=(v,q,k)=>{
   const x=Math.round(v?q:k),y=Math.round(v?k:q);
   return x>=0&&x<W&&y>=0&&y<T&&mask[y*W+x];
  };
  for(const v of [0,1]){
   const rows=v?W:T,n=v?T:W,strokes=[];
   for(let q=0;q<rows;q++){
    let l=-1,r=-1,hits=0;
    for(let k=0;k<=n;k++){
     if(k<n && ink(v,q,k)){if(l<0)l=k;r=k;hits++}
     else if(l>=0&&(k-r>.07*m||k===n)){
      if(r-l>=.52*m&&hits>.83*(r-l)){
       const previous=strokes.findLast(s=>s.end===q-1&&Math.min(s.r,r)-Math.max(s.l,l)>.42*Math.min(r-l,s.r-s.l));
       if(previous){previous.l=Math.min(previous.l,l);previous.r=Math.max(previous.r,r);previous.end=q}
       else if(strokes.length>=1500)return null;
       else strokes.push({l,r,start:q,end:q});
      }
      l=-1;hits=0;
     }
    }
   }
   for(const s of strokes){
    const {l,r,start,end}=s,t=end-start+1;
    if(t>.4*m)continue;
    const mate=strokes.find(e=>e.start>end+1&&e.start-start<.19*m&&Math.min(e.r,r)-Math.max(e.l,l)>.52*Math.min(r-l,e.r-e.l));
    if(t<.067*m&&!mate)continue;
    if(mate&&t<.067*m)mate.used=true;
    if(s.used&&!mate)continue;
    lines.push({v,q:(start+(mate&&t<.067*m?mate.end:end))/2,l:mate?Math.min(l,mate.l):l,r:mate?Math.max(r,mate.r):r});
   }
  }
  if(lines.length>500)return null;
  const axes=[];
  for(const a of lines.sort((a,b)=>(b.r-b.l)-(a.r-a.l))){
   if(a.r-a.l<.50*m)continue;
   const match=axes.find(b=>a.v===b.v&&Math.abs(a.q-b.q)<.33*m&&(Math.abs(a.q-b.q)<.18*m||a.l<=b.r&&a.r>=b.l));
   if(match){
    if(Math.abs(a.q-match.q)<.16*m){
     const w=a.r-a.l;
     match.q=(match.q*match.total+a.q*w)/(match.total+w);match.total+=w
    }
    match.l=Math.min(match.l,a.l);match.r=Math.max(match.r,a.r);
   }else axes.push({...a,total:a.r-a.l});
  }
  const pieces=[];
  for(const a of axes){
   const {v,q}=a;
   let l=-1,r=-1;
   const n=v?T:W;
   for(let k=0;k<=n;k++){
    let low=1e9,high=-1;
    if(k<n)for(let u=Math.ceil(q-.20*m);u<=q+.20*m;u++)if(ink(v,u,k)){
     low=Math.min(low,u);high=Math.max(high,u)
    }
    if(high-low>.045*m && Math.abs((high+low)*.5-q)<.20*m){
     if(l<0)l=k;
     r=k;
    }else if(l>=0&&(k-r>.13*m||k===n)){
     if(r-l>.38*m&&k>a.l&&l<a.r)pieces.push({v,q,l,r});
     l=-1;
    }
   }
  }
  if(pieces.length<4||pieces.length>260)return null;
  // A small store may have only two narrow jambs. Check for a leaf
  // between two parallel walls that both end at the same junction.
  const sides=pieces.slice();let checks=0;
  for(const p of sides)for(const b of sides){
   if(p.v!==b.v||b.q-p.q<.81*m||b.q-p.q>1.73*m||pieces.length>260)continue;
   for(const side of ['l','r']){
    if(Math.abs(p[side]-b[side])>.13*m)continue;
    const q=(p[side]+b[side])*.5;
    if(pieces.some(u=>u.v!==p.v&&Math.abs(u.q-q)<.26*m))continue;
    if(++checks>180)return null;
    if(swing(!p.v,q,p.q,b.q).length)pieces.push({v:1-p.v,q,l:p.q,r:b.q});
   }
  }
  const coords=[0,1].map(v=>Array.from(new Set(pieces.filter(p=>p.v===v).map(p=>p.q))).sort((a,b)=>a-b));
  const [Y,X]=coords;
  if(Math.max(X.length,Y.length)>60)return null;
  // Only bridge a likely doorway if nearby strokes support the junction.
  const gapDistance=(p,v)=>Math.max(p.l-v,v-p.r,0);
  function snap(p,k,dir){
   let best=k,z=1.17*m;
   for(const a of pieces)if(p.v!==a.v){
    const d=(a.q-k)*dir,t=gapDistance(a,p.q);
    if(d<-.3*m||t>.34*m&&Math.abs(d)>.22*m||t>1.1*m)continue;
    if(Math.abs(d)+t*.3<z){best=a.q;z=Math.abs(d)+t*.3}
   }
   return best;
  }
  const spans=[];
  for(const p of pieces){
   let l=Math.min(p.l,snap(p,p.l,-1)),r=Math.max(p.r,snap(p,p.r,1));
   for(const a of pieces)if(p.v!==a.v&&gapDistance(a,p.q)<.27*m){
    if(a.q<l&&p.l-a.q<1.12*m&&p.l-l<.15*m&&a.q<l-.53*m)l=a.q;
    if(a.q>r&&a.q-p.r<1.12*m&&r-p.r<.15*m&&a.q>r+.53*m)r=a.q;
   }
   if(r<=l)continue;
   const prev=spans.find(a=>p.v===a.v&&p.q===a.q&&a.r+1.12*m>=l&&a.l-1.12*m<=r);
   if(prev){prev.l=Math.min(l,prev.l);prev.r=Math.max(r,prev.r)}
   else spans.push({...p,l,r});
  }
  // Flood-fill the rectilinear cells separated by supported wall spans.
  const cols=X.length-1,rows=Y.length-1,cells=[];
  if(cols<1||rows<1)return null;
  const barriers=[];
  for(const v of [0,1])for(const q of coords[v]){
   const points=coords[1-v];
   for(let i=0;i<points.length-1;i++){
    const l=points[i],r=points[i+1];
    if(!spans.some(s=>s.v===v&&s.q===q&&s.l-.25*m<=l&&s.r+.25*m>=r))continue;
    barriers.push({v,q,l,r});
   }
  }
  const contact=(i,j,v)=>barriers.some(a=>v===a.v&&a.q===(v?X[i]:Y[j])&&a.l===(v?Y[j]:X[i]));
  const get=(i,j)=>i>=0&&j>=0&&i<cols&&j<rows?cells[i+j*cols]:null;
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)cells.push({i,j,x:X[i],y:Y[j],w:X[i+1]-X[i],h:Y[j+1]-Y[j]});
  const areas=[];
  for(const cell of cells){
   if(cell.group)continue;
   let outside=false,total=0;
   const list=[cell];cell.group=list;
   for(const c of list){
    const {i,j}=c;total+=c.w*c.h;
    for(const [u,v,b] of [[i-1,j,contact(i,j,1)],[i+1,j,contact(i+1,j,1)],[i,j-1,contact(i,j,0)],[i,j+1,contact(i,j+1,0)]]){
     if(b)continue;
     const n=get(u,v);
     if(!n)outside=true;
     else if(!n.group){n.group=list;list.push(n)}
    }
   }
   if(!outside&&total>1.15*m*m){
    const x=Math.min(...list.map(c=>c.x)),y=Math.min(...list.map(c=>c.y));
    const w=Math.max(...list.map(c=>c.x+c.w))-x,h=Math.max(...list.map(c=>c.y+c.h))-y;
    if(Math.min(w,h)>.79*m){areas.push({x,y,w,h,total,list});for(const c of list)c.good=true}
   }
  }
  // A fixture beside a wall can close off a strip smaller than a room.
  // Rejoin a bounded strip only across a weak, largely uninked partition.
  for(const c of cells){
   if(c.good||c.group[0]!==c)continue;
   const {i,j}=c;
   const ni=Math.max(...c.group.map(b=>b.i))+1,nj=Math.max(...c.group.map(b=>b.j))+1;
   if((ni-i)*(nj-j)!==c.group.length||c.group.some(b=>b.i<i||b.j<j))continue;
   const w=X[ni]-c.x,h=Y[nj]-c.y;
   if(c.group.some(b=>b.i===i&&!contact(i,b.j,1)||b.i===ni-1&&!contact(ni,b.j,1)||
      b.j===j&&!contact(b.i,j,0)||b.j===nj-1&&!contact(b.i,nj,0)))continue;
   if(Math.min(w,h)>.72*m||Math.max(w,h)<1.1*m)continue;
   for(const s of [0,1]){
    const v=w<h?1:0,to=get(v?(s?ni:i-1):i,v?j:(s?nj:j-1));
    if(!to?.good)continue;
    const q=v?c.x+s*w:c.y+s*h,l=v?c.y:c.x,n=v?h:w;
    let support=0;
    for(let pos=0;pos<n;pos++)if(ink(v,q,l+pos)||ink(v,q+1,l+pos)||ink(v,q-1,l+pos))support++;
    if(support>n*.55)continue;
    const room=areas.find(a=>a.list===to.group);
    if(room){
     for(const b of c.group){b.group=room.list;b.good=true;room.list.push(b)}
     room.total+=w*h;break;
    }
   }
  }
  // A long run of closely spaced, repeated strokes suggests a common stairwell.
  function stairs({x,y,w,h}){
   if(Math.min(w,h)<1.6*m)return false;
   for(const v of [0,1]){
    const start=(v?y:x)+.15*m,n=(v?h:w)-.3*m;
    let last=-Infinity,count=0;
    for(let q=Math.ceil((v?x:y)+.12*m);q<(v?x+w:y+h)-.12*m;q++){
     let inked=0;
     for(let k=0;k<n;k++)if(ink(v,q,start+k)||ink(v,q+1,start+k))inked++;
     if(inked<n*.54||q-last<.1*m)continue;
     count=q-last<.42*m?count+1:1;
     if(count>=6)return true;
     last=q;
    }
   }
   return false;
  }
  const rooms=[],pt=(x,y)=>R.pt(x*f.w/W,y*f.h/T);
  for(const a of areas){
   if(stairs(a)){for(const c of a.list)c.good=false;continue}
   // Find the largest rectangle within an irregular room.
   let remaining=new Set(a.list);
   for(let pass=0;pass<2;pass++){
   let best={score:0};
   for(const c of remaining){
    let end=cols;
    for(let j=c.j;j<rows&&remaining.has(get(c.i,j));j++){
     let i=c.i+1;
     while(i<end&&remaining.has(get(i,j)))i++;
     end=Math.min(i,end);
     const score=(X[end]-c.x)*(Y[j+1]-c.y);
     if(score>best.score)best={score,c,i:end,j:j+1};
    }
   }
   if(!best.c||pass&&best.score<Math.max(.24*a.total,5*m*m))break;
   const {c,i,j}=best,origin=pt(c.x,c.y),to=pt(X[i],Y[j]);
   rooms.push({...origin,w:to.x-origin.x,h:to.y-origin.y,name:'区域 '+(rooms.length+1),weight:1});
   if(best.score>=.75*a.total)break;
   for(let u=c.i;u<i;u++)for(let v=c.j;v<j;v++)remaining.delete(get(u,v));
   }
  }
  if(rooms.length<2||rooms.length>H.limits.rooms)return null;
  const rim=[],inside=[];
  for(const b of barriers){
   const {v,q,l,r}=b,i=X.indexOf(v?q:l),j=Y.indexOf(v?l:q),a=get(i,j),c=get(i-v,j-1+v);
   if(!a?.good&&!c?.good)continue;
   if(a?.good&&c?.good){
    if(a.group!==c.group)inside.push(b);
   }else{
    const A=[X[i],Y[j]],B=[X[i+1-v],Y[j+v]];
    rim.push((a?.good?!v:v)?[A,B]:[B,A]);
   }
  }
  const outline=[];
  let [a,b]=rim.pop()||[];
  if(!b)return null;
  outline.push(pt(...a));
  while(rim.length){
   const i=rim.findIndex(([p])=>p[0]===b[0]&&p[1]===b[1]);
   if(i<0)return null;
   const [[,c]]=rim.splice(i,1);
   if((a[0]===b[0])!==(c[0]===b[0]))outline.push(pt(...b));
   a=b;b=c;
  }
  if(outline.length<3)return null;
  if(R.project(outline[0],outline.at(-1),outline[1]).d<1e-6)outline.shift();
  if(!R.polygonOK(outline)||R.area(outline)<f.w*f.h*.25)return null;
  const segments=[];
  for(const p of inside.sort((a,b)=>a.l-b.l)){
   const last=segments.find(t=>t.v===p.v&&t.q===p.q&&t.r===p.l);
   if(last)last.r=p.r;else segments.push({...p});
  }
  // Fit a quarter-circle against the actual ink on both possible swing sides.
  function swing(v,q,l,r){
   const hits=[];
   const tol=Math.max(1,Math.round(.03*m));
   function near(a,b){
    for(let j=-tol;j<=tol;j++)for(let k=-tol;k<=tol;k++)if(ink(v,a+j,b+k))return true;
    return false;
   }
   const jump=Math.max(1,Math.round(m*.023));
   for(let k=Math.ceil(l);k<=r;k+=jump)for(const s of [-1,1]){
    let stem=0;
    for(let j=1;j<=9;j++)if(near(q+s*m*(.07+j*.052),k))stem++;
    if(stem<8)continue;
    for(const d of [-1,1])for(let radius=.61*m;radius<=1.1*m;radius+=jump){
     if(k+d*radius<l-.14*m||k+d*radius>r+.14*m)continue;
     let score=0;
     for(let j=1;j<=14;j++){
      const angle=j*Math.PI/30;
      if(near(q+s*radius*Math.cos(angle),k+d*radius*Math.sin(angle)))score++;
     }
     if(score<11)continue;
     let leaf=0;
     for(let j=1;j<10;j++)if(ink(v,q+s*radius*j/10,k))leaf++;
     if(leaf<4)continue;
     const along=k+d*radius*Math.SQRT1_2,across=q+s*radius*Math.SQRT1_2;
     const arc=v?R.pt(across,along):R.pt(along,across);
     hits.push({l:Math.max(l,Math.min(k,k+d*radius)),r:Math.min(r,Math.max(k,k+d*radius)),kind:'door',arc,score:score+leaf*.4});
    }
   }
   return hits;
  }
  // Search the whole window bay, bridging thin mullions but never
  // crossing a column. At a low dpi three frame lines often blur together.
  function windows(v,q,l,r,doors){
   const bays=[];
   let start=-1,prev=-1,frames=0,column=0;
   function flush(){
    if(start>=0&&prev-start>.94*m&&frames>.24*(prev-start))bays.push({l:start,r:prev,kind:'window',score:5});
    start=prev=-1;frames=0;
   }
   for(let k=Math.ceil(l);k<=r;k++){
    let first=Infinity,last=-Infinity,runs=0,dark=0,bold=0,n=0;
    for(let u=Math.ceil(q-.16*m);u<=q+.16*m;u++){
     const x=v?u:k,y=v?k:u;
     if(x<0||y<0||x>=W||y>=T)continue;
     const tone=grey[y*W+x];
     dark=tone<Math.min(106,cut*.69)?dark+1:0;
     bold=Math.max(bold,dark);
     if(tone>=Math.min(225,cut+68))continue;
     if(last<u-1)runs++;
     first=Math.min(first,u);last=u;n++;
    }
    column=bold>.095*m?column+1:0;
    if(column>.06*m||start>=0&&k-prev>.16*m)flush();
    if(doors.some(g=>g.l<=k+.025*m&&g.r>=k-.025*m)){flush();continue}
    if(column||last-first<.052*m||last-first>.295*m)continue;
    if(start<0)start=k;
    prev=k;
    if(runs>=3||m<70&&n>=.104*m&&last-first<.17*m&&bold<.065*m)frames++;
   }
   flush();return bays;
  }
  function openings({v,q,l,r},outside){
   const hits=swing(v,q,l,r).filter(g=>{
    if(!outside)return g.score>=15.4;
    if(g.r-g.l<.72*m)return false;
    let support=0,solid=0;
    for(let x=g.l;x<=g.r;x++){
     let first=Infinity,last=-Infinity,run=0,thick=0;
     for(let u=Math.ceil(q-.12*m);u<q+.12*m;u++){
      if(ink(v,u,x)){first=Math.min(first,u);last=u;thick=Math.max(thick,++run)}
      else run=0;
     }
     // A swing cannot cut through a solid pier.
     solid=thick>.112*m?solid+1:0;
     if(solid>.16*m)return false;
     if(last-first<.04*m||(last-first<.07*m&&ink(v,first+1,x)))support++;
    }
    return support>.42*(g.r-g.l);
   }),out=[];

   if(!outside){
    let start=-1,prev=-1;
    for(let k=Math.ceil(l);k<=r+1;k++){
     let first=1e6,last=-1;
     for(let a=Math.ceil(q-.133*m);a<=q+.133*m;a++)if(ink(v,a,k)){
      first=Math.min(first,a);last=Math.max(last,a);
     }
     if(k<=r&&last-first<.045*m){
      if(start<0)start=k;
      prev=k;
     }else if(start>=0&&(k>r||k-prev>.08*m)){
      const length=(prev-start)/m;
      if(length>=.58&&length<=1.15)hits.push({l:start,r:prev,kind:'open',score:4});
      start=-1;
     }
    }
   }
   if(outside)hits.push(...windows(v,q,l,r,hits));
   for(const g of hits.sort((a,b)=>b.score-a.score)){
    if(!out.some(w=>w.r+.012*m>=g.l&&w.l-.012*m<=g.r))out.push(g);
   }
   return out;
  }
  const walls=[],exterior=[],arcs=[];
  for(const s of segments.sort((a,b)=>(b.r-b.l)-(a.r-a.l))){
   const at=k=>s.v?pt(s.q,k):pt(k,s.q),a=at(s.l),b=at(s.r);
   if(!R.canWall({outline,walls},a,b))continue;
   const wall=H.wall(a,b,'brick',[],12);
   for(const g of openings(s,false)){
    const t=((g.l+g.r)/2-s.l)/(s.r-s.l),width=R.dist(at(g.l),at(g.r));
    const gap={kind:g.kind,t,width};
    const mid=R.mix(a,b,t);
    if(g.arc&&arcs.some(p=>R.dist(g.arc,p)<.18*m))continue;
    // Perpendicular door arcs can describe the same leaf twice. Two
    // genuinely clear openings may still be close around a corner.
    let blank=0;
    for(let k=g.l;k<g.r;k++)if(!ink(s.v,s.q,k)&&!ink(s.v,s.q+2,k)&&!ink(s.v,s.q-2,k))blank++;
    const separation=blank>(g.r-g.l)*.60?.58:.89;
    if(R.gapOK(wall,gap)&&!walls.some(w=>w.gaps.some(o=>R.dist(mid,R.mix(w.a,w.b,o.t))<separation*Math.max(width,o.width)))){
     wall.gaps.push(gap);if(g.arc)arcs.push(g.arc);
    }
   }
   walls.push(wall);
  }
  for(const {a,b} of R.edges(outline)){
   const v=a.x===b.x,q=v?a.x*W/f.w:a.y*T/f.h;
   const [l,r]=(v?[a.y*T/f.h,b.y*T/f.h]:[a.x*W/f.w,b.x*W/f.w]).sort((a,b)=>a-b);
   const at=k=>v?pt(q,k):pt(k,q);
   for(const g of openings({v,q,l,r},true))exterior.push({a:at(g.l),b:at(g.r),kind:g.kind});
  }
  return walls.length&&walls.length<=H.limits.walls?{outline,rooms,walls,exterior}:null;
 }
 return {detect};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=ScanPlan;
