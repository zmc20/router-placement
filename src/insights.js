'use strict';
// Narrative and explicit what-if experiments. Changing hypothetical construction
// invalidates the empirical correction, so all scenarios share a raw baseline.
const Insights=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry.js'):G,E=node?require('./engine.js'):RF,H=node?require('./home.js'):Home,P=node?require('./search.js'):PlanSearch;
 const {fmt,label}=node?require('./view.js'):Blueprint;
 const pct=v=>Number.isFinite(v)?fmt(v)+'%':'—';
 const area=s=>s.floors.reduce((n,f)=>n+R.area(f.outline),0);
 const where=(s,p)=>H.floorOf(s,p.floor)?.name||'未知楼层';
 function rank(s,m){
  const rooms=m.floors.flatMap((a,floor)=>a.rooms.map((r,i)=>({...r,floor,i}))).filter(r=>Number.isFinite(r.coverage));
  rooms.sort((a,b)=>a.coverage-b.coverage||a.low-b.low);
  const floors=m.floors.map((d,i)=>({...d,i,name:s.floors[i].name})).sort((a,b)=>a.coverage-b.coverage);
  const targets=m.targets.map((value,i)=>({...s.targets[i],i,value})).sort((a,b)=>a.value-b.value);
  const links=m.backs.map((value,i)=>({value,i})).filter(r=>Number.isFinite(r.value)).sort((a,b)=>a.value-b.value);
  return {rooms,floors,targets,links};
 }
 function tips(s,m,aps=s.aps){
  const {rooms,floors,targets,links}=rank(s,m),h=[];
  const c=rooms[0],f=floors[0],p=targets[0],a=links[0];
  if(!Number.isFinite(m.coverage))return [{name:'无法评估',text:'当前户型没有足够的室内采样点，请核对轮廓。',act:'tab:edit'}];
  const sites=aps.map((p,i)=>P.review(s,p,aps,i));
  const blocked=sites.findIndex(t=>t.blocked);
  const caution=blocked>=0?blocked:sites.findIndex(t=>t.warnings.length);
  if(caution>=0){
   const q=aps[caution],info=sites[caution];
   h.push({name:'检查摆放位置',text:q.name+' · '+(info.blocked||info.warnings[0])+(q.locked?' 已锁定，自动选址会保留这个位置。':''),act:'pick:aps:'+caution});
  }
  if(a&&a.value<s.threshold)h.push({name:'无线中继本身信号弱',text:aps[a.i].name+' 从主路由收到约 '+label(a.value)+' dBm。先向主路由靠拢，或比较接网线后的结果。',act:'pick:aps:'+a.i});
  if(p&&p.value<s.threshold)h.push({name:'优先看看'+p.name,text:(s.floors.length>1?where(s,p)+' · ':'')+'这里比门槛低 '+fmt(s.threshold-p.value)+' dB。点开可检查信号沿途遇到了什么。',act:'path:'+p.i});
  if(s.floors.length>1&&f.coverage<85)h.push({name:'先补足'+f.name,text:'本层预计只有 '+pct(f.coverage)+' 达标。'+(aps.some(a=>a.floor===s.floors[f.i].id)?'试试以最弱楼层为选址目标。':'本层还没有设备，可试算增设一台的效果。'),act:'floor:'+f.i});
  if(c&&c.coverage<94)h.push({name:c.name+' 还有弱区',text:(s.floors.length>1?s.floors[c.floor].name+' · ':'')+pct(c.coverage)+' 达标，约一成位置低于 '+label(c.low)+' dBm。点开查看较弱位置。',act:'weakRoom:'+c.floor+':'+c.i});
  if(!h.length&&m.coverage<95)h.push({name:'找出覆盖薄弱处',text:'按当前门槛，约 '+fmt(area(s)*(100-m.coverage)/100)+' m² 未达标。可以先找出弱区，再试放路由器。',act:'weakFloor:'+f.i});
  if(!h.length)h.push({name:'预计覆盖较完整',text:p?'常用点都已达标。建议先实测「'+p.name+'」并记录门的开关状态。':'把书桌、床头等位置设为常用点，再到现场测量确认。',act:p?'path:'+p.i:'tool:targets'});
  return h;
 }
 function weakest(s,ctx,m,aps,index,room=null){
  const f=s.floors[index],r=room==null?null:f.rooms[room];
  const grid=E.gridFloor(s,f,1600).filter(p=>!r||R.inRect(p,r));
  if(r&&grid.length===0){
   for(let j=0;j<12;j++)for(let i=0;i<12;i++){
    const q={x:r.x+(i+.5)/12*r.w,y:r.y+(j+.5)/12*r.h,z:s.rx,floor:f.id};
    if(R.inside(f.outline,q))grid.push(q);
   }
  }
  const free=grid.filter(q=>R.freePosition(f,q,.22)&&!f.items.some(i=>i.block&&i.height>=s.rx&&R.inRect(q,i)));
  let best=Infinity,p=null;
  for(const q of free.length?free:grid){
   const v=E.at(ctx,aps,m.backs,q);
   if(v<best){best=v;p=q}
  }
  if(!p)throw Error('未在该区域找到室内位置，请检查房间边界。');
  return {...p,floor:f.id,z:s.rx};
 }
 const scenarios=(s,aps=s.aps)=>(node?require('./experiment.js'):Experiment).scenarios(s,aps);
 function directions(s,a,b){
  const x=b.x-a.x,y=b.y-a.y,parts=[];
  if(a.floor!==b.floor)return '从'+where(s,a)+' 移到 '+where(s,b);
  if(Math.abs(x)>=.005)parts.push((x>0?'向右':'向左')+fmt(Math.abs(x),2)+' m');
  if(Math.abs(y)>=.005)parts.push((y>0?'向下':'向上')+fmt(Math.abs(y),2)+' m');
  return parts.join('、')||'原位保留';
 }
 const differs=(a,b)=>a.length!==b.length||a.some((q,i)=>q.floor!==b[i].floor||R.dist(q,b[i])>.00001);
 function names(s,goal){
  if(goal?.startsWith('point:'))return s.targets[Number(goal.slice(6))]?.name+' 信号';
  return ({area:'全屋达标率',target:'最弱常用点',mean:'常用点加权平均',rooms:'房间加权达标率',floor:'最弱楼层达标率'})[goal]||'全屋达标率';
 }
 const percent=goal=>['area','rooms','floor'].includes(goal);
 const value=(m,goal)=>P.metric(m,goal)[0];
 const unit=(m,goal)=>percent(goal)?pct(value(m,goal)):label(value(m,goal))+' dBm';
 function change(a,b,pc=true){
  if(!Number.isFinite(a)||!Number.isFinite(b))return '—';
  const q=b-a;
  return Math.abs(q)<.05?'基本持平':(q>0?'+':'')+fmt(q)+(pc?' 个百分点':' dB');
 }
 // Geometric validity is enforced by Home. These are softer, practical
 // checks which may be intentional in a real residence and are never destructive.
 function audit(s,practical=false){
  const out=[],ids=new Map(s.floors.map((f,i)=>[f.id,i]));
  function add(f,name,why,kind=null,id=-1,priority=1,act=null){
   out.push({level:ids.get(f.id),floor:f.id,name,why,kind,id,priority,act});
  }
  function cuts(w,q){
   const pad=Math.min(.045,q.w*.18,q.h*.18),r={x:q.x+pad,y:q.y+pad,w:q.w-2*pad,h:q.h-2*pad};
   let left=0,right=1;
   for(const [k,d] of [['x','w'],['y','h']]){
    const change=w.b[k]-w.a[k];
    if(Math.abs(change)<1e-8){if(w.a[k]<r[k]||w.a[k]>r[k]+r[d])return false;continue}
    const a=(r[k]-w.a[k])/change,b=(r[k]+r[d]-w.a[k])/change;
    left=Math.max(left,Math.min(a,b));right=Math.min(right,Math.max(a,b));
   }
   return (right-left)*R.dist(w.a,w.b)>.04;
  }
  function overlap(a,b){
   return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  }
  s.aps.forEach((a,i)=>{
   const f=H.floorOf(s,a.floor);
   const info=P.review(s,a,s.aps,i);
   if(info.blocked)add(f,a.name+' · 检查摆位',info.blocked,'aps',i,3);
   else if(practical&&info.warnings.length)add(f,a.name+' · 摆放提醒',info.warnings.join(' '),'aps',i,1);
  });
  s.targets.forEach((p,i)=>{
   const f=H.floorOf(s,p.floor);
   if(R.solid(f,p))add(f,p.name+' · 位于墙内','建议把标记移到人实际停留的位置，墙中线附近的信号估算可能突变。','targets',i,3);
  });
  s.floors.forEach((f,n)=>{
   const below=s.floors[n-1];
   if(f.bg&&!f.walls.length)add(f,'底图还没有内墙','图片线条本身不产生信号损耗。可先提取直墙或手工补画。',null,-1,2,'trace');
   if(below){
    const a={...R.bounds(f.outline)},b={...R.bounds(below.outline)};
    a.x+=f.ox;a.y+=f.oy;b.x+=below.ox;b.y+=below.oy;
    if(!overlap(a,b))add(f,'上下楼层没有重叠','请核对楼层顺序、水平偏移和纵向偏移。',null,-1,3,'align');
   }
   f.items.forEach((p,i)=>{
    if(p.kind==='stairs'&&below&&!R.inside(below.outline,R.pt(p.x+p.w/2+f.ox-below.ox,p.y+p.h/2+f.oy-below.oy),true))
     add(f,'楼梯开口悬空','这个开口的中心不在楼下室内，请对齐楼层或移动开口。','items',i,3);
    if(p.kind!=='stairs'&&p.height>f.rise+.01)add(f,p.name+' · 比层高更高','计算已按本层层高截断。请核对离地高度和物品实际高度。','items',i);
    if(!['pillar','shaft','box','screen','glass'].includes(p.kind)&&f.walls.some(w=>cuts(w,p)))
     add(f,p.name+' · 横跨内墙','墙中线或门窗穿过这件设施。请检查摆放方向和尺寸。','items',i,2);
   });
   f.rooms.forEach((q,i)=>{
    if(!R.inBox(f.outline,q))add(f,q.name+' · 跨出外框','房间统计只覆盖外框以内。如果这不是预期结果，请缩小矩形。','rooms',i);
    const other=f.rooms.find((p,j)=>j<i&&overlap(p,q)>.03&&overlap(p,q)>Math.min(q.w*q.h,p.w*p.h)*.08);
    if(other)add(f,q.name+' · 与'+other.name+'重叠','重合部分将分别计入两个房间。全屋达标率只统计一次。','rooms',i);
   });
   f.sockets.forEach((q,i)=>{
    const reason=P.review(s,{...q,floor:f.id},[],-1).blocked;
    if(reason)
     add(f,'插座 '+(i+1)+' · 无法选址',reason+'请标在插座附近能实际安放设备的地方。','sockets',i,2);
   });
  });
  return out.sort((a,b)=>b.priority-a.priority||a.level-b.level);
 }
 function locate(s,a){
  const f=H.floorOf(s,a.floor),parts=[];
  if(!f)return '';
  const rooms=f.rooms.filter(r=>R.inRect(a,r)).sort((p,q)=>p.w*p.h-q.w*q.h);
  if(rooms.length)parts.push(rooms[0].name);
  const socket=Math.min(...f.sockets.map(q=>R.dist(a,q)));
  if(Number.isFinite(socket))parts.push(socket<.005?'位于标记插座处':'至最近标记插座直线 '+fmt(socket,2)+' m');
  else parts.push('本层尚未标记插座');
  return parts.join(' · ');
 }
 const strategy=q=>({move:'只挪现有设备',wired:'原位加有线节点',mesh:'原位加无线中继'})[q?.route]||'';
 function advice(s,r){
  if(!r?.decision)return '';
  const move=r.ranked.find(q=>q.route==='move'),extra=r.ranked.find(q=>q.route!=='move');
  if(!extra)return '只有移动方案可用。请先核对空闲插座和禁放区。';
  if(!move)return '未找到可用的移动方案。下面两种做法都保留现有设备的位置。';
  const a=move.score[0],b=extra.score[0],old=r.base.score[0],unit=percent(r.goal)?' 个百分点':' dB';
  if(move.stability&&extra.stability){
   const first=r.ranked[0];
   return '综合所选指标、摆放限制和位置偏移的影响，优先考虑「'+strategy(first)+'」。'+
    '图中数值按标记的位置计算。'+(first.route==='move'?'可先试用现有设备。':'加设备前请确认供电和回程。');
  }
  if(r.placement==='balanced'&&r.ranked[0].route==='move'&&b-a>.05)
   return '增设的信号指标更高，移动组的摆放条件更好。可以切换方案查看原因。';
  if(r.placement==='balanced'&&move.penalty<r.base.penalty-1e-6&&Math.abs(a-old)<.05&&b-a<.05)
   return '信号接近，挪动后摆放条件更好，建议先试挪动。';
  if(Math.max(a,b)-old<.05&&move.validCurrent)return '所选指标与原位基本持平。可以先保留原位，实测最常用的位置。';
  if(b-a<.05)return (!differs(s.aps,move.aps)?'保留现有位置':'先试着移动已有设备')+'。按所选指标，原位加一台的预计收益没有明显超过它。';
  const gain=fmt(b-a,1)+unit;
  const benefit=old>a?'移动方案受摆放条件限制。':'';
  const tied=r.ranked.filter(q=>q.route!=='move'&&Math.abs(q.score[0]-b)<.05).length>1;
  if(tied)return benefit+'原位加有线和无线节点的结果接近。按所选指标，比只挪高约 '+gain+'，可结合布线和回程再选。';
  return benefit+'按所选指标，'+strategy(extra)+'比只挪设备高 '+gain+'。'+(extra.route==='wired'?'请确认能否接网线，也可以看看无线方案。':'请检查新位置的无线回程。');
 }
 function toleranceBest(r){
  // Prefer the first ranked option in case of equal minima. Scores are
  // comparisons of the sampled perturbations, never an uncertainty bound.
  const a=r.ranked[0]?.sensitivity;
  if(!a?.count||a.goal!==r.goal)return -1;
  let best=0;
  for(const [i,q] of r.ranked.entries()){
   const t=q.sensitivity;
   if(t?.count&&t.goal===r.goal&&t.minStep===a.minStep&&t.maxStep===a.maxStep&&t.low>r.ranked[best].sensitivity.low+1e-8)best=i;
  }
  return r.ranked[best].sensitivity.low-a.low>=.05?best:-1;
 }
 const toleranceValue=(n,g)=>percent(g)?pct(n):fmt(n,1)+' dBm';
 function trialDistance(t,unit=' cm'){
  const min=t.minStep??t.delta??.25,max=t.maxStep??min;
  return fmt(min*100)+(max>min?'～'+fmt(max*100):'')+unit;
 }
 function stabilitySummary(r,index){
  const q=r.ranked[index],t=q.sensitivity,u=q.stability,g=r.goal;
  if(!u)return '';
  if(!u.txCount)return '设备周围没有合适的试移位置。先确认这里能否摆准。';
  let msg=(t.minStep<t.delta?'受台面限制，':'')+'设备试移 '+trialDistance(t,' 厘米')+'，'+u.txCount+' 个可行方向和标记位置中，最低为 '+toleranceValue(t.low,g)+'。';
  if(u.rxCount)msg+='常用点周围另测算了 '+u.rxCount+' 处。';
  if(index===0&&!r.decision&&!r.extended){
   const other=r.ranked.findIndex(c=>c.score[0]>q.score[0]+.05&&c.sensitivity?.count&&c.sensitivity.minStep===t.minStep&&
    c.sensitivity.low<t.low-.05&&c.stability?.loss>u.loss+.05);
   if(other>0){
    const alt=r.ranked[other];
    msg+='方案 '+(other+1)+' 在标记处更高，但试移后最低为 '+toleranceValue(alt.sensitivity.low,g)+'。';
   }
  }
  return msg;
 }
 function stabilityNote(o,goal){
  const t=o.stability;
  if(!t)return '';
  const unit=percent(goal)?' 个百分点':' dB';
  return '在入围方案中，优先考虑摆偏后变化小的位置。'+
   (o.sensitivity?.minStep!=null&&o.sensitivity.minStep<t.delta?'部分方向只能在同一台面上小幅试移，已保守计分。':'')+
   (t.txCount<t.txTotal?'有 '+(t.txTotal-t.txCount)+' 个方向不宜摆放，排序时保守估计。':'')+
   '本方案的稳定性扣分为 '+fmt(t.loss,2)+unit+'，只影响排序。图上显示标记位置的预测值。';
 }
 function toleranceNote(o){
  const t=o?.sensitivity;
  if(!t?.count)return '没有可行的试移位置，暂时无法判断摆放误差的影响。';
  const pos=t.weak,device=pos&&o.aps[pos.index];
  const dir=['右','右下','下','左下','左','左上','上','右上'];
  let detail='每次只挪一台 '+trialDistance(t)+'，共试了 '+t.count+' 个可行变化。全屋达标率约 '+pct(t.min)+' ～ '+pct(t.max)+'。';
  if(device&&value(o.stats,t.goal)-t.low>=.05)detail+='图中「'+device.name+'」向'+dir[pos.direction]+'挪时，所选指标降到 '+toleranceValue(t.low,t.goal)+'。';
  return detail;
 }
 return {trialDistance,stabilitySummary,stabilityNote,toleranceBest,toleranceNote,toleranceValue,locate,strategy,advice,audit,pct,area,where,rank,tips,weakest,scenarios,directions,differs,names,value,unit,percent,change};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Insights;
