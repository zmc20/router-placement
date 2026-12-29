'use strict';
// RF measurements. Training and prediction never require a DOM, files, caches, or a network.
// fit and correction are also loaded in the search worker. Resolve Home/G lazily for CSV and picking.
const Measure=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const home=()=>node?require('./home.js'):Home;
 const geo=()=>node?require('./geometry.js'):G;
 const MAX=500,EPS=1e-9,SITE_RADIUS=.25;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const mean=ns=>ns.length?ns.reduce((a,b)=>a+b,0)/ns.length:null;
 const planar=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const zOf=r=>r.z??1.1;
 const batchOf=r=>r.batch||'第一批';
 const revisionOf=r=>r.revision??0;
 const isCurrent=(s,r)=>revisionOf(r)>0&&r.revision===s.revision;
 const abs=Math.abs;
 const heading=a=>a.beam===360?0:((a.angle%360)+360)%360;
 const txKey=a=>[a.floor,a.x,a.y,a.z,a.power,heading(a),a.beam];
 function sameTx(a,b,tolerance=.15){
  return a.floor===b.floor&&Math.hypot(a.x-b.x,a.y-b.y,zOf(a)-zOf(b))<=tolerance+EPS
    &&a.power===b.power&&a.beam===b.beam&&heading(a)===heading(b);
 }
 function byReading(a,b){
  return cmp(a.floor,b.floor)||cmp(a.x,b.x)||cmp(a.y,b.y)||cmp(zOf(a),zOf(b))
    ||cmp(a.site||'',b.site||'')||cmp(batchOf(a),batchOf(b))||cmp(+!!a.holdout,+!!b.holdout)
    ||cmp(a.value,b.value)||cmp(a.ap,b.ap)||cmp(a.band,b.band)||cmp(revisionOf(a),revisionOf(b))
    ||cmp(+!!a.demo,+!!b.demo)||cmp(a.tx?JSON.stringify(txKey(a.tx)):'',b.tx?JSON.stringify(txKey(b.tx)):'')
    ||cmp(a.tx?.angle,b.tx?.angle);
 }
 function subset(s,index){
  const id=typeof index==='number'?s.aps[index]?.id:typeof index==='string'?index:index?.id;
  return s.samples.filter(r=>r.ap===id&&r.band===s.band);
 }
 // Stable connected components, not "first representative wins". Horizontal proximity is conservative:
 // measurements at different heights but the same location cannot leak across training and a test fold.
 // An explicit site ID may bridge coordinate jitter on the same floor; report over-wide groups.
 function groups(records){
  const rows=records.slice().sort(byReading);
  const ids=rows.map((_,i)=>i);
  function root(i){while(ids[i]!==i){ids[i]=ids[ids[i]];i=ids[i]}return i}
  function join(i,j){const a=root(i),b=root(j);if(a!==b)ids[Math.max(a,b)]=Math.min(a,b)}
  const blocks=new Map();
  for(let i=0;i<rows.length;i++){
   const a=rows[i],key=JSON.stringify([a.floor,a.ap,a.band,revisionOf(a),!!a.demo]);
   let block=blocks.get(key);
   if(!block){block={first:0,indices:[],named:new Map()};blocks.set(key,block)}
   if(a.site){
    if(block.named.has(a.site))join(i,block.named.get(a.site));
    else block.named.set(a.site,i);
   }
   // Rows are sorted by x on each floor. Only neighbours in this short strip need testing.
   while(block.first<block.indices.length&&a.x-rows[block.indices[block.first]].x>=SITE_RADIUS-EPS)block.first++;
   for(let k=block.first;k<block.indices.length;k++){
    const j=block.indices[k],b=rows[j];
    if((a.x-b.x)**2+(a.y-b.y)**2<(SITE_RADIUS-EPS)**2)join(i,j);
   }
   block.indices.push(i);
  }
  const components=new Map();
  for(let i=0;i<rows.length;i++){
   const j=root(i);if(!components.has(j))components.set(j,[]);
   components.get(j).push(rows[i]);
  }
  return [...components.values()].map(rs=>{
   let diameter=0,minZ=Infinity,maxZ=-Infinity;
   for(let i=0;i<rs.length;i++){
    const a=rs[i];minZ=Math.min(minZ,zOf(a));maxZ=Math.max(maxZ,zOf(a));
    for(let j=0;j<i;j++)diameter=Math.max(diameter,(a.x-rs[j].x)**2+(a.y-rs[j].y)**2);
   }
   const span=Math.sqrt(diameter);
   const names=[...new Set(rs.map(r=>r.site).filter(Boolean))].sort(cmp);
   return {floor:rs[0].floor,ap:rs[0].ap,band:rs[0].band,revision:revisionOf(rs[0]),
    x:mean(rs.map(a=>a.x)),y:mean(rs.map(a=>a.y)),z:mean(rs.map(zOf)),span,vertical:maxZ-minZ,
    wide:span>=SITE_RADIUS-EPS,site:names.length===1?names[0]:'',names,
    records:rs,holdout:rs.some(r=>r.holdout),count:rs.length};
  });
 }

 // The target is the residual (observed RSSI minus the direct model). Regularisation and correction
 // bounds intentionally match the original single-storey model for singleton groups.
 const features=link=>[1,link.l,Math.min(3,link.wall/12)];
 function correction(link,beta){
  if(!beta)return 0;
  return clamp(beta[0]+beta[1]*link.l+beta[2]*Math.min(3,link.wall/12),-15,15);
 }
 // Upper triangle of X'WX, followed by X'Wy. Site weights sum to one, independent of repeat count.
 function contribution(samples){
  const a=[0,0,0,0,0,0,0,0,0],w=1/samples.length;
  for(const sample of samples){
   const [u,v,z]=sample.x,y=clamp(sample.truth-sample.raw,-24,24);
   a[0]+=u*u*w;a[1]+=u*v*w;a[2]+=u*z*w;a[3]+=v*v*w;a[4]+=v*z*w;
   a[5]+=z*z*w;a[6]+=u*y*w;a[7]+=v*y*w;a[8]+=z*y*w;
  }
  return a;
 }
 function solve(total,skip){
  const a=skip?total.map((x,i)=>x-skip[i]):total;
  const m=[[a[0]+.5,a[1],a[2],a[6]],[a[1],a[3]+2,a[4],a[7]],[a[2],a[4],a[5]+3,a[8]]];
  for(let i=0;i<3;i++){
   const d=m[i][i];
   for(let j=i;j<=3;j++)m[i][j]/=d;
   for(let k=0;k<3;k++){
    if(k===i)continue;
    const t=m[k][i];
    for(let j=i;j<=3;j++)m[k][j]-=t*m[i][j];
   }
  }
  return m.map(r=>r[3]);
 }
 // For each point, repeated readings of a batch and transmitter setting are pooled separately.
 // If the AP moved, use each historical transmitter snapshot instead of today's position.
 function prepare(g,rs,direct){
  const conditions=new Map();
  for(const r of rs){
   const key=JSON.stringify([batchOf(r),zOf(r),...txKey(r.tx)]);
   if(!conditions.has(key))conditions.set(key,[]);
   const link=direct(r.tx,r);
   if(![link?.l,link?.wall,link?.raw].every(Number.isFinite))throw Error('测量位置无法计算。请检查发射设备和测点所在楼层。');
   conditions.get(key).push({x:features(link),raw:link.raw,truth:r.value});
  }
  const samples=[...conditions.values()].map(bin=>({
   x:[0,1,2].map(j=>mean(bin.map(v=>v.x[j]))),
   raw:mean(bin.map(v=>v.raw)),truth:mean(bin.map(v=>v.truth))
  }));
  const point=g.count===rs.length?g:{...g,x:mean(rs.map(r=>r.x)),y:mean(rs.map(r=>r.y)),z:mean(rs.map(zOf))};
  return {g:point,samples,info:contribution(samples),n:rs.length};
 }
 function assess(unit,beta){
  const {g,samples,n}=unit;
  const predictions=samples.map(r=>r.raw+(beta?clamp(r.x[0]*beta[0]+r.x[1]*beta[1]+r.x[2]*beta[2],-15,15):0));
  return {x:g.x,y:g.y,z:g.z,floor:g.floor,site:g.site,n,span:g.span,
   truth:mean(samples.map(r=>r.truth)),raw:mean(samples.map(r=>r.raw)),pred:mean(predictions),
   before:mean(samples.map(r=>abs(r.raw-r.truth))),after:mean(samples.map((r,i)=>abs(predictions[i]-r.truth)))};
 }
 function fit(s,ap,direct){
  const records=subset(s,ap),current=records.filter(r=>isCurrent(s,r));
  const wrongMix=current.some(r=>r.demo)&&current.some(r=>!r.demo);
  const clusters=groups(wrongMix?[]:current);
  let isolated=0,wide=0,trainingCount=0;
  const train=[],test=[];
  for(const g of clusters){
   if(g.wide)wide++;
   if(g.holdout){
    const separate=g.records.filter(r=>r.holdout);
    isolated+=g.count-separate.length;
    test.push(prepare(g,separate,direct));
   }else{
    trainingCount+=g.count;
    train.push(prepare(g,g.records,direct));
   }
  }
  const m=train.length,holdoutCount=test.length,stale=records.length-current.length;
  const maxSpan=clusters.reduce((span,g)=>Math.max(span,g.span),0);
  const total=Array(9).fill(0);
  for(const u of train)for(let i=0;i<9;i++)total[i]+=u.info[i];
  const beta=solve(total);
  const held=m>=2?train.map(u=>assess(u,solve(total,u.info))):[];
  const before=mean(held.map(r=>r.before)),after=mean(held.map(r=>r.after));
  const eligible=m>=4&&after+.05<before;
  const use=!!s.learn&&eligible;
  // The holdout is evaluated only AFTER eligibility. Its values cannot select a model or a location.
  const validation=test.map(u=>assess(u,m>=4?beta:null));
  const holdoutBefore=mean(validation.map(r=>r.before));
  const holdoutAfter=m>=4?mean(validation.map(r=>r.after)):null;
  const shifted=current.some(r=>!sameTx(r.tx,ap));
  const simulated=current.some(r=>r.demo);
  const reason=wrongMix?'模拟与真实记录混合，已暂停校准。':
   m<4?(m===0&&stale>0&&!current.length?'只有旧布局记录。请在当前布局补测。':'还需 '+(4-m)+' 个分散的训练地点。'):
   !eligible?'留点误差未充分降低，沿用基础模型。':
   !s.learn?'校准通过，当前已手动关闭修正。':simulated?'模拟数据校准通过，仅供演示。':'留点验证通过，正在使用实测修正。';
  return {beta,count:records.length,m,before,after,eligible,use,shifted,held,trainingCount,
   holdoutCount,holdoutBefore,holdoutAfter,holdoutApplied:use?holdoutAfter:holdoutBefore,
   validation,stale,isolated,wide,maxSpan,reason,wrongMix,simulated};
 }

 // Physical comparisons are labelled, explicit and directional. CSV order has no temporal meaning.
 function observations(s,i){
  return subset(s,i).filter(r=>!r.demo&&isCurrent(s,r));
 }
 function batches(s,i){
  return [...new Set(observations(s,i).map(batchOf))].sort(cmp);
 }
 function paired(s,i,from,to){
  const empty=reason=>({from,to,pairs:[],delta:null,uncertain:true,missing:0,ambiguous:0,spread:null,reason});
  if(!from||!to)return empty('请选择两个批次，前者为参考。');
  if(from===to)return empty('请选择不同的两个批次。');
  const data=observations(s,i).sort(byReading);
  const a=data.filter(r=>batchOf(r)===from),b=data.filter(r=>batchOf(r)===to);
  if(!a.length||!b.length)return empty('该设备与频段下没有这两批当前布局的实测记录。');
  for(const qs of [a,b]){
   if(qs.some(r=>!sameTx(r.tx,qs[0].tx,1e-6)))return empty('同一批次含不同的发射位置或设置。请先拆分批次。');
  }
  let missing=0,ambiguous=0;
  const pairs=[];
  for(const g of groups(a.concat(b))){
   const left=g.records.filter(r=>batchOf(r)===from),right=g.records.filter(r=>batchOf(r)===to);
   if(!left.length||!right.length){missing++;continue}
   // Do not compare different site labels or widely separated points as if they were co-located.
   if(g.wide||g.names.length>1||g.vertical>=SITE_RADIUS-EPS||
     left.some(p=>right.some(q=>Math.hypot(p.x-q.x,p.y-q.y,zOf(p)-zOf(q))>=SITE_RADIUS-EPS))){
    ambiguous++;missing++;continue;
   }
   const u=left.map(r=>r.value),v=right.map(r=>r.value),before=mean(u),after=mean(v),diff=after-before;
   const repeated=u.length>=2&&v.length>=2;
   const envelope=(values,average)=>Math.max(...values.map(x=>abs(x-average)));
   const spread=repeated?envelope(u,before)+envelope(v,after):null;
   pairs.push({x:g.x,y:g.y,z:g.z,floor:g.floor,site:g.site,before,after,diff,
    nBefore:u.length,nAfter:v.length,spread,uncertain:!repeated||abs(diff)<=spread+EPS});
  }
  if(!pairs.length){
   const reason=ambiguous?'测点名称、高度或跨度不一致，无法可靠配对。':'两个批次没有同一楼层的匹配测点。';
   return {...empty(reason),missing,ambiguous};
  }
  const delta=mean(pairs.map(p=>p.diff)),enough=pairs.every(p=>p.spread!=null);
  const spread=enough?mean(pairs.map(p=>p.spread)):null;
  const uncertain=!enough||abs(delta)<=spread+EPS;
  let reason=!enough?'有测点未在两批各测至少两次，变化仅作参考。':
   uncertain?'平均变化未超出重复读数的波动范围，暂不能区分。':'平均变化超过本轮重复读数的波动，仅代表已配对测点。';
  if(ambiguous)reason+=' 已跳过 '+ambiguous+' 组名称或范围有歧义的读数。';
  return {from,to,pairs,delta,uncertain,missing,ambiguous,spread,reason,
   beforeTx:{...a[0].tx},afterTx:{...b[0].tx},
   weakestBefore:Math.min(...pairs.map(q=>q.before)),weakestAfter:Math.min(...pairs.map(q=>q.after)),
   passBefore:pairs.filter(q=>q.before>=s.threshold).length,passAfter:pairs.filter(q=>q.after>=s.threshold).length};
 }

 // Prepare plausible, accessible sample positions once for live suggestions and the practice set.
 // No measured value from a holdout is used here.
 function prospects(s,i,candidates,powerFn,floorId){
  const R=geo(),a=s.aps[i];
  if(!a)return [];
  const floors=new Map(s.floors.map(f=>[f.id,{f,span:Math.min(7,Math.max(1,Math.sqrt(R.area(f.outline))*.4))}]));
  const points=[];
  for(const q of candidates){
   const floor=q.floor??floorId??a.floor;
   if(floorId!=null&&floor!==floorId)continue;
   const entry=floors.get(floor);
   if(!entry)continue;
   const {f,span}=entry,p={floor,x:q.x,y:q.y,z:q.z??s.rx};
   if(!Number.isFinite(p.z)||p.z<.1||p.z>f.rise-.05+EPS)continue;
   if(!R.freePosition(f,p,.3)||a.floor===floor&&planar(p,a)<.7)continue;
   if(f.items.some(item=>item.block&&item.height>=p.z&&R.inRect(p,item)))continue;
   const db=powerFn(p);
   if(!Number.isFinite(db))continue;
   const edge=Math.exp(-abs(db-s.threshold)/9);
   points.push({p,db,edge,span,room:f.rooms.find(q=>R.inRect(p,q))});
  }
  return points;
 }
 function choose(points,records){
  const R=geo(),on=new Map();
  for(const r of records){if(!on.has(r.floor))on.set(r.floor,[]);on.get(r.floor).push(r)}
  let best=null,bestScore=-Infinity;
  for(const {p,db,edge,span,room} of points){
   const used=on.get(p.floor)||[];
   let sep=Infinity;
   for(const r of used)sep=Math.min(sep,planar(p,r));
   if(sep<.55)continue;
   const untested=room&&!used.some(u=>R.inRect(u,room));
   const interest=untested?(.55+.45*room.weight/5):0;
   const value=.44*Math.min(1,sep/span)+.33*edge+.16*interest+.07/(used.length+1);
   if(value>bestScore+EPS||abs(value-bestScore)<=EPS&&best&&byReading(p,best)<0){
    bestScore=value;
    const reason=!used.length?'本层还没有读数。':untested?'优先测尚未覆盖的房间。':
     edge>.55?'接近达标门槛，适合检查临界区域。':'和已有测点相隔较远，能补充不同位置的读数。';
    best={...p,db,reason};
   }
  }
  return best;
 }
 function suggest(s,i,candidates,powerFn,floorId=null){
  const records=subset(s,i).filter(r=>isCurrent(s,r)&&!r.demo);
  return choose(prospects(s,i,candidates,powerFn,floorId),records);
 }

 // Exercise the interface with deterministic, labelled synthetic RSSI. Pass the UNCALIBRATED
 // model as powerFn. A known -5 dB bias and small fixed disturbances make this easy to inspect.
 function practice(s,i,candidates,powerFn){
  if(s.samples.some(r=>!r.demo))throw Error('当前项目有真实读数，请在空白副本中练习。');
  if(!s.aps[i])throw Error('请选择一台发射设备。');
  const points=prospects(s,i,candidates,powerFn,null).filter(q=>q.db>=-113&&q.db<=-10);
  const locations=[];
  for(const f of s.floors){
   const next=choose(points.filter(q=>q.p.floor===f.id),locations);
   if(next)locations.push(next);
  }
  while(locations.length<12){
   const next=choose(points,locations);
   if(!next)break;
   locations.push(next);
  }
  if(locations.length<4)throw Error('可用的分散测点不足 4 个，请换一个开阔些的户型练习。');
  const n=locations.length,train=n-Math.min(n-4,Math.floor(n/4));
  const noise=[.2,-.6,1.1,-1.3,.6,-.9,-.2,.8,.4,-1.2,1,.3];
  return locations.map((p,j)=>home().reading(s,i,p,Math.round(p.db-5+noise[j]),{
   batch:'校准练习',site:'模拟点'+(j+1),demo:true,holdout:j>=train
  }));
 }

 // A layout stamp helps detect unrelated files with the same human-readable revision number.
 // It is a typo/copying guard only, never proof of a measurement's authenticity.
 function layoutKey(s){
  const xy=p=>[p.x,p.y];
  const structure=s.floors.map(f=>[f.id,f.w,f.h,f.ox,f.oy,f.rise,f.slab,f.slabLoss,f.outer,f.outline.map(xy),
   f.walls.map(w=>[xy(w.a),xy(w.b),w.mat,w.cm,w.loss,w.gaps.map(g=>[g.t,g.width,g.kind])]),
   f.items.map(o=>[o.kind,o.x,o.y,o.w,o.h,o.height,o.loss,o.angle])]);
  const str=JSON.stringify(structure);
  let a=17,b=31;
  for(let i=0;i<str.length;i++){
   a=(Math.imul(a,31)+str.charCodeAt(i))>>>0;
   b=(Math.imul(b,37)+str.charCodeAt(str.length-1-i))>>>0;
  }
  return 'L1-'+a.toString(16)+'-'+b.toString(16);
 }
 const header='x_m,y_m,rssi_dbm,band_ghz,ap_index,tx_x_m,tx_y_m,power_dbm,angle_deg,beam_deg,simulated,ap_id,floor_id,z_m,tx_floor_id,tx_z_m,batch,site,holdout,revision,layout_key';
 const fields=header.split(','),widths=[3,4,5,11,fields.length];
 const template=()=>'\uFEFF'+fields.slice(0,5).join(',')+'\r\n';
 // Escape an initial apostrophe too. That makes this prefix protection reversible for literal names.
 const unsafe=/^[='@+\-＝＋－＠\s]/u;
 function quote(v){
  if(typeof v!=='string')return String(v);
  const t=unsafe.test(v)?"'"+v:v;
  return '"'+t.replace(/"/g,'""')+'"';
 }
 const decode=t=>t[0]==="'"&&unsafe.test(t.slice(1))?t.slice(1):t;
 function csv(s){
  const key=layoutKey(s);
  const rows=s.samples.map(r=>{
   const k=s.aps.findIndex(a=>a.id===r.ap)+1;
   if(!k)throw Error('有测量记录找不到对应设备，无法导出。');
   const t=r.tx;
   return [r.x,r.y,r.value,r.band,k,t.x,t.y,t.power,t.angle,t.beam,+!!r.demo,
    r.ap,r.floor,r.z,t.floor,t.z,batchOf(r),r.site||'',+!!r.holdout,revisionOf(r),key].map(quote).join(',');
  });
  return '\uFEFF'+[header,...rows].join('\r\n')+'\r\n';
 }
 // No schema field permits a newline. Parse only one physical line, retaining the original line
 // number for error messages. Recognise legacy comma, Chinese comma, semicolon and tab separators.
 function cells(line){
  const out=[];
  let k=0;
  const delimiter=c=>c===','||c==='，'||c===';'||c==='\t';
  for(;;){
   while(line[k]===' ')k++;
   let v='';
   if(line[k]==='"'){
    k++;
    let closed=false;
    while(k<line.length){
     const c=line[k++];
     if(c!=='"')v+=c;
     else if(line[k]==='"'){k++;v+='"'}
     else{closed=true;break}
    }
    if(!closed)throw Error('引号没有闭合。');
    while(line[k]===' ')k++;
    if(k<line.length&&!delimiter(line[k]))throw Error('引号后面多出了文字。');
   }else{
    const start=k;
    while(k<line.length&&!delimiter(line[k]))k++;
    v=line.slice(start,k).trim();
    if(v.includes('"'))throw Error('请用成对的双引号包住文字，内部双引号写两遍。');
   }
   if(/[\u0000-\u001f\u007f]/.test(v))throw Error('文字含控制字符。');
   out.push(v);
   if(out.length>fields.length)throw Error('列数太多，请检查分隔符。');
   if(k>=line.length)break;
   k++;
  }
  return out;
 }
 const decimal=/^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+\-]?\d+)?$/;
 function number(v,name){
  const t=v.trim();
  if(!decimal.test(t)||!Number.isFinite(+t))throw Error(name+'应填写数字。');
  return +t;
 }
 function flag(v,name){
  if(!/^[01]$/.test(v.trim()))throw Error(name+'应填写 0 或 1。');
  return v.trim()==='1';
 }
 function importCSV(s,text,opt={}){
  if(typeof opt==='number')opt={index:opt};
  if(typeof text!=='string'||text.length>1048576)throw Error('请使用不超过 1 MB 的 CSV 文件。');
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/),rows=[],lineNos=[],notes=new Set();
  const warn=t=>notes.add(t);
  const key=layoutKey(s);
  let expected=0,first=true;
  for(let n=0;n<lines.length;n++){
   if(!lines[n].trim())continue;
   try{
    const vs=cells(lines[n]),w=vs.length;
    if(!widths.includes(w))throw Error('仅支持 3、4、5、11 列，或完整的 '+fields.length+' 列。');
    if(first){
     first=false;
     if(/^x(?:_m)?$/i.test(vs[0])){
      const short=['x','y','rssi','band','ap'];
      if(vs.some((v,j)=>v.toLowerCase()!==fields[j]&&v.toLowerCase()!==short[j]))throw Error('列名或顺序不匹配，请按模板填写。');
      expected=w;continue;
     }
    }
    if(expected&&expected!==w)throw Error('本行列数和表头不一致。');
    if(rows.length>=MAX)throw Error('一次最多导入 '+MAX+' 条测量记录。');
    const full=w===fields.length;
    const index=w<5?(opt.index??0):number(vs[4],'设备序号')-1;
    if(!Number.isInteger(index)||index<0||index>=home().limits.aps)throw Error('设备序号超出范围，请从 1 开始编号。');
    const i=full?s.aps.findIndex(a=>a.id===decode(vs[11])):index;
    const ap=s.aps[i];
    if(!ap)throw Error(full?'找不到原设备编号，请打开对应项目。':'设备序号与项目不符。');
    if(i!==index)warn('设备顺序已经改变，按保存的设备编号匹配。');
    const p={x:number(vs[0],'横坐标'),y:number(vs[1],'纵坐标'),
     floor:full?decode(vs[12]):(opt.floor??ap.floor),z:full?number(vs[13],'接收高度'):s.rx};
    const r=home().reading(s,i,p,number(vs[2],'信号值'),{
     band:w<4?s.band:number(vs[3],'频段'),holdout:full?flag(vs[18],'留出标记'):!!opt.holdout,
     batch:full?decode(vs[16]):(opt.batch??(w===11?'旧版记录':'第一批')),site:full?decode(vs[17]):''
    });
    if(w>=11){
     r.demo=flag(vs[10],'模拟标记');
     r.tx={x:number(vs[5],'发射横坐标'),y:number(vs[6],'发射纵坐标'),
      power:number(vs[7],'发射功率'),angle:number(vs[8],'发射朝向'),beam:number(vs[9],'波束角'),
      floor:full?decode(vs[14]):p.floor,z:full?number(vs[15],'发射高度'):ap.z};
     if(full){
      const rev=number(vs[19],'户型修订号');
      if(!Number.isSafeInteger(rev)||rev<0)throw Error('户型修订号必须为非负整数。');
      if(vs[20]!==key||rev>s.revision){
       r.revision=0;
       warn('户型结构或修订号与当前项目不符，相关记录只作为历史保存。');
      }else r.revision=rev;
     }else{
      r.revision=opt.trustLegacy===true?s.revision:0;
      warn('旧版 11 列按原设备序号对应，发射和接收都按选定楼层与当前高度补齐。'+
       (r.revision?'请核对旧户型与当前结构是否一致。':'缺少原户型信息，只作为历史保存。'));
     }
    }else warn('简表按当前设备顺序、测量楼层和发射设置补齐，请核对现场设置。');
    if(r.band!==s.band)warn('含其他频段的读数，切换到相应频段后可查看。');
    if(!isCurrent(s,r)&&r.revision!==0)warn('含旧版户型的测量记录，当前不参与校准。');
    if(full&&r.revision===0&&vs[20]===key&&vs[19]==='0')warn('修订号为 0 的历史记录不参与校准。');
    if(rows.length&&!!rows[0].demo!==!!r.demo)throw Error('本次读数混合了模拟和真实数据，请分开导入。');
    rows.push(r);lineNos.push(n+1);
   }catch(e){throw Error('CSV 第 '+(n+1)+' 行，'+e.message)}
  }
  const plan=merge(s,rows,lineNos);
  // Repeats are legitimate independent observations. Only warn on an apparent file re-import.
  if(plan.kept>=plan.added&&plan.added>1){
   const counts=new Map();
   for(const r of plan.samples.slice(0,plan.kept)){
    const k=JSON.stringify(r);counts.set(k,(counts.get(k)||0)+1);
   }
   if(plan.records.every(r=>{
    const k=JSON.stringify(r),n=counts.get(k)||0;
    if(!n)return false;
    counts.set(k,n-1);return true;
   }))warn('本文件中的读数在项目中都已存在。继续会再次追加，请确认确实是重复测量。');
  }
  return {...plan,warnings:[...notes,...plan.warnings]};
 }
 // No side effects. Commit plan.samples only after the user accepts the preview.
 function merge(s,rows,lineNos=null){
  if(!Array.isArray(rows)||!rows.length)throw Error('没有可导入的读数。');
  const hasDemo=rows.some(q=>q?.demo),hasReal=rows.some(q=>!q?.demo);
  if(hasDemo&&hasReal)throw Error('本次读数混合了模拟和真实数据，请分开导入。');
  if(hasDemo&&s.samples.some(q=>!q.demo))throw Error('项目已有真实读数，请在其他项目中导入模拟数据。');
  const prev=hasReal?s.samples.filter(q=>!q.demo):s.samples,removed=s.samples.length-prev.length;
  if(prev.length+rows.length>MAX)throw Error('合并后共 '+(prev.length+rows.length)+' 条，超过 '+MAX+' 条上限。请先导出备份并清理旧读数。');
  const warnings=[];
  if(removed)warnings.push('确认后将移除 '+removed+' 条模拟记录，保留真实数据。');
  if(hasDemo)warnings.push('本批为模拟读数，只适合演示流程。');
  const validate=samples=>home().validate({...s,samples},{allowConflicts:true}).samples;
  let samples;
  try{samples=validate(prev.concat(rows))}
  catch(e){
   if(!lineNos)throw e;
   // Locate the earliest offending record on error without revalidating the floor plan for every row.
   let lo=0,hi=rows.length;
   while(lo+1<hi){
    const mid=(lo+hi)>>1;
    try{validate(prev.concat(rows.slice(0,mid)));lo=mid}catch(_){hi=mid}
   }
   throw Error('CSV 第 '+lineNos[hi-1]+' 行，'+e.message);
  }
  const records=samples.slice(prev.length);
  if(!hasDemo){
   const key=r=>JSON.stringify([r.ap,r.band,batchOf(r)]);
   const changed=new Set(records.filter(r=>isCurrent(s,r)).map(key)),first=new Map();
   for(const r of samples){
    if(!isCurrent(s,r))continue;
    const k=key(r);
    if(!changed.has(k))continue;
    if(!first.has(k))first.set(k,r.tx);
    else if(!sameTx(r.tx,first.get(k),1e-6)){
     warnings.push('同一批次内设备的发射设置发生过变化。请按设置拆分批次后再比较。');
     break;
    }
   }
  }
  return {samples,added:rows.length,kept:prev.length,removed,warnings,records};
 }
 const parse=(s,text,opt={})=>importCSV(s,text,opt).records;
 return {fit,correction,sameTx,groups,batches,paired,suggest,practice,header,template,csv,importCSV,parse,merge,layoutKey};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Measure;
