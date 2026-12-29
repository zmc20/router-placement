// Pure geometry and link budget. Coordinates are metres, signal powers dBm, losses dB.
'use strict';
const G=(()=>{
const bands=[2.4,5,6], FREQ=[2.437,5.2,6.115];
const materials={
 light:{name:'轻隔墙',cm:10,loss:[3,4,5],color:'#5a7185'},
 brick:{name:'砖墙',cm:18,loss:[6,9,10],color:'#394955'},
 concrete:{name:'钢筋混凝土',cm:24,loss:[12,17,20],color:'#152833'},
 glass:{name:'玻璃隔断',cm:1,loss:[2,3,4],color:'#44869e'},
 wood:{name:'木隔断',cm:5,loss:[2,3,4],color:'#806347'},
 metal:{name:'金属隔断',cm:2,loss:[22,28,32],color:'#614767'}
};
const openings={open:'敞开门洞',door:'关闭木门',window:'普通玻璃窗'};
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)), dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const pt=(x,y)=>({x,y}), mix=(a,b,t)=>pt(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function project(p,a,b){
 const x=b.x-a.x,y=b.y-a.y,t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1),q=mix(a,b,t);
 return {...q,t,d:dist(p,q)};
}
function onEdge(a,b,c){return Math.abs(cross(a,b,c))<1e-7 && project(c,a,b).d<1e-7}
function intersects(a,b,c,d){
 return (cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)
 ||onEdge(a,b,c)||onEdge(a,b,d)||onEdge(c,d,a)||onEdge(c,d,b);
}
function area(poly){
 let s=0;for(let i=0,j=poly.length-1;i<poly.length;j=i++)s+=poly[j].x*poly[i].y-poly[i].x*poly[j].y;
 return Math.abs(s)*.5;
}
function polygonOK(poly){
 const n=poly.length;
 if(n<3||n>80||area(poly)<1)return false;
 for(let i=0;i<n;i++){
  let a=poly[i],b=poly[(i+1)%n],prev=poly[(i+n-1)%n];
  if(dist(a,b)<.18||onEdge(prev,a,b)||onEdge(a,b,prev))return false;
  for(let j=i+2;j<n;j++)if(!(i===0&&j===n-1)&&intersects(a,b,poly[j],poly[(j+1)%n]))return false;
 }
 return true;
}
function inside(poly,p,edge=false){
 let yes=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];
  if(edge&&onEdge(a,b,p))return true;
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;
 }
 return yes;
}
function edges(poly){return poly.map((a,i)=>({a,b:poly[(i+1)%poly.length]}))}
function wallWithin(poly,a,b){
 if(!inside(poly,a,true)||!inside(poly,b,true))return false;
 const cuts=[0,1];
 for(const {a:c,b:d} of edges(poly)){
  const u=cross(c,d,a),v=cross(c,d,b);
  if(Math.abs(u-v)>1e-10){
   const t=u/(u-v);
   if(t>0&&t<1&&onEdge(c,d,mix(a,b,t)))cuts.push(t);
  }else if(Math.abs(u)<1e-9){cuts.push(project(c,a,b).t,project(d,a,b).t)}
 }
 cuts.sort((x,y)=>x-y);
 return cuts.every((t,i)=>!i||inside(poly,mix(a,b,(t+cuts[i-1])/2),true));
}
function duplicateWall(walls,a,b,skip=-1){
 return walls.some((w,i)=>{
  if(i===skip)return false;
  if(Math.abs(cross(a,b,w.a))/dist(a,b)>.02||Math.abs(cross(a,b,w.b))/dist(a,b)>.02)return false;
  return Math.abs(project(w.a,a,b).t-project(w.b,a,b).t)*dist(a,b)>.04;
 });
}
function canWall(s,a,b,skip=-1){
 return dist(a,b)>=.25&&wallWithin(s.outline,a,b)&&!duplicateWall([...s.walls,...edges(s.outline)],a,b,skip);
}
function gapOK(w,g,skip=-1){
 const L=dist(w.a,w.b);
 return g.width>=.25&&Math.min(g.t,1-g.t)*L>=g.width/2-1e-7&&w.gaps.every((h,i)=>i===skip||Math.abs(h.t-g.t)*L>=(g.width+h.width)/2-.000001);
}
// Keep facade endpoints in floor coordinates. Only a single outline edge may
// host both ends, even if nearby edges meet at a corner. Skip stale hints in a
// drag preview, but reject a malformed saved project during validation.
const maxExterior=180;
function exteriorGaps(f,strict=false){
 const boundary=edges(f.outline),groups=boundary.map(()=>[]);
 if(f.exterior===undefined)return groups;
 if(!Array.isArray(f.exterior)||f.exterior.length>maxExterior){
  if(strict)throw Error('外墙门窗格式有误，最多支持 '+maxExterior+' 项。');
  return groups;
 }
 const point=p=>p&&!Array.isArray(p)&&Number.isFinite(p.x)&&Number.isFinite(p.y);
 for(const item of f.exterior){
  const {a,b,kind}=item||{};
  if(!point(a)||!point(b)||!['door','window','open'].includes(kind)){
   if(strict)throw Error('外墙门窗需要有效的端点和开口种类。');
   continue;
  }
  const i=boundary.findIndex(w=>project(a,w.a,w.b).d<1e-7&&project(b,w.a,w.b).d<1e-7);
  if(i<0){
   if(strict)throw Error('外墙门窗的两个端点必须在同一条外轮廓边上。');
   continue;
  }
  const w=boundary[i],p=project(a,w.a,w.b),q=project(b,w.a,w.b);
  const gap={t:project(mix(p,q,.5),w.a,w.b).t,width:dist(p,q),kind};
  if(Math.abs(gap.width-.25)<1e-8)gap.width=.25;
  if(gap.width>80+1e-8||!gapOK({...w,gaps:groups[i]},gap)){
   if(strict)throw Error('外墙门窗不能重叠，宽度须在 0.25～80 米之间。');
   continue;
  }
  groups[i].push(gap);
 }
 return groups;
}
function wallLoss(w,band){
 const m=materials[w.mat];
 // Teaching priors only: thickness factor is deliberately bounded.
 return w.loss!=null?w.loss:clamp(m.loss[bands.indexOf(band)]*clamp(w.cm/m.cm,.4,2),0,45);
}
function gapAt(w,t){
 const len=dist(w.a,w.b);
 return w.gaps.find(g=>Math.abs(t-g.t)*len<g.width*.5-1e-8);
}
function freePosition(s,p,margin=.18){
 if(!inside(s.outline,p))return false;
 for(let i=0,j=s.outline.length-1;i<s.outline.length;j=i++){
  if(project(p,s.outline[j],s.outline[i]).d<margin)return false;
 }
 for(const w of s.walls)if(project(p,w.a,w.b).d<Math.max(w.cm/200,.04)+margin*.5)return false;
 return true;
}
function bounds(poly){
 if(!poly.length)return {x:0,y:0,w:0,h:0};
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
 for(const p of poly){x=Math.min(x,p.x);X=Math.max(X,p.x);y=Math.min(y,p.y);Y=Math.max(Y,p.y)}
 return {x,y,w:X-x,h:Y-y};
}
const inRect=(p,r)=>p.x>=r.x-1e-8&&p.x<=r.x+r.w+1e-8&&p.y>=r.y-1e-8&&p.y<=r.y+r.h+1e-8;
function inBox(poly,r){
 const a=rectPoly(r);
 return a.every((p,i)=>wallWithin(poly,p,a[(i+1)%4]));
}
function rectPoly(r){return [pt(r.x,r.y),pt(r.x+r.w,r.y),pt(r.x+r.w,r.y+r.h),pt(r.x,r.y+r.h)]}
function solid(f,p){
 if(!inside(f.outline,p)||edges(f.outline).some(w=>project(p,w.a,w.b).d<.001))return true;
 for(const w of f.walls){
  const q=project(p,w.a,w.b);
  if(q.d>=Math.max(.005,w.cm/200)-1e-8)continue;
  const gap=gapAt(w,q.t);
  if(!gap||gap.kind!=='open')return true;
 }
 return false;
}
function wallConflict(f,p){
 if(!inside(f.outline,p,true))return '超出外轮廓';
 return solid(f,p)?'在墙体内':'';
}
function centroid(poly){
 let a=0,x=0,y=0;
 for(const {a:p,b:q} of edges(poly)){const t=p.x*q.y-q.x*p.y;a+=t;x+=(p.x+q.x)*t;y+=(p.y+q.y)*t}
 return a?pt(x/(3*a),y/(3*a)):pt(poly[0].x,poly[0].y);
}
function itemBounds(r){return {x:r.x,y:r.y,w:r.w,h:r.h}}
function segmentPoint(a,b,p,tolerance=.001){return project(p,a,b).d<=tolerance}
return {bands,FREQ,materials,openings,clamp,dist,pt,mix,cross,project,area,inside,edges,intersects,polygonOK,wallWithin,canWall,duplicateWall,gapOK,gapAt,maxExterior,exteriorGaps,wallLoss,freePosition,bounds,inRect,inBox,rectPoly,solid,wallConflict,centroid,itemBounds,segmentPoint};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=G;
