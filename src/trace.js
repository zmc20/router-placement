'use strict';
// Extract long, dark, axis-aligned strips as a reviewable first draft. No network or OCR.
const Tracing=(()=>{
 const R=typeof module!=='undefined'&&module.exports?require('./geometry.js'):G;
 const P=typeof module!=='undefined'&&module.exports?require('./home.js'):Home;
 const span=t=>(t.r-t.l+1)*t.unit;
 const center=t=>(t.start+t.end+1)*t.pitch/2;
 // Pair a double-line CAD outline only with matching endpoints, a unique
 // partner and a perpendicular pair of similar spacing at a junction.
 // A lone dimension marker or repeated hatching is ambiguous, so leave it out.
 function pairEdges(strips){
  const thin=strips.filter(t=>t.pitch<=.045&&t.n*t.pitch<=.073&&span(t)>=1.25);
  if(thin.length>P.limits.walls*12)return strips;
  const match=new Int32Array(thin.length).fill(-1);
  const register=(i,j)=>{match[i]=match[i]===-1?j:-2};
  for(let i=0;i<thin.length;i++){
   const a=thin[i];
   for(let j=i+1;j<thin.length;j++){
    const b=thin[j];
    if(a.vert!==b.vert||(b.start-a.start)*a.pitch>.32)break;
    const spacing=center(b)-center(a);
    if(spacing<.09||spacing>.29||(b.start-a.end-1)*a.pitch<.04)continue;
    if(Math.max(Math.abs(a.l-b.l),Math.abs(a.r-b.r))*a.unit>.18)continue;
    if(Math.abs(a.n-b.n)*a.pitch>.035)continue;
    register(i,j);register(j,i);
   }
  }
  const pairs=[];
  for(let i=0;i<thin.length;i++){
   const j=match[i];
   if(j<=i||match[j]!==i)continue;
   const a=thin[i],b=thin[j],l=(a.l+b.l)/2,r=(a.r+b.r)/2;
   pairs.push({a,b,l,r,q:(center(a)+center(b))/2,gap:center(b)-center(a)});
  }
  // A dense array of thin pairs is more likely hatching or a table.
  if(pairs.length>P.limits.walls*2)return strips;
  const used=new Set(),extra=[];
  const reaches=(pair,q)=>q>=pair.l*pair.a.unit-.2&&q<=(pair.r+1)*pair.a.unit+.2;
  for(const p of pairs){
   const {a,b,l,r}=p;
   if(!pairs.some(v=>v.a.vert!==a.vert&&Math.abs(p.gap-v.gap)<.04&&reaches(v,p.q)&&reaches(p,v.q)))continue;
   used.add(a);used.add(b);
   extra.push({...a,l,r,end:b.end,n:b.end-a.start+1});
  }
  return extra.length?strips.filter(t=>!used.has(t)).concat(extra):strips;
 }
 // Estimate common wall width from long substantial strokes. This rejects
 // fine furniture and ruler marks while retaining uniformly thin plans.
 function minWidth(strips){
  const strong=strips.filter(t=>t.n>=2&&t.n*t.pitch>=.06&&t.n*t.pitch<=.4&&span(t)>=2.4);
  if(strong.length<2)return .035;
  strong.sort((a,b)=>a.n*a.pitch-b.n*b.pitch);
  let weight=strong.reduce((n,t)=>n+span(t),0)/2;
  // Keep 40% of the length-weighted median, capped for thin partitions.
  for(const t of strong){
   weight-=span(t);
   if(weight<=0)return R.clamp(t.n*t.pitch*.4,.035,.07);
  }
  return .035;
 }
 function propose(s,rgba,width,height,cut=128){
  if(s.walls.length>=P.limits.walls)return [];
  const mask=new Uint8Array(width*height);
  for(let i=0;i<mask.length;i++){
   const a=rgba[i*4+3]/255;
   mask[i]=(rgba[i*4]*.25+rgba[i*4+1]*.6+rgba[i*4+2]*.15)*a+255*(1-a)<cut?1:0;
  }
  // Bridge at most 10 cm of missing ink. Requiring a dense run prevents
  // periodic dimension marks from becoming walls. Door-sized gaps remain.
  const strips=[],short=[];
  for(const vert of [false,true]){
   const across=vert?height:width,rows=vert?width:height,unit=(vert?s.h:s.w)/across,pitch=(vert?s.w:s.h)/rows;
   const minLen=Math.max(12,Math.min(1.2/unit,.19*across)),gap=Math.floor(.1/unit);
   let last=[];
   for(let i=0;i<rows;i++){
    let active=[],l=-1,r=-1,ink=0;
    const push=()=>{
     if(l<0||ink<.84*(r-l+1))return;
     const stub=r-l<minLen;
     if(stub&&(r-l<8||(r-l+1)*unit<.45))return;
     const prev=last.find(t=>t.stub===stub&&Math.min(t.r,r)-Math.max(t.l,l)>.74*Math.max(r-l,t.r-t.l));
     if(prev){
      prev.n++;prev.end=i;prev.r+=(r-prev.r)/prev.n;prev.l+=(l-prev.l)/prev.n;
      active.push(prev);
      if(stub&&prev.n===2&&short.length<2000)short.push(prev);
     }else {const block={l,r,start:i,end:i,n:1,vert,unit,pitch,stub};active.push(block);if(!stub)strips.push(block)}
    };
    for(let j=0;j<across;j++){
     if(mask[vert?j*width+i:i*width+j]){if(l<0){l=j;ink=0}r=j;ink++}
     else if(l>=0&&j-r>gap){push();l=-1}
    }
    push();last=active;
   }
  }
  const candidates=pairEdges(strips),minimum=minWidth(candidates),lines=[];
  function asPoint(v,q,vert){return vert?R.pt(q,v):R.pt(v,q)}
  for(const t of candidates.sort((a,b)=>(b.r-b.l)*b.n-(a.r-a.l)*a.n)){
   const {vert,unit,pitch}=t;
   const q=center(t),thick=t.n*pitch;
   if(t.n<2||thick<.035||thick>.59||q<.21||q>(vert?s.w:s.h)-.21)continue;
   const a=asPoint(t.l*unit,q,vert),b=asPoint((t.r+1)*unit,q,vert);
   if(thick<minimum){
    const fixed=[...R.edges(s.outline),...s.walls,...lines];
    const supported=p=>fixed.some(w=>R.project(p,w.a,w.b).d<.15);
    const attached=Number(supported(a))+Number(supported(b));
    if(attached<(span(t)>=1.8?1:2))continue;
   }
   if([...s.walls,...lines].some(w=>Math.abs(R.cross(a,b,w.a))/R.dist(a,b)<.18&&Math.abs(R.cross(a,b,w.b))/R.dist(a,b)<.18&&Math.abs(R.project(w.a,a,b).t-R.project(w.b,a,b).t)>.08))continue;
   if(q-thick/2<.08||q+thick/2>(vert?s.w:s.h)-.08)continue;
   if(R.canWall({...s,walls:[...s.walls,...lines]},a,b))lines.push(P.wall(a,b,'brick',[],R.clamp(Math.round(thick*100),6,40)));
   if(lines.length>=Math.min(100,P.limits.walls-s.walls.length))break;
  }
  // A short piece of masonry between two doorways can be shorter than the
  // furniture filter. Require ink, a crossing wall, and both matching jambs.
  const long=[...s.walls,...lines];
  const doorway=d=>d>=.65-1e-6&&d<=1.25+1e-6;
  for(const t of short){
   if(lines.length>=Math.min(100,P.limits.walls-s.walls.length))break;
   const q=center(t),thick=t.n*t.pitch,axis=t.vert?'y':'x',cross=t.vert?'x':'y';
   if(thick<Math.max(.07,minimum)||thick>.4||q<.21||q>(t.vert?s.w:s.h)-.21)continue;
   const begin=t.l*t.unit,end=(t.r+1)*t.unit;
   let before=false,after=false,junction=false;
   for(const w of long){
    if(Math.abs(w.a[cross]-q)<.06&&Math.abs(w.b[cross]-q)<.06&&Math.abs(w.cm/100-thick)<.055){
     before||=doorway(begin-Math.max(w.a[axis],w.b[axis]));
     after||=doorway(Math.min(w.a[axis],w.b[axis])-end);
    }else if(Math.abs(w.a[axis]-w.b[axis])<.06&&w.a[axis]>=begin&&w.a[axis]<=end&&
     Math.min(w.a[cross],w.b[cross])<=q+.06&&Math.max(w.a[cross],w.b[cross])>=q-.06)junction=true;
   }
   if(!before||!after||!junction)continue;
   const a=asPoint(begin,q,t.vert),b=asPoint(end,q,t.vert);
   if(R.canWall({...s,walls:[...s.walls,...lines]},a,b))lines.push(P.wall(a,b,'brick',[],Math.round(thick*100)));
  }
  const result=[];
  for(const t of lines){
   let {a,b}=t;
   for(let p of [a,b]){
    let best=.21,q=p;
    for(const w of [...R.edges(s.outline),...s.walls,...lines]){
     if(w===t)continue;
     const pr=R.project(p,w.a,w.b);
     if(pr.d<best){q=pr;best=pr.d}
    }
    if(a.x===b.x)p.y=q.y;else p.x=q.x;
   }
   if(R.canWall({...s,walls:[...s.walls,...result]},a,b))result.push(t);
  }
  return result;
 }
 return {propose};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Tracing;
