'use strict';
// Scale-aware furniture symbols. Proposals are in image coordinates until
// the final pass. No internet, room-name inference or auto-furnishing.
const FurnitureReader=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry'):G,C=node?require('./catalog'):Catalog,H=node?require('./home'):Home;
 const {abs,min,max,round,floor}=Math;
 const limit=(x,low,high)=>max(low,min(x,high));
 const rectArea=r=>r.w*r.h;
 function overlap(a,b){
  return max(0,min(a.x+a.w,b.x+b.w)-max(a.x,b.x))*max(0,min(a.y+a.h,b.y+b.h)-max(a.y,b.y));
 }
 // Use signed brightness changes along each axis, rather than assuming all
 // furniture is black. Pool thin strokes before reducing the resolution.
 function raster(f,data,w,h){
  if(!Number.isInteger(w)||!Number.isInteger(h)||w*h>2048**2||min(w,h)<24||data?.length!==4*w*h)return null;
  const ppm=min(w/f.w,h/f.h,64,1080/max(f.w,f.h));
  if(!Number.isFinite(ppm)||ppm<17)return null;
  const W=round(f.w*ppm),T=round(f.h*ppm),N=W*T;
  const grey=new Uint8Array(w*h);
  let edgeCount=0,sharp=0,ink=0,white=0;
  for(let i=0,j=0;i<w*h;i++,j+=4){
   const v=(data[j]*2+data[j+1]*5+data[j+2])>>3;
   grey[i]=255-round((255-v)*data[j+3]/255);
   if(grey[i]<140)ink++;
   if(grey[i]>249)white++;
   if(i%w){
    const diff=abs(grey[i]-grey[i-1]);
    if(diff>=15)edgeCount++;
    if(diff>=85)sharp++;
   }
  }
  const vertical=new Uint8Array(N),horizontal=new Uint8Array(N),lum=new Uint8Array(N);
  const xs=Int32Array.from({length:w},(_,i)=>floor(i*W/w));
  for(let y=1;y<h;y++){
   const row=floor(y*T/h)*W;
   for(let x=1,j=y*w+1;x<w;x++,j++){
    const k=row+xs[x],a=grey[j],u=abs(a-grey[j-1]),v=abs(a-grey[j-w]);
    if(u>vertical[k])vertical[k]=u;
    if(v>horizontal[k])horizontal[k]=v;
    lum[k]=a;
   }
  }
  // Upscaled brochures contain broad, soft strokes. Densely hatched
  // monochrome scans need stronger transitions to suppress grid lines.
  const blurred=edgeCount>.01*w*h&&sharp<edgeCount*.065;
  const printed=white>.58*w*h&&ink>.07*w*h&&w/f.w>=95;
  const threshold=blurred?9:printed?25:15;
  return {W,T,ppm,vertical,horizontal,lum,threshold};
 }
 // A run includes short gaps at sketch intersections. Keep just one centre
 // for the two edges of a thin stroke, and a prefix sum for testing its caps.
 function axis(img,transposed){
  const {W,T,ppm}=img,u=transposed?T:W,v=transposed?W:T;
  const pixels=transposed?img.vertical:img.horizontal;
  const stride=u+1,integral=new Uint32Array(stride*v),runs=[];
  const gap=max(1,round(ppm*.065)),minimum=max(7,round(ppm*.38));
  for(let y=1;y<v-1;y++){
   const offset=y*stride;
   let l=-1,last=-1,count=0,total=0;
   function push(){
    const len=last-l+1;
    if(l>=0&&len>=minimum&&count>=len*.67){
     let covered=false;
     for(let j=runs.length-1;j>=0&&runs[j].p+2>=y;j--){
      const a=runs[j];
      if(min(last,a.r)-max(l,a.l)>.8*min(a.r-a.l,last-l)){
       if(count>a.count){a.l=l;a.r=last;a.count=count}
       covered=true;break;
      }
     }
     if(!covered)runs.push({p:y,l,r:last,count});
    }
    l=-1;count=0;
   }
   for(let x=0;x<u;x++){
    const j=transposed?x*W+y:y*W+x,d=transposed?1:W;
    const edge=pixels[j],local=max(edge,pixels[j-d],pixels[j+d]);
    integral[offset+x+1]=total+=local>=img.threshold?1:0;
    if(edge>=img.threshold){
     if(l<0)l=x;
     last=x;count++;
    }else if(l>=0&&x-last>gap)push();
   }
   if(l>=0)push();
  }
  function line(y,l,r){
   if(y<=0||y>=v-1||l>=r)return 0;
   const a=max(0,l),b=min(u,r),i=y*stride;
   return b>a?(integral[i+b]-integral[i+a])/(r-l):0;
  }
  return {u,v,runs,line};
 }
 // Assemble opposing segments with orthogonal end caps. A furniture edge
 // can continue into a nightstand or merge with a wall, so allow a long run.
 function boxes(img){
  const {ppm}=img,h=axis(img,false),v=axis(img,true);
  if(h.runs.length+v.runs.length>4000)return [];
  const found=new Map();
  let budget=36000;
  function pairs(A,B,swap){
   const {runs}=A,tol=round(ppm*.10),bin=max(2,round(ppm*.065));
   for(let i=0;i<runs.length;i++)for(let j=i+1;j<runs.length;j++){
    const a=runs[i],b=runs[j],d=b.p-a.p,D=d/ppm;
    if(D>3.65)break;
    if(D<(img.threshold<15?.28:.37))continue;
    const left=max(a.l,b.l),right=min(a.r,b.r),shared=right-left;
    if(shared<ppm*(D<1.04?.84:.29))continue;
    if(--budget<0)return;
    const ends=[];
    const pad=round(d*.08),low=max(1,left-round(ppm*.5)),high=min(A.u-2,right+round(ppm*.5));
    for(let x=low;x<=high;x++){
     const z=B.line(x,a.p+pad,b.p-pad);
     if(z<.54)continue;
     const prev=ends.at(-1);
     if(prev&&x-prev.x<=bin){if(z>prev.z)Object.assign(prev,{x,z})}
     else ends.push({x,z});
    }
    if(ends.length>50)continue;
    for(let m=0;m<ends.length;m++)for(let n=m+1;n<ends.length;n++){
     const l=ends[m].x,r=ends[n].x,len=r-l;
     const L=max(d,len)/ppm,S=min(d,len)/ppm;
     if(L>3.65)break;
     if(S<(img.threshold<15?.28:.37)||L<.95||S>2.18||S>1.22&&(L<1.53||L>2.52))continue;
     if(min(r,right)-max(l,left)<.53*len)continue;
     const edge=A.line(a.p,l,r),other=A.line(b.p,l,r);
     if(min(edge,other)<.53)continue;
     const complete=(edge+other+ends[m].z+ends[n].z)*.25;
     if(complete<.73)continue;
     const align=(p,x)=>abs(p-x)<=tol?1:0;
     const stops=align(l,a.l)+align(l,b.l)+align(r,a.r)+align(r,b.r);
     const x=swap?a.p:l,y=swap?l:a.p,w=swap?d:len,t=swap?len:d;
     const key=[x,y,x+w,y+t].map(a=>round(a/bin)).join(',');
     const stop2=(p,l,r)=>Number(B.line(p,l-tol*2,l-2)<.45)+Number(B.line(p,r+2,r+tol*2)<.45);
     const quality=complete+.035*stops+.033*(stop2(l,a.p,b.p)+stop2(r,a.p,b.p));
     if(!found.has(key)||quality>found.get(key).quality)found.set(key,{x,y,w,h:t,quality});
     if(found.size>24000)return;
    }
   }
  }
  pairs(h,v,false);pairs(v,h,true);
  return [...found.values()].sort((a,b)=>b.quality-a.quality).slice(0,3800).map(r=>({r,A:r.w>=r.h?h:v,B:r.w>=r.h?v:h}));
 }
 // Constant time rectangle statistics, even when the image has many layers
 // of overlapping symbols. The other two integral images are line profiles.
 function statistics(img){
  const {W,T,lum,vertical,horizontal}=img;
  const stride=W+1;
  function integral(value){
   const sum=new Uint32Array(stride*(T+1));
   for(let y=0;y<T;y++){
    let a=0;
    for(let x=0;x<W;x++){
     const i=y*stride+x+1;
     sum[i+stride]=sum[i]+(a+=value(y*W+x));
    }
   }
   return (x,y,w,h)=>{
    const l=max(0,x),t=max(0,y),r=min(W,x+w),b=min(T,y+h);
    if(l>=r||t>=b)return 0;
    return (sum[b*stride+r]-sum[t*stride+r]-sum[b*stride+l]+sum[t*stride+l])/((r-l)*(b-t));
   };
  }
  img.light=integral(i=>lum[i]);
  img.dark=integral(i=>lum[i]<130?1:0);
  img.ink=integral(i=>max(vertical[i],horizontal[i])>=img.threshold?1:0);
 }
 function proposals(f,data,w,h,img=raster(f,data,w,h)){
  if(!img)return [];
  const candidates=boxes(img);if(!candidates.length)return [];
  statistics(img);
  return candidates.map(({r,A,B})=>{
   const shape={x:r.x*f.w/img.W,y:r.y*f.h/img.T,w:r.w*f.w/img.W,h:r.h*f.h/img.T};
   return {shape,...features(img,r,A,B)};
  });
 }
 // Canonical X is the long side. Test both ends (pillows and armrests)
 // and both sides (backrest) so the same features apply after rotation.
 function features(img,r,A,B){
  const {ppm}=img,sw=r.w<r.h,x=sw?r.y:r.x,y=sw?r.x:r.y;
  const L=max(r.w,r.h),D=min(r.w,r.h),l=L/ppm,d=D/ppm;
  const pad=max(2,round(.065*ppm)),base=max(2,round(.24*ppm));
  const at=(fn,i,j,u,v)=>sw?fn(y+j,x+i,v,u):fn(x+i,y+j,u,v);
  const inside=fn=>at(fn,pad,pad,L-2*pad,D-2*pad);
  const light=inside(img.light),dark=inside(img.dark),ink=inside(img.ink);
  const surround=fn=>(at(fn,-base,0,base,D)+at(fn,L,0,base,D)+at(fn,0,-base,L,base)+at(fn,0,D,L,base))*.25;
  function border(a,b,c,n){
   const i=a.line(b,c,c+n),j=a.line(b,c-base,c-pad),k=a.line(b,c+n+pad,c+n+base);
   return [i,j+k];
  }
  const e=[border(A,y,x,L),border(A,y+D,x,L),border(B,x,y,D),border(B,x+L,y,D)];
  const coverage=e.map(t=>t[0]),tails=e.map(t=>t[1]);
  const depth=round(.29*L),inset=min(round(D*.22),base);
  const end=i=>at(img.ink,i,pad,depth,D-pad*2),head=end(pad),foot=end(L-depth-pad);
  const side=j=>at(img.ink,pad,j,L-pad*2,inset),top=side(pad),bottom=side(D-inset-pad);
  // Look for two bedside tables, including ones joined to the wall.
  const night=i=>min(at(img.ink,i,-base,base*2,base),at(img.ink,i,D,base*2,base));
  const left=night(0),right=night(L-base*2);
  function profile(a,b,c,n,m){
   let peaks=0,last=-Infinity,peak=0,near=0,far=0,middle=0,total=0,run=0,span=0,first=-1;
   for(let j=pad;j<=n-pad;j++){
    const z=a.line(b+j,c+pad,c+m-pad);
    peak=max(peak,z);total+=z;
    if(j<=.23*n)near=max(near,z);
    if(j>=.77*n)far=max(far,z);
    if(abs(j-.5*n)<=.115*n)middle=max(middle,z);
    if(z>.6){
     if(j-last>=pad)peaks++;
     last=j;run++;
     if(first===-1)first=j;
     span=j-first;
    }
   }
   return {peak,near,far,middle,peaks,total:total/(n-2*pad+1),run:run/n,span:span/n};
  }
  const a=profile(B,x,y,L,D),b=profile(A,y,x,D,L);
  const direction=head+left*.15>=foot+right*.15?(sw?0:270):(sw?180:90);
  const back=top>=bottom?(sw?270:0):(sw?90:180);
  // Feature order is shared with the compact tree evaluator.
  const vector=[
   l,d,l/d,abs(l-2),abs(d-.58),abs(d-.85),abs(d-1.55),
   r.quality,min(...coverage),coverage[0]+coverage[1],coverage[2]+coverage[3],
   tails[0]+tails[1],tails[2]+tails[3],min(...tails),max(...tails),
   light,dark,ink,light-surround(img.light),ink-surround(img.ink),
   max(head,foot),min(head,foot),abs(head-foot),min(top,bottom),max(top,bottom),abs(top-bottom),
   max(left,right),min(left,right),
   ...[a,b].flatMap(p=>[p.peak,min(p.near,p.far),max(p.near,p.far),p.middle,p.peaks,p.total,p.run,p.span])
  ];
  return {vector,direction,back};
 }
 const model=node?require('./furniture-model'):FurnitureModel;
 function evaluate(trees,vector){
  let value=-3;
  for(let tree of trees){
   while(typeof tree!=='number')tree=vector[tree[0]]<tree[1]?tree[2]:tree[3];
   value+=tree;
  }
  return 1/(1+Math.exp(-value));
 }
 function crosses(r,wall){
  // Ignore a small amount of drafting overlap where a cabinet abuts a wall.
  const margin=min(.14,r.w*.22,r.h*.22);
  const inner={x:r.x+margin,y:r.y+margin,w:r.w-2*margin,h:r.h-2*margin};
  return R.inRect(wall.a,inner)||R.inRect(wall.b,inner)||
   R.edges(R.rectPoly(inner)).some(e=>R.intersects(e.a,e.b,wall.a,wall.b));
 }
 // Look across the sofa for a shallow cabinet with an inset screen.
 // Work along the seating axis, independently of the sofa's orientation.
 function consoleAcross(img,sofa,A,B,f,items){
  const sw=sofa.h>sofa.w,ppm=img.ppm;
  const tx=round(((sw?sofa.y:sofa.x)+max(sofa.w,sofa.h)/2)*ppm);
  const py=round(((sw?sofa.x:sofa.y)+min(sofa.w,sofa.h)/2)*ppm);
  const unit=x=>round(x*ppm),seat=max(sofa.w,sofa.h);
  const lines=[],out=[];
  for(let y=max(1,py-unit(4.7));y<=min(A.v-2,py+unit(4.7));y++){
   if(abs(y-py)<unit(.93))continue;
   const z=A.line(y,tx-unit(.46),tx+unit(.46));
   if(z>=.8)lines.push(y);
  }
  if(lines.length>185)return out;
  for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
   const y=lines[i],b=lines[j],D=(b-y)/ppm;
   if(D<.235)continue;
   if(D>.58)break;
   const dist=abs((b+y)/2-py)/ppm;
   if(dist<1.13)continue;
   const ends=[];
   for(let x=max(1,tx-unit(1.55));x<=min(A.u-2,tx+unit(1.55));x++){
    if(abs(x-tx)<unit(.38))continue;
    const cap=B.line(x,y+1,b-1);
    if(cap<.75)continue;
    const prev=ends.at(-1);
    if(prev&&x-prev.last<=2){
     prev.last=x;if(cap>prev.cap){prev.x=x;prev.cap=cap}
    }else ends.push({x,cap,last:x});
   }
   if(ends.length>18)continue;
   for(const left of ends)for(const right of ends){
    const x=left.x,r=right.x,L=(r-x)/ppm,offset=abs((r+x)/2-tx)/ppm;
    if(L<max(1.10,.48*seat)||L>min(2.65,seat*1.34)||offset>.39)continue;
    const e1=A.line(y,x+1,r-1),e2=A.line(b,x+1,r-1);
    if(min(e1,e2)<.78)continue;
    // Screen ink stops before the corners. An empty coffee table, long
    // through-wall, or uniformly hatched cupboard should not pass.
    const inset=round((r-x)*.22),pad=unit(.055);
    let centre=0,count=0;
    for(let t=y+round((b-y)*.23);t<=b-round((b-y)*.23);t++){
     const core=A.line(t,x+inset,r-inset);
     const side=(A.line(t,x+pad,x+inset-pad)+A.line(t,r-inset+pad,r-pad))*.5;
     if(core>.65&&side<.52)count++;
     centre=max(centre,core-side);
    }
    if(count<2||centre<.54)continue;
    const score=centre+.035*min(count,7)+.4*(left.cap+right.cap+e1+e2)-offset-.55*abs(D-.405)-.28*abs(L-seat*.85);
    if(score<2.19||out.length>=400)continue;
    const u=img.W/f.w,v=img.T/f.h;
    const item=C.make('tv',(sw?y:x)/u,(sw?x:y)/v,{name:'疑似电视柜',w:(sw?b-y:r-x)/u,h:(sw?r-x:b-y)/v,angle:sw?(py>y?270:90):(py>y?0:180)});
    if(items.some(t=>overlap(t,item)>.16*min(rectArea(t),rectArea(item))))continue;
    out.push({item,score});
   }
  }
  return out.sort((a,b)=>b.score-a.score);
 }
 // Estimate a centred display from the longest interior stroke that
 // terminates on both ends. Ignore the cabinet contour and pixel noise.
 function displayRatio(img,r){
  const {W,ppm}=img,sw=r.w<r.h;
  const x=round((sw?r.y:r.x)*ppm),y=round((sw?r.x:r.y)*ppm);
  const length=round(max(r.w,r.h)*ppm),depth=round(min(r.w,r.h)*ppm);
  const px=sw?img.vertical:img.horizontal;
  let best=0;
  for(let j=round(depth*.3);j<=depth*.7;j++){
   let start=-1,last=-1,hits=0;
   function close(){
    const span=last-start+1;
    if(start>.055*length&&last<length*.945&&hits>span*.65&&
     start<length*.37&&last>length*.63)best=max(best,span);
   }
   for(let i=0;i<length;i++){
    const offset=sw?(i+x)*W+y+j:(j+y)*W+x+i;
    if(px[offset]<img.threshold)continue;
    if(i-last>max(3,round(ppm*.09))){close();start=-1;hits=0}
    if(start<0)start=i;
    last=i;hits++;
   }
   if(start>=0)close();
  }
  return best?limit(best/length,.52,.95):.76;
 }
 // The first edge above threshold can be several pixels outside a
 // blurred cabinet. Centre both end caps on the original dark ink before
 // estimating the usable space. A flush wall may hide one cap entirely.
 function refineCaps(item,f,data,w,h){
  const sw=item.w<item.h,k=sw?'y':'x',L=sw?'h':'w';
  const scale=sw?h/f.h:w/f.w,across=sw?w/f.w:h/f.h;
  const a=sw?item.x:item.y,b=sw?item.w:item.h;
  const inner=round((a+.2*b)*across),outer=round((a+.8*b)*across);
  function centre(m){
   const p=round(m*scale),rad=max(3,round(.065*scale));
   if(p<rad||p+rad>=(sw?h:w))return m;
   const values=[];
   for(let x=p-rad;x<=p+rad;x++){
    let n=0;
    for(let j=inner;j<=outer;j++){
     const i=((sw?x:j)*w+(sw?j:x))*4;
     n+=255-(255-data[i+1])*data[i+3]/255;
    }
    values.push(n/(outer-inner+1));
   }
   const dark=min(...values),light=min(values[0],values.at(-1));
   if(light-dark<15)return m;
   const i=values.indexOf(dark),t=dark+.45*(light-dark);
   let left=i,right=i;
   while(left>0&&values[left-1]<t)left--;
   while(right+1<values.length&&values[right+1]<t)right++;
   return (p-rad+(left+right+1)/2)/scale;
  }
  const lo=centre(item[k]),hi=centre(item[k]+item[L]);
  return {...item,[k]:lo,[L]:hi-lo};
 }
 function detect(f,data,w,h){
  const current=f.items||[],capacity=min(36,H.limits.items-current.length);
  if(capacity<=0)return [];
  const img=raster(f,data,w,h),queue=[];
  for(const {shape:s,vector:v,direction,back} of proposals(f,data,w,h,img)){
   const [l,d]=v,eligible=[l>=1.6&&l<=2.32&&d>=.88&&d<=2.12,
    l>=1.12&&d>=.58&&d<=1.22,d>=.28&&d<=.8];
   const scores=model.map((trees,i)=>eligible[i]?evaluate(trees,v):0);
   // A folded cover and pillow bank often leave cross-lines at BOTH
   // ends and the centre while one long edge disappears into the bedding.
   const folded=v[29]>.78&&v[31]>.91&&v[35]>.74&&v[11]<.48&&v[20]>.21&&v[10]>1.86;
   if(folded&&scores[0]>.6&&abs(l-2)<.24)scores[0]=max(scores[0],.92);
   // In a clean floor plan a row of hangers may be only a few pixels
   // wide, yet distinct on both sides of the central rail.
   if(scores[2]>.5&&d>=.39&&d<=.7&&v[8]>.87&&v[32]>=8&&v[35]>.75&&v[39]>.75&&v[29]>.78)
    scores[2]=max(.92,scores[2]);
   if(scores[2]>.85&&d<=.65&&v[8]>.94&&v[32]>=3&&v[29]>.85&&v[39]>.85)
    scores[2]=max(.9,scores[2]);
   const score=max(...scores);
   // A rank, not an instrument-calibrated probability. Keep uncertain
   // symbols out of both placement constraints and path losses by default.
   if(score<.81)continue;
   const k=scores.indexOf(score);
   const kind=[d<1.33?'single':'bed','sofa','closet'][k];
   const angle=k===0?direction:k===1?back:s.w>=s.h?0:90;
   const item=C.make(kind,s.x,s.y,{w:s.w,h:s.h,angle});
   // A bed typically presents a continuous long side on each edge.
   // Broken room boundaries, in particular balcony outlines, can otherwise
   // look like a bed with a pillow drawn in a corner.
   // Dashed bedding outlines are often interrupted, with a dense
   // pillow strip at one end and otherwise sparse linework.
   const dashed=v[11]<.75&&v[22]>.18&&v[28]>.85&&v[9]>1.46&&score>.96;
   if(k===0&&!folded&&!dashed&&(v[9]<1.86||v[10]<1.76||v[8]<.77))continue;
   const roomLike=k===0&&(l<1.72||(l>2.26&&!dashed)||v[12]>2&&v[35]<.5&&v[36]>.9||
    v[11]>1.8&&v[35]<.4&&v[25]>.15&&v[15]>230)||
    k===1&&(v[7]<1.08&&v[11]+v[12]>2.8);
   // A wardrobe with a clear rail and repeated hangers is more specific
   // than a large room-shaped candidate enclosing that same wardrobe.
   const rail=k===2&&v[32]>=4&&v[35]>.65&&v[39]>.7;
   const rank=score+.09*(v[7]-1)+.055*(v[8]-.9)+(rail?.045:0)-(k===0?.04*abs(l-2):0);
   queue.push({item,score,rank,likely:!roomLike&&score>=(k===2?.88:.91)});
  }
  const picked=[];
  const clashes=(a,b)=>overlap(a,b)>.38*min(rectArea(a),rectArea(b));
  for(const q of queue.sort((a,b)=>b.rank-a.rank)){
   const r=q.item;
   if(current.some(t=>clashes(r,t))||picked.some(t=>clashes(r,t.item)))continue;
   if(!R.inBox(f.outline,r)||(f.walls||[]).some(w=>crosses(r,w)))continue;
   picked.push({item:q.item,likely:q.likely,score:q.score});
   if(picked.length>=capacity)break;
  }
  // One cabinet per sofa. Its presence and free space must be verified
  // during the same review as the other furniture, including on rescans.
  const items=current.concat(picked.filter(t=>t.likely).map(t=>t.item));
  const sofas=items.filter(t=>t.kind==='sofa').concat(picked.filter(t=>t.item.kind==='sofa'&&
   !t.likely&&t.score>.91).map(t=>t.item)).slice(0,6);
  if(sofas.length&&img&&picked.length<capacity){
   const hAxis=axis(img,false),vAxis=axis(img,true);
   for(const sofa of sofas){
    const sw=sofa.h>sofa.w;
    const options=consoleAcross(img,sofa,sw?vAxis:hAxis,sw?hAxis:vAxis,f,items);
    const mid=r=>({x:r.x+r.w/2,y:r.y+r.h/2});
    // A wall at the rear of the console corroborates a weaker dashed
    // symbol. Refuse the pairing if a partition lies between the two.
    const backed=r=>(f.walls||[]).some(w=>{
     if((r.w>r.h)!==(abs(w.b.x-w.a.x)>abs(w.b.y-w.a.y)))return false;
     const q=R.project(mid(r),w.a,w.b);
     return q.d<=min(r.w,r.h)/2+.22&&R.dist(mid(sofa),q)>R.dist(mid(sofa),mid(r));
    });
    const pair=options.find(({item:r,score})=>(score>=2.36||backed(r))&&R.inBox(f.outline,r)&&
     !(f.walls||[]).some(w=>crosses(r,w)||R.intersects(mid(sofa),mid(r),w.a,w.b)));
    if(!pair)continue;
    const refined=refineCaps(pair.item,f,data,w,h);
    const item=R.inBox(f.outline,refined)&&!(f.walls||[]).some(w=>crosses(refined,w))&&
     !items.some(t=>overlap(t,refined)>.16*min(rectArea(t),rectArea(refined)))?refined:pair.item;
    if(picked.some(o=>clashes(o.item,item)))continue;
    const seat=picked.find(t=>t.item===sofa);
    if(seat&&!seat.likely){seat.likely=true;items.push(sofa)}
    item.screenRatio=displayRatio(img,item);
    items.push(item);
    picked.push({item,likely:true,score:min(1,pair.score/2.8)});
    if(picked.length>=capacity)break;
   }
  }
  return picked;
 }
 return {detect,proposals,crosses};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FurnitureReader;
