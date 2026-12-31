'use strict';
// Deterministic placement. A legal current layout is always reconsidered on the
// display grid. The coarse grid only chooses which alternatives merit a recheck.
const PlanSearch=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry.js'):G, E=node?require('./engine.js'):RF;
 const H=node?require('./home.js'):Home,Places=node?require('./placement.js'):Placement;
 class PlacementError extends Error{}
 function metric(m,goal='area'){
  if(goal==='target')return [m.min,m.mean,m.coverage,m.low];
  if(goal==='mean')return [m.mean,m.min,m.coverage,m.low];
  if(goal.startsWith('point:'))return [m.targets[Number(goal.slice(6))],m.min,m.coverage,m.mean];
  if(goal==='rooms')return [m.roomScore,m.coverage,m.low,m.min];
  if(goal==='floor')return [m.worstFloor,m.coverage,m.low,m.min];
  return [m.coverage,m.low,m.min,m.avg];
 }
 // Keep RF metrics in score. Placement and optional stability costs affect
 // preference only, never the predicted readings or coverage.
 const primary=c=>c.preference??c.score[0];
 function cmp(a,b){
  // A reviewed shelf on a photo is actionable. Keep the unrestricted
  // signal result available separately instead of implying it has a stand.
  const supported=(b.supported||0)-(a.supported||0);
  if(supported)return supported;
  const d=primary(b)-primary(a);
  if(Math.abs(d)>1e-8)return d;
  for(let i=0;i<a.score.length;i++){
   const delta=b.score[i]-a.score[i];
   if(Math.abs(delta)>1e-8)return delta;
  }
  return 0;
 }
 const near=(p,q,d=.7)=>p.floor===q.floor&&(p.x-q.x)**2+(p.y-q.y)**2<d*d-1e-12;
 const clear=(f,p)=>R.freePosition(f,p,.2)&&!f.zones.some(r=>R.inRect(p,r))&&!f.items.some(r=>r.block&&R.inRect(p,r));
 function allowed(s,p,aps=s.aps,index=0,check=null){
  const floor=p.floor??aps[index]?.floor;
  return !review(s,{...p,floor},aps,index,check).blocked;
 }
 // Geometry for a single search is immutable. Avoid caching across edits.
 function prepareSites(s){
  const checks=new Map(s.floors.map(f=>[f.id,Places.prepare(f)]));
  return p=>checks.get(p.floor)(p);
 }
 function review(s,p,aps=s.aps,index=0,check=null){
  const f=H.floorOf(s,p.floor),z=p.z??aps[index]?.z??1.3;
  const bad=blocked=>({blocked,penalty:1,warnings:[],positives:[]});
  if(!f||!R.inside(f.outline,p))return bad('这里在户型外，请点室内位置。');
  if(z<.1||z>f.rise-.05+1e-8)return bad('请核对设备高度和层高。');
  if(f.zones.some(r=>R.inRect(p,r)))return bad('这里是预留通道或禁放区，请移到旁边。');
  const obstacle=f.items.find(r=>r.block&&R.inRect(p,r));
  if(obstacle)return bad('这里有「'+obstacle.name+'」，请移到旁边。');
  const site=(check||Places.prepare(f))({...p,z});
  if(site.blocked)return site;
  if(!R.freePosition(f,p,.2))return bad('离墙或门窗太近，请向房间里移一点。');
  if(aps.some((a,i)=>i!==index&&near(a,p)))return bad('和其他设备至少相隔 70 厘米，请换个位置。');
  return site;
 }
 function ranking(s,goal,mode,check,devices=s.aps.length,preferSurface=false){
  const weight=['area','floor','rooms'].includes(goal)?3:2;
  const penalties=new Map();
  return candidate=>{
   let supported=0;
   const costs=candidate.aps.map(a=>{
    const key=[a.floor,a.x,a.y,a.z].join('|');
    if(!penalties.has(key)){
     const f=H.floorOf(s,a.floor);
     const site=clear(f,a)?check(a):{penalty:1};
     const table=preferSurface&&(f.bg||f.hasImage)&&site.support;
     penalties.set(key,{cost:site.penalty,table});
    }
    const entry=penalties.get(key);if(entry.table)supported++;
    return entry.cost;
   });
   // Use the original device count so adding a unit cannot dilute an existing issue.
   const penalty=Math.min(1,(Math.max(...costs)+costs.reduce((a,b)=>a+b,0)/devices)/2);
   return {...candidate,penalty,...(preferSurface?{supported}:{}),preference:candidate.score[0]-(mode==='balanced'?weight*penalty:0)};
  };
 }
 const pos=p=>[p.floor,p.x,p.y];
 const signature=aps=>JSON.stringify(aps.map(pos));
 const same=(a,b)=>a.floor===b.floor&&a.x===b.x&&a.y===b.y;
 const move=(a,p)=>({...a,floor:p.floor,x:p.x,y:p.y});
 function keep(list,limit,separation){
  const best=[];
  for(const c of list.slice().sort(cmp)){
   if(!best.some(d=>c.aps.every((a,i)=>near(a,d.aps[i],separation))))best.push(c);
   if(best.length>=limit)break;
  }
  return best;
 }
 // Downside risk in units of the selected goal. Ignore gains and average the
 // four largest drops so a single anomalous ray does not dictate the ranking.
 // An untestable direction is not evidence for stability. For ranking only,
 // use at least one unit or the worst observed drop for a missing direction.
 function downside(drops){
  const missing=Math.max(1,...drops);
  while(drops.length<8)drops.push(missing);
  drops.sort((a,b)=>b-a);
  return (drops[0]+drops[1]+drops[2]+drops[3])/4;
 }
 // Placement tolerance concerns the actual device, even when an outlet powers
 // it through a cable. Perturb just one unit at a time and retain physical limits.
 function sensitivity(s,ctx,choice,indices,fine,delta=.25,score=E.scorer(s,ctx,fine,16),goal='area',check=null){
  const {aps,stats}=choice;
  let min=stats.coverage,max=stats.coverage,worst=stats.min,count=0;
  const nominal=metric(stats,goal)[0];
  let low=nominal,high=low,weak=null,txLoss=0,minStep=Infinity,maxStep=0;
  for(const i of indices){
   const drops=s.enhanced===true?[]:null;
   const onSurface=drops&&review(s,aps[i],aps,i,check).support;
   // A shelf can be narrower than the requested 25 cm. Use the largest
   // legal step in each direction, on the same piece of furniture.
   const shelf=onSurface&&H.floorOf(s,aps[i].floor).items.find(r=>
    !r.block&&['tv','desk','workbench'].includes(r.kind)&&R.inRect(aps[i],r));
   const steps=shelf?[delta,...[.15,.1,.05,.025].filter(d=>d<delta)]:[delta];
   for(let k=0;k<8;k++){
    let p,step;
    for(const d of steps){
     const q={...aps[i],x:aps[i].x+d*Math.cos(k*Math.PI/4),y:aps[i].y+d*Math.sin(k*Math.PI/4)};
     if(shelf&&!R.inRect(q,shelf))continue;
     const site=review(s,q,aps,i,check);
     if(site.blocked||(onSurface&&!site.support))continue;
     p=q;step=d;break;
    }
    if(!p)continue;
    minStep=Math.min(step,minStep);maxStep=Math.max(step,maxStep);
    const alt=aps.slice();alt[i]=p;
    const m=score(alt);
    min=Math.min(min,m.coverage);max=Math.max(max,m.coverage);worst=Math.min(worst,m.min);count++;
    const value=metric(m,goal)[0];
    if(value<low){low=value;weak={index:i,direction:k,...(drops?{step}:{})}}
    high=Math.max(high,value);
    // Don't give a tiny shelf an advantage over a fully tested location.
    if(drops)drops.push(Math.max(0,nominal-value,delta>0?1-step/delta:0));
   }
   if(drops)txLoss=Math.max(txLoss,downside(drops));
  }
  return {min,max,worst,count,delta,goal,low,high,weak,...(s.enhanced===true?{txLoss,minStep:count?minStep:null,maxStep:count?maxStep:null}:{})};
 }
 // Sample within the same room. Do not cross a wall to include a reading
 // from the opposite side, even where the endpoint itself is valid.
 function neighbours(f,p,delta=.25){
  const points=[];
  for(let k=0;k<8;k++){
   const q={...p,x:p.x+delta*Math.cos(k*Math.PI/4),y:p.y+delta*Math.sin(k*Math.PI/4)};
   if(!R.freePosition(f,q,0)||!R.wallWithin(f.outline,p,q)||f.walls.some(w=>R.intersects(p,q,w.a,w.b)))continue;
   points.push(q);
  }
  return points;
 }
 // Area, storey and room goals already integrate many receiver positions.
 // For single and aggregate target goals also sample the immediate vicinity
 // of each relevant terminal, preserving height, level and wireless backhaul.
 function terminalRisk(s,ctx,c,goal,delta){
  const single=goal.startsWith('point:')?Number(goal.slice(6)):-1;
  let rxCount=0,rxLoss=0,weights=0;
  if(single<0&&goal!=='target'&&goal!=='mean')return {rxCount,rxLoss};
  for(const [i,p] of s.targets.entries()){
   if(single>=0&&single!==i)continue;
   const f=H.floorOf(s,p.floor),atPoint=c.stats.targets[i],drops=[];
   for(const q of neighbours(f,p,delta)){
    const value=E.at(ctx,c.aps,c.stats.backs,q);
    drops.push(Math.max(0,atPoint-value));rxCount++;
   }
   const risk=downside(drops);
   if(goal==='mean'){
    const weight=p.weight??1;
    rxLoss+=weight*risk;weights+=weight;
   }else{
    // A formerly strong target matters only if it falls below the weakest.
    rxLoss=Math.max(rxLoss,c.score[0]-(atPoint-risk));
   }
  }
  return {rxCount,rxLoss:weights?rxLoss/weights:rxLoss};
 }
 function stabilise(s,ctx,c,indices,fine,score,goal,check){
  const delta=.25,t=sensitivity(s,ctx,c,indices,fine,delta,score,goal,check);
  const {rxCount,rxLoss}=terminalRisk(s,ctx,c,goal,delta);
  // Keep nominal scores for heat maps, exports and comparisons. These are
  // separate stress tests, not independent losses on one signal path.
  const loss=Math.min(3,.5*Math.max(t.txLoss,rxLoss));
  c.stability={delta,txCount:t.count,txTotal:8*indices.length,txLoss:t.txLoss,rxCount,rxLoss,loss};
  c.sensitivity=t;
  c.preference-=loss;
 }
 function finalists(order,indices,quick,original){
  // Bound full-grid perturbation work as device count grows. Always include
  // the leading separated alternatives, the signal leader and any legal
  // baseline; no off-grid point is installed or added to the site list.
  const budget=Math.max(5,Math.min(16,Math.floor((quick?10:20)/indices.length)));
  if(order.length<=budget)return order;
  const choices=new Set(keep(order,3,.85));
  choices.add(order.reduce((a,b)=>a.score[0]>=b.score[0]?a:b));
  if(original)choices.add(original);
  for(const c of order){
   if(choices.size>=budget)break;
   choices.add(c);
  }
  return order.filter(c=>choices.has(c));
 }
 // Tracing can leave a doorway as two separate walls. Look for facing ends
 // along one line, allowing up to 8 cm of lateral error in the drawing.
 // This is a placement hint only: the gap stays open to radio propagation.
 function passages(f){
  const ends=[],gaps=[];
  for(const {a,b} of f.walls){
   const length=R.dist(a,b),x=(b.x-a.x)/length,y=(b.y-a.y)/length;
   ends.push({p:a,x:-x,y:-y},{p:b,x,y});
  }
  for(let i=0;i<ends.length;i++)for(let j=0;j<i;j++){
   const a=ends[i],b=ends[j],dx=b.p.x-a.p.x,dy=b.p.y-a.p.y;
   const d2=dx*dx+dy*dy;
   if(d2<.65**2-1e-8||d2>1.25**2+1e-8)continue;
   if(a.x*dx+a.y*dy<=0||b.x*dx+b.y*dy>=0)continue;
   if(Math.abs(a.x*dy-a.y*dx)>.08||Math.abs(b.x*dy-b.y*dx)>.08)continue;
   gaps.push([a.p,b.p]);
  }
  // On a traced plan a door jamb often stops short of a perpendicular
  // partition. Only consider the nearest end-on gap along a free wall end.
  if(f.bg||f.hasImage)for(const {p,x,y} of ends){
   let best=1.25,other=null;
   for(const w of f.walls){
    if(p===w.a||p===w.b)continue;
    const q=R.project(p,w.a,w.b);
    if(q.d<.12){other=null;break}
    if(q.d>best||Math.abs(x*(w.b.x-w.a.x)+y*(w.b.y-w.a.y))>.12*R.dist(w.a,w.b))continue;
    const dx=q.x-p.x,dy=q.y-p.y;
    if(dx*x+dy*y<=0||Math.abs(x*dy-y*dx)>.12)continue;
    best=q.d;other=q;
   }
   if(other&&best>=.70)gaps.push([p,other]);
  }
  return gaps;
 }
 // Site lists include exact sockets and user positions without coordinate
 // rounding. Rounding is reserved for newly generated continuous positions.
 // A centre outside a bed or wardrobe can still leave part of the case on it.
 function footprintConflict(f,q){
  if(!(f.bg||f.hasImage))return false;
  return f.items.some(r=>{
   if(r.kind==='tv'&&!r.block&&R.inRect(q,r))return !Places.cabinetEnd(r,q,true);
   return r.block&&q.x>r.x-.13&&q.x<r.x+r.w+.13&&q.y>r.y-.13&&q.y<r.y+r.h+.13;
  });
 }
 function candidates(s,indices,only,cross,count,adding,check,sites){
  const fixed=s.aps.filter((a,i)=>!indices.includes(i));
  const sizes=new Map(),pools=new Map(),floors=s.floors.filter(f=>cross||indices.some(i=>s.aps[i].floor===f.id));
  const total=floors.reduce((sum,f)=>sum+R.area(f.outline),0);
  const gaps=new Map();
  const inPassage=q=>gaps.get(q.floor)?.some(([a,b,radius])=>R.segmentPoint(a,b,q,radius));
  const gridPoint=(f,x,y)=>({x:+x.toFixed(3),y:+y.toFixed(3),floor:f.id});
  for(const f of floors){
   const area=R.area(f.outline),budget=cross?Math.max(16,count*area/total):count;
   const step=Math.max(.35,Math.sqrt(area/budget)),pool=[],seen=new Set();
   sizes.set(f.id,step);
   if(!only)gaps.set(f.id,passages(f).map(([a,b])=>[a,b,(f.bg||f.hasImage)?Math.min(1.15,R.dist(a,b)+.12):.65]));
   const add=(p,explicit=false)=>{
    const q={x:p.x,y:p.y,floor:f.id},key=q.x+','+q.y;
    if(seen.has(key))return;
    seen.add(key);
    if(!explicit&&footprintConflict(f,q))return;
    if((explicit||!inPassage(q))&&clear(f,q)&&!fixed.some(a=>near(q,a))&&!check(q).blocked)pool.push(q);
   };
   for(const p of (sites?sites.filter(t=>t.floor===f.id):f.sockets))add(p,true);
   if(!only){
    // An extension's temporary centroid is not a user-selected site.
    if(!adding)for(const i of indices)if(s.aps[i].floor===f.id)add(s.aps[i],true);
    {
     // Narrow shelves and table tops can fall entirely between grid samples.
     for(const r of f.items)if(!r.block){
      const end=Math.min(.25,Places.shelfSpace(r)/2)/Math.max(r.w,r.h);
      for(const t of (r.kind==='tv'?[end,1-end]:[.5,.2,.8]))add(gridPoint(f,r.x+r.w*(r.w>=r.h?t:.5),r.y+r.h*(r.w>=r.h?.5:t)));
     }
     // Include an offset from each face for larger or irregular rooms.
     for(const w of [...R.edges(f.outline),...f.walls]){
      const n=.36/R.dist(w.a,w.b),dx=(w.b.y-w.a.y)*n,dy=(w.a.x-w.b.x)*n;
      const mid=R.mix(w.a,w.b,.5);
      for(const sign of [1,-1])add(gridPoint(f,mid.x+dx*sign,mid.y+dy*sign));
     }
    }
    add(R.centroid(f.outline));
    for(const p of s.targets)if(p.floor===f.id)add(p);
    for(const r of f.rooms)add(gridPoint(f,r.x+r.w/2,r.y+r.h/2));
    for(const p of E.sampleFloor(f,s.rx,step))add(gridPoint(f,p.x,p.y));
    // On obstructed or narrow plans, a coarse lattice can miss all legal space.
    if(pool.length<indices.length){
     const pitch=Math.max(.12,Math.sqrt(area/14000));
     for(const p of E.sampleFloor(f,s.rx,pitch)){
      add(gridPoint(f,p.x,p.y));
      if(pool.length>=Math.max(80,indices.length*12))break;
     }
    }
   }
   pools.set(f.id,pool);
  }
  const options=new Map();
  for(const i of indices){
   const a=s.aps[i];
   const eligible=floors.filter(f=>(cross||f.id===a.floor)&&a.z<=f.rise-.05+1e-8);
   const list=eligible.flatMap(f=>pools.get(f.id));
   list.sort((p,q)=>{
    const d=v=>v.floor===a.floor?R.dist(v,a):1e6;
    return d(p)-d(q);
   });
   options.set(i,list);
  }
  return {sizes,options,inPassage};
 }
 // In a cross-floor search taller devices have a subset of lower devices'
 // allowed floors. Otherwise all movable units on each floor share one pool.
 // Assign the most restricted units first, leaving fixed units untouched.
 function assignmentPlan(initial,indices,options,cross){
  const order=indices.slice().sort((a,b)=>options.get(a).length-options.get(b).length);
  let bound=1;
  for(let j=0;j<order.length;j++){
   const i=order[j],used=order.slice(0,j).filter(k=>cross||initial[i].floor===initial[k].floor).length;
   bound*=Math.max(0,options.get(i).length-used);
  }
  function visit(accept,firstOnly=false){
   const aps=initial.slice();
   let attempts=0;
   function assign(j){
    if(j===order.length){accept(aps.slice());return firstOnly}
    const i=order[j];
    for(const p of options.get(i)){
     if(firstOnly&&++attempts>250000)throw new PlacementError('可行组合过多且位置相互冲突。请拉开候选位置，或先锁定一台设备再试。');
     let free=true;
     for(let k=0;k<j;k++)if(near(aps[order[k]],p)){free=false;break}
     if(!free)continue;
     aps[i]=move(initial[i],p);
     if(assign(j+1))return true;
    }
    return false;
   }
   if(bound>0)assign(0);
  }
  return {bound,visit};
 }
 function optimise(s,opt={},progress=()=>{},adding=false){
  // Temporary, explicitly chosen locations constrain this run only.
  // Preserve real sockets for reporting distance and for future searches.
  const sites=opt.sites;
  if(sites!=null&&(!Array.isArray(sites)||!sites.length||
   sites.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!s.floors.some(f=>f.id===p.floor))))
   throw new PlacementError('请在图中选择至少一个有效的摆放位置。');
  const goal=opt.goal||'area',only=!!sites||!!opt.sockets,cross=!!opt.crossFloors,quick=!!opt.quick,initial=s.aps;
  const indices=initial.map((_,i)=>i).filter(i=>!initial[i].locked&&(opt.index==null||opt.index===i));
  if(!indices.length)throw Error('没有可移动的设备，请解锁设备或调整搜索范围。');
  if(only&&!sites&&!s.floors.some(f=>f.sockets.length))throw Error('请先在平面图上标出可用插座。');
  if((goal==='target'||goal==='mean')&&!s.targets.length)throw Error('请先添加常用点，再选择常用点目标。');
  if(!['target','mean','area','floor','rooms'].includes(goal)&&
   !(/^point:\d+$/.test(goal)&&s.targets[Number(goal.slice(6))]))throw Error('未找到这个目标，请重新选择。');
  const complexity=s.floors.reduce((n,f)=>n+f.walls.length+f.items.length*.7+f.rooms.length*.8+f.outline.length,0);
  const multi=indices.length>1,scale=R.clamp(Math.sqrt(80/(complexity+12)),.3,1)*(quick?.5:1);
  const budget=Math.max(24,Math.round((multi?160:390)*scale));
  const placement=opt.placement==='signal'?'signal':'balanced',check=prepareSites(s);
  const preferSurface=!only&&placement==='balanced'&&s.floors.some(f=>(f.bg||f.hasImage)&&
   f.items.some(r=>!r.block&&['tv','desk','workbench'].includes(r.kind)));
  const rank=ranking(s,goal,placement,check,initial.length-(adding?1:0),preferSurface);
  const {options,sizes,inPassage}=candidates(s,indices,only,cross,budget,adding,check,sites);
  const noSites=()=>{throw new PlacementError(sites?'所选位置无法容纳设备，请检查楼层、禁放区和间距，或多选几个能摆放的位置。':only?
   '没有可行的插座组合。请检查所在楼层、安装高度、墙边距离、门口与过道、禁放区、设施和 0.7 m 的同层设备间距。':
   '没找到可行位置。请检查门口与过道、禁放区、设施和同层设备间距，或手动标出更合适的插座。')};
  // An extension starts at a legal site on the preferred storey. The centroid
  // is merely an ordering hint and may be in the cut-out of a concave footprint.
  if(adding){
   const i=indices[0],seed=options.get(i)[0];
   if(!seed)noSites();
   initial[i]=move(initial[i],seed);
  }
  const ctx=E.setup(s),fine=E.gridFor(s);
  // Thousands of room summaries can dominate large searches. Omit them from
  // intermediate scores that never read them, but keep all final statistics.
  const skipRooms=goal!=='rooms'&&s.floors.reduce((n,f)=>n+f.rooms.length,0)>24;
  const reduced=skipRooms?{...s,floors:s.floors.map(f=>({...f,rooms:[]}))}:s;
  const exact=E.scorer(reduced,ctx,fine,96),full=skipRooms?E.scorer(s,ctx,fine,16):exact;
  const baseStats=full(initial);
  if(baseStats.coverage==null)throw Error('无法采样，请检查户型外轮廓。');
  if(goal==='rooms'&&baseStats.roomScore==null)throw Error('请先在外轮廓内划分至少一个房间。');
  const base=rank({aps:initial,stats:baseStats,score:metric(baseStats,goal)});
  const plan=assignmentPlan(initial,indices,options,cross);
  const exhaustive=only&&plan.bound<=Math.max(80,Math.round(720*scale));
  const validCurrent=indices.every(i=>allowed(s,initial[i],initial,i,check)&&(!only||options.get(i).some(p=>same(p,initial[i]))));
  if(!plan.bound)noSites();
  const precise=new Map(),coarse=new Map();
  let checks=validCurrent?1:0;
  // Retain scores rather than thousands of copies of per-room statistics.
  function evaluate(aps,score=exact,cache=precise){
   const key=signature(aps);
   if(cache.has(key))return cache.get(key);
   const result=rank({aps,score:metric(score(aps),goal)});
   cache.set(key,result);
   if(++checks%32===0)progress(checks);
   return result;
  }
  if(validCurrent)precise.set(signature(initial),rank({aps:initial,score:base.score}));
  if(exhaustive){
   // Exhaust every feasible assignment, including swaps of the wired root.
   plan.visit(aps=>evaluate(aps));
  }else{
   let current=validCurrent?initial:null;
   if(!current)plan.visit(aps=>{current=aps},true);
   if(!current)noSites();
   evaluate(current);
   const rough=E.gridFor(s,Math.max(72,Math.round(420*scale)));
   const approx=E.scorer(reduced,ctx,rough,192);
   const trial=aps=>evaluate(aps,approx,coarse);
   function exchange(aps){
    // A full set of occupied sockets cannot improve via single-device moves.
    // Try legal pair exchanges without temporarily displacing a locked unit.
    const list=[evaluate(aps)];
    for(const i of indices)for(const j of indices){
     if(i>=j||(!cross&&aps[i].floor!==aps[j].floor))continue;
     const alt=aps.slice();
     alt[i]=move(aps[i],aps[j]);alt[j]=move(aps[j],aps[i]);
     if(allowed(s,alt[i],alt,i,check)&&allowed(s,alt[j],alt,j,check))list.push(evaluate(alt));
    }
    return list.sort(cmp)[0].aps;
   }
   function refine(trials,k,candidate,factor){
    const p=candidate.aps[k],step=sizes.get(p.floor)*factor/2;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
     if(!dy&&!dx)continue;
     const q={floor:p.floor,x:+(p.x+dx*step).toFixed(3),y:+(p.y+dy*step).toFixed(3)};
     if(inPassage(q)||!allowed(s,q,candidate.aps,k,check))continue;
     const f=H.floorOf(s,q.floor);
     if(footprintConflict(f,q))continue;
     const next=candidate.aps.slice();next[k]=move(p,q);
     trials.push(trial(next));
    }
   }
   const sweeps=multi&&!quick?[indices,indices.slice().reverse()]:[indices];
   for(const order of sweeps){
    if(multi)current=exchange(current);
    const before=signature(current);
    for(const k of order){
     const trials=[trial(current)];
     for(const p of options.get(k)){
      if(current.some((a,i)=>i!==k&&near(a,p)))continue;
      const next=current.slice();next[k]=move(current[k],p);
      trials.push(trial(next));
     }
     if(!only){
      for(const c of keep(trials,quick?2:4,.8))refine(trials,k,c,1);
      for(const c of keep(trials,quick?1:3,.45))refine(trials,k,c,1/3);
     }
     const best=keep(trials,Math.max(4,Math.round((multi?12:18)*scale)),only?.001:.28);
     if(preferSurface||s.enhanced===true){
      const signal=trials.reduce((a,b)=>a.score[0]>=b.score[0]?a:b);
      if(!best.includes(signal))best.push(signal);
     }
     if(cross)for(const f of s.floors){
      const top=trials.filter(c=>c.aps[k].floor===f.id).sort(cmp)[0];
      if(top&&!best.includes(top))best.push(top);
     }
     // Never trade a known fine-grid optimum for a coarse-grid improvement.
     const exactTop=[evaluate(current),...best.map(c=>evaluate(c.aps))].sort(cmp);
     current=exactTop[0].aps;
    }
    if(signature(current)===before)break;
   }
   if(multi)exchange(current);
  }
  let order=Array.from(precise.values()).sort(cmp);
  if(!order.length)noSites();
  if(s.enhanced===true){
   const original=validCurrent?precise.get(signature(initial)):null;
   order=finalists(order,indices,quick,original);
   for(const c of order){
    c.stats=exact(c.aps);
    stabilise(s,ctx,c,indices,fine,exact,goal,check);
   }
   order.sort(cmp);
   if(original){
    base.stability=original.stability;
    base.preference=original.preference;
   }
  }
  const limit=adding?1:3,ranked=keep(order,limit,only?.05:.85);
  if(ranked.length<limit)for(const c of order){
   if(ranked.length>=limit)break;
   if(!ranked.includes(c))ranked.push(c);
  }
  if((preferSurface||s.enhanced===true)&&limit>1&&ranked.length){
   const signal=order.reduce((a,b)=>a.score[0]>=b.score[0]?a:b);
   if(signal.score[0]>ranked[0].score[0]+.05&&!ranked.includes(signal))
    ranked[ranked.length-1]=signal;
  }
  ranked.sort(cmp);
  for(const c of ranked){
   c.stats=full(c.aps);
   if(!c.sensitivity)c.sensitivity=sensitivity(s,ctx,c,indices,fine,.25,exact,goal,check);
  }
  progress(checks);
  return {ranked,base,checks,goal,only,preferSurface,...(sites?{sites}:{}),indices,placement,step:Math.max(...sizes.values()),validCurrent,
   samples:fine.length,exhaustive,crossFloors:cross,precise:precise.size};
 }
 // Added nodes are alternatives, never a pair. The physical network, calibration
 // records, lock flags and ordering of the original devices remain untouched.
 function extend(s,opt={},progress=()=>{}){
  const index=s.aps.length;
  if(index>=H.limits.aps)throw Error('已有 '+H.limits.aps+' 台设备，不能再添加。请先移除设备或直接优化现有位置。');
  const f=H.floorOf(s,opt.floor??s.aps[0].floor);
  if(!f)throw Error('没有找到指定楼层，请重新选择。');
  const centre=R.centroid(f.outline),ids=new Set([...s.aps.map(a=>a.id),...s.samples.map(r=>r.ap)]);
  let serial=index+1;
  while(ids.has('extra-'+serial))serial++;
  const goal=opt.goal||'area',ranked=[];
  let first,checks=0,precise=0,exhaustive=true;
  for(const type of ['wired','mesh']){
   const name=H.routerName(s.aps);
   const extra=H.ap(f.id,centre.x,centre.y,name,type,'extra-'+serial);
   const trial={...s,aps:[...s.aps,extra]};
   const result=optimise(trial,{...opt,index},count=>progress(checks+count),true);
   if(!first)first=result;
   ranked.push(result.ranked[0]);
   checks+=result.checks;precise+=result.precise;exhaustive=exhaustive&&result.exhaustive;
  }
  const check=prepareSites(s),rank=ranking(s,goal,first.placement,check,s.aps.length,first.preferSurface);
  const ctx=E.setup(s),stats=E.stats(s,ctx),base=rank({aps:s.aps,stats,score:metric(stats,goal)});
  const sites=ranked.map(c=>c.aps[index]);
  if((!exhaustive||s.enhanced===true)&&!same(sites[0],sites[1])){
   // Re-score both finalists at the other one's site. Otherwise coarse-grid
   // pruning could make a backhaul-limited device appear to beat a wired one
   // with identical radio settings purely by missing that location.
   const fine=E.gridFor(s),score=E.scorer(s,ctx,fine,16);
   for(let i=0;i<2;i++){
    const aps=[...s.aps,move(sites[i],sites[1-i])],stats=score(aps);
    const alt=rank({aps,stats,score:metric(stats,goal)});
    if(s.enhanced===true)stabilise(s,ctx,alt,[index],fine,score,goal,check);
    if(cmp(alt,ranked[i])<0){
     if(!alt.sensitivity)alt.sensitivity=sensitivity(s,ctx,alt,[index],fine,.25,score,goal,check);
     ranked[i]=alt;
    }
    checks++;precise++;
   }
   progress(checks);
  }
  return {...first,base,ranked:ranked.sort(cmp),extended:true,checks,precise,exhaustive,validCurrent:true};
 }
 const run=(s,opt,progress)=>optimise(s,opt,progress,false);
 // Compare three independent actions against the same starting project.
 // Do not combine moving and adding: the cost of each change stays legible.
 function decide(s,opt={},progress=()=>{}){
  if(s.aps.length>=H.limits.aps)throw Error('设备数量已满。请选择移动已有设备。');
  if(!s.aps.some(a=>!a.locked))throw Error('设备都已锁定。可解锁一台或选择原位增设一台。');
  const cfg={...opt,index:null},ranked=[],unavailable=[];
  let first,checks=0,precise=0;
  function collect(fn,kind){
   let r;
   try{r=fn(s,cfg,n=>progress(checks+n))}
   catch(e){
    // Only infeasible placement constraints may exclude one alternative.
    if(!(e instanceof PlacementError))throw e;
    unavailable.push((kind==='move'?'移动设备':'原位增设')+'：'+e.message);
    return;
   }
   if(!first)first=r;
   checks+=r.checks;precise+=r.precise;
   for(const q of r.ranked.slice(0,kind==='move'?1:2)){
    ranked.push({...q,route:kind==='move'?kind:q.aps.at(-1).type,indices:r.indices,
     validCurrent:r.validCurrent,exhaustive:r.exhaustive});
   }
  }
  collect(optimise,'move');collect(extend,'add');
  if(!ranked.length)throw Error(unavailable.join(' '));
  ranked.sort((a,b)=>{
   const diff=primary(b)-primary(a);
   if(Math.abs(diff)>1e-8)return diff;
   if((a.route==='move')!==(b.route==='move'))return a.route==='move'?-1:1;
   return cmp(a,b);
  });
  progress(checks);
  return {...first,extended:false,decision:true,ranked,checks,precise,unavailable,
   indices:ranked[0].indices,validCurrent:ranked[0].validCurrent,exhaustive:ranked.every(q=>q.exhaustive)};
 }
 return {metric,run,extend,decide,allowed,review,sensitivity,neighbours};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PlanSearch;
