'use strict';
// Visual line weight only. These spans are review hints, never structural
// classifications, wall materials, or inputs to the propagation model.
const WallWeight=(()=>{
 const R=typeof module!=='undefined'&&module.exports?require('./geometry.js'):G;
 function segments(f,walls,rgba,w,h){
  const sx=w/f.w,sy=h/f.h,out=[];
  if(!Array.isArray(walls)||!rgba||rgba.length!==w*h*4||!Number.isFinite(sx+sy)||Math.min(sx,sy)<20)return out;
  function dark(x,y){
   x=Math.floor(x);y=Math.floor(y);
   if(x<0||y<0||x>=w||y>=h)return false;
   const p=(y*w+x)*4;
   return (255-Math.max(rgba[p],rgba[p+1],rgba[p+2]))*rgba[p+3]>129*255;
  }
  for(const [i,wall] of walls.entries()){
   const {a,b}=wall,L=R.dist(a,b);
   if(!Number.isFinite(L)||L<.4)continue;
   const skip=(wall.gaps||[]).map(g=>[g.t*L,g.width/2+.045]);
   // Exclude T and X junctions. A perpendicular stroke at an intersection
   // can otherwise make a thin line appear much thicker than its neighbours.
   for(const other of walls){
    if(other===wall||!R.intersects(a,b,other.a,other.b))continue;
    const u=R.cross(other.a,other.b,a),v=R.cross(other.a,other.b,b);
    if(Math.abs(u-v)>1e-7)skip.push([L*u/(u-v),.095]);
   }
   // Sample normal to the axis, one pixel at a time on the dominant axis.
   const nx=(a.y-b.y)*sx/L,ny=(b.x-a.x)*sy/L,ppm=Math.max(Math.abs(nx),Math.abs(ny));
   const dx=nx/ppm,dy=ny/ppm,minimum=Math.max(5,.082*ppm),limit=Math.ceil(.26*ppm);
   function width(t){
    const x=(a.x+(b.x-a.x)*t)*sx,y=(a.y+(b.y-a.y)*t)*sy;
    if(!dark(x,y))return 0;
    let l=0,r=0;
    while(l<limit&&dark(x-dx*(l+1),y-dy*(l+1)))l++;
    while(r<limit&&dark(x+dx*(r+1),y+dy*(r+1)))r++;
    const n=l+r+1;
    if(n<minimum||n>.38*ppm||Math.min(l,r)<.17*n)return 0;
    return n/ppm;
   }
   const count=Math.min(3200,Math.ceil(L/.03)),step=L/count;
   let start=0,prev=0;
   for(let j=0;j<=count;j++){
    const d=(j+.5)*step;
    const thick=j===count||d<.05||d>L-.05||skip.some(([at,r])=>Math.abs(d-at)<=r)?0:width(d/L);
    // Require sustained, nearly uniform solid ink. Never bridge a doorway,
    // a double-line window or the blank space between printed characters.
    if(prev&&(!thick||Math.abs(prev-thick)>Math.max(.055,.36*prev))){
     if((j-start)*step>=Math.max(.34,1.6*prev))
      out.push({i,a:R.mix(a,b,start/count),b:R.mix(a,b,j/count)});
     prev=0;
    }
    if(thick){if(!prev)start=j;prev=prev ? .8*prev+.2*thick : thick}
   }
  }
  return out;
 }
 function find(...args){return Array.from(new Set(segments(...args).map(s=>s.i)))}
 function onPlan(f,rgba,w,h){
  const gaps=R.exteriorGaps(f),axes=f.walls.concat(R.edges(f.outline).map((e,i)=>({...e,gaps:gaps[i]})));
  return segments(f,axes,rgba,w,h);
 }
 return {find,segments,onPlan};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=WallWeight;
