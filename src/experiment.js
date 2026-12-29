'use strict';
// The experiment changes one assumption at a time. Layouts are frozen before
// scoring, and no measurement or location optimizer is consulted by a row.
const Experiment=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry.js'):G,E=node?require('./engine.js'):RF,P=node?require('./search.js'):PlanSearch;
 const Places=node?require('./placement.js'):Placement;

 // Shared by the one-layout explorer and the three-layout comparison.
 function cases(s,aps){
  const src={...s,aps,learn:false,samples:[]},out=[];
  const add=(name,kind,changes={})=>out.push({name,kind,project:{...src,...changes}});
  const walls=fn=>s.floors.map(f=>({...f,walls:f.walls.map(fn)}));
  add('当前设置','base');
  for(const band of E.bands)if(band!==s.band)add('改为 '+band+' GHz','band',{band});
  if(s.floors.some(f=>f.walls.some(w=>w.gaps.some(g=>g.kind!=='window')))){
   for(const kind of ['open','door']){
    const floors=walls(w=>({...w,gaps:w.gaps.map(g=>g.kind==='window'?g:{...g,kind})}));
    add(kind==='open'?'木门全开':'木门全关','doors',{floors});
   }
  }
  if(aps.some(a=>a.type==='mesh'))add('全部接网线','wired');
  if(s.floors.length>1)for(const d of [-4,4]){
   const floors=src.floors.map(f=>({...f,slabLoss:R.clamp((f.slabLoss??E.slabTypes[f.slab].loss[E.bands.indexOf(s.band)])+d,0,60)}));
   add('每层楼板 '+(d<0?'−4':'+4')+' dB','slab',{floors});
  }
  if(s.floors.some(f=>f.walls.length)){
   add('每道内墙 +3 dB','walls',{floors:walls(w=>({...w,loss:R.clamp(R.wallLoss(w,s.band)+3,0,60)}))});
  }
  return out;
 }
 function evaluate(s,layouts){
  const grid=E.gridFor(s),reference=layouts.at(-1);
  return cases(s,reference).map(({name,kind,project})=>{
   // Reuse the same grid across all cases and per-device fields across layouts
   // in each case. Calibration is disabled even for the current assumptions.
   const score=E.scorer(project,E.setup(project),grid,layouts.length>1?24:0);
   const values=layouts.map(aps=>aps&&score(kind==='wired'?aps.map(a=>({...a,type:'wired'})):aps));
   return {name,kind,values};
  });
 }
 function scenarios(s,aps=s.aps){
  return evaluate(s,[aps]).map(({name,kind,values})=>({name,kind,m:values[0]}));
 }
 const squared=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
 const conflicts=(a,b)=>squared(a,b)<.7**2-1e-12;
 const same=(a,b)=>a.length===b.length&&a.every((p,i)=>p.floor===b[i].floor&&squared(p,b[i])<1e-10);

 // Select a geometric comparison without using RF scores, target locations,
 // initial movable positions or suggested coordinates as candidate sites.
 function nearCenter(s,f,indices,aps,fixed,only,sites){
  const check=Places.prepare(f);
  const c=R.centroid(f.outline),pool=[],seen=new Set();
  function add(p){
   if(p.x<0||p.y<0||p.x>f.w||p.y>f.h)return;
   const key=p.x+','+p.y;
   if(!seen.has(key)){
    seen.add(key);pool.push({x:p.x,y:p.y,floor:f.id,d:squared(c,p)});
   }
  }
  if(only){
   for(const q of (sites?sites.filter(t=>t.floor===f.id):f.sockets))add(q);
  }else{
   add(c);
   // Nearby obstacles and a central AP can invalidate the centroid. Include
   // their clearance boundaries before falling back to an area-based lattice.
   function sides(a,b,gap){
    const q=R.project(c,a,b),k=gap/R.dist(a,b);
    const x=(a.y-b.y)*k,y=(b.x-a.x)*k;
    add({x:q.x+x,y:q.y+y});add({x:q.x-x,y:q.y-y});
   }
   for(const e of R.edges(f.outline))sides(e.a,e.b,.201);
   for(const w of f.walls)sides(w.a,w.b,Math.max(w.cm/200,.04)+.101);
   for(const r of [...f.zones,...f.items.filter(q=>q.block)]){
    for(const e of R.edges(R.rectPoly(r)))sides(e.a,e.b,.01);
   }
   for(const p of [c,...fixed])for(let k=0;k<12;k++){
    const angle=k*Math.PI/6;
    add({x:p.x+.7*Math.cos(angle),y:p.y+.7*Math.sin(angle)});
   }
   for(const p of E.gridFloor(s,f,1200))add(p);
  }
  // All sites on this storey are interchangeable for the moving devices: each
  // keeps its valid mounting height. Enumerating increasing indices avoids n!
  // equivalent permutations and permits backtracking around crowded outlets.
  const selected=[];
  let visits=0;
  function fill(start){
   if(selected.length===indices.length)return true;
   for(let i=start;i<=pool.length-indices.length+selected.length;i++){
    if(++visits>60000)return false;
    const q=pool[i];
    if(q.usable===undefined)q.usable=P.allowed(s,{...q,z:aps[indices[0]].z},fixed,-1,check);
    if(!q.usable||selected.some(p=>conflicts(p,q)))continue;
    selected.push(q);
    if(fill(i+1))return true;
    selected.pop();
   }
   return false;
  }
  pool.sort((a,b)=>a.d-b.d);
  if(!fill(0)){
   if(only)return false;
   for(const p of E.gridFloor(s,f,6000))add(p);
   pool.sort((a,b)=>a.d-b.d);visits=0;
   if(!fill(0))return false;
  }
  indices.forEach((index,j)=>{
   const {x,y}=selected[j];aps[index]={...aps[index],x,y};
  });
  return indices.every(i=>P.allowed(s,aps[i],aps,i));
 }
 function baseline(s,result,choice,base){
  const center=choice.map(a=>({...a})),moving=new Set(result.indices.filter(i=>center[i]&&!center[i].locked));
  const unavailable=centerReason=>({center:null,centerReason});
  if(!moving.size)return unavailable('没有可移动的设备，无法构建中心对照。');
  for(const f of s.floors){
   const onFloor=(_,i)=>center[i].floor===f.id;
   const indices=[...moving].filter(i=>center[i].floor===f.id);
   if(!indices.length)continue;
   const fixed=center.filter((a,i)=>!moving.has(i)&&onFloor(a,i));
   if(!nearCenter(s,f,indices,center,fixed,result.only,result.sites)){
    return unavailable('「'+f.name+'」'+(result.sites?'没有足够的已选位置。':result.only?'没有足够的可用插座组合。':'未找到符合间距和禁放限制的中心附近位置。'));
   }
  }
  if([...moving].some(i=>!P.allowed(s,center[i],center,i)))return unavailable('中心附近未找到符合原选址约束的位置。');
  const origin=same(center,base),suggested=same(center,choice);
  const centerReason=origin&&suggested?'原位、中心和所选方案重合。':origin?'中心与原位重合。':
   suggested?'中心与所选方案重合。':same(base,choice)?'所选方案与原位重合。':'';
  return {center,centerReason};
 }
 function compare(s,result,index=0){
  const choice=result?.ranked?.[index]?.aps,base=result?.base?.aps;
  if(!choice||!base||!Array.isArray(result.indices))throw Error('没有找到可比较的方案，请重新选址。');
  const indices=result.ranked[index].indices||result.indices;
  const {center,centerReason}=baseline(s,{...result,indices},choice,base);
  const primary=m=>{
   if(!m)return null;
   const score=P.metric(m,result.goal)[0];
   if(!Number.isFinite(score))throw Error('当前目标无法评分，请检查常用点、房间或楼层。');
   return score;
  };
  const rows=evaluate(s,[base,center,choice]).map(({name,values})=>{
   const [base,center,choice]=values.map(primary);
   return {name,base,center,choice,delta:choice-base};
  });
  // Count a changed assumption once, even if both comparisons reverse.
  // A tie is not a strict reversal, and absent centers cannot contribute.
  const order=x=>Math.abs(x)<=1e-8?0:Math.sign(x);
  const initial=rows[0];
  const reversals=rows.slice(1).filter(r=>['base','center'].some(key=>r[key]!=null&&
   order(r.choice-r[key])*order(initial.choice-initial[key])<0)).length;
  return {center,centerReason,rows,reversals};
 }
 return {compare,scenarios};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Experiment;
