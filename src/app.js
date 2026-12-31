'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const {btn,esc,icon,tag,tool}=UI,{fmt,label}=Blueprint;
 const canvas=$('map'),map=Blueprint.makeSurface(canvas),panel=$('panel'),pop=$('popup');
 const store=Vault.create(),undo=[],redo=[],pictures=new Map();
 let s,v,ctx,stat,dialog,gestures,work=null,tid=0,toast=0,checkpoint=null,draftSaved=null,queued=false,protect=false,startPhoto=true;
 function fresh(id){
  return {floor:id,layers:{...Blueprint.defaults},tab:'view',mode:'plan',rotate:0,tool:'select',sel:null,
   cursor:null,points:[],wall:'brick',openKind:'door',openWidth:.9,item:'bed',angle:0,apType:'mesh',ghost:'',
   showLines:false,firstPin:false,resume:null,prefer:true,reflect:false,probe:null,pathIndex:null,goal:'area',scope:'all',only:false,cross:false,
   dataAP:0,batch:'第一批',holdout:false,from:'',to:'',suggest:null,results:null,rindex:0,original:false,busy:false};
 }
 const floor=()=>Home.floorOf(s,v.floor);
 // The orange marks describe the pixels of the displayed drawing only.
 const inkCache=new WeakMap(),placementCache=new WeakMap();
 function sitePlan(f){
  if(!placementCache.has(f))placementCache.set(f,Placement.prepare(f));
  return placementCache.get(f);
 }
 function inkHints(f){
  const photo=getBg(f);if(!photo)return [];
  if(!inkCache.has(f)){
   const {w,h,pic}=Vault.raster(photo);
   inkCache.set(f,WallWeight.onPlan(f,pic.getContext('2d').getImageData(0,0,w,h).data,w,h));
  }
  return inkCache.get(f);
 }
 const active=()=>v.results&&!v.original?v.results.ranked[v.rindex]:null;
 const shown=()=>active()?.stats||stat;
 const aps=()=>active()?.aps||s.aps;
 const ask=question=>window.confirm(question);
 function message(str,time=3550){
  clearTimeout(toast);const box=$('toast');
  if(!str){box.hidden=true;return}
  box.textContent=str;box.hidden=false;
  toast=setTimeout(()=>box.hidden=true,time);
 }
 function fail(e){message(e?.message||'无法完成操作，请核对输入。',5300)}
 function status(t){$('status').textContent=t;$('status').classList.toggle('green',t==='已存草稿')}
 function schedule(){
  if(!store.enabled){status(store.blocked?'草稿暂停':checkpoint===s?'仅本地':'未保存');return}
  const planned=s;
  store.schedule(planned,v.floor,(t,warn)=>{status(t);if(t==='已存草稿')draftSaved=planned;if(warn)message(warn,6400)});
 }
 function getBg(f){return f?.bg?pictures.get(f.bg.data)?.img||null:null}
 function fetchBg(f){
  if(!f?.bg)return Promise.resolve(null);
  const key=f.bg.data;if(pictures.has(key))return pictures.get(key).task;
  if(pictures.size>=10)pictures.delete(pictures.keys().next().value);
  const entry={img:null};pictures.set(key,entry);
  entry.task=Vault.loadImage(key).then(img=>{
   entry.img=img;if(v&&floor()?.bg?.data===key)draw();
   return img;
  }).catch(e=>{if(s?.floors.some(f=>f.bg?.data===key))message(e.message+' 底图没有显示，其他内容仍可编辑。');return null});
  return entry.task;
 }
 function calculate(){
  ctx=RF.setup(s);stat=RF.stats(s,ctx);
  for(const f of s.floors)if(f.bg)fetchBg(f);
 }
 function options(){
  const f=floor(),draft=['select','pan','vertices'].includes(v.tool)||v.mode==='stack'||v.results?null:{points:v.points,cursor:v.cursor,tool:v.tool};
  if(draft&&v.tool==='items'&&v.cursor)try{draft.item=Edit.itemAt(f,v.cursor,v.item,v.angle)}catch{}
  const pin=v.tool==='moveMain',photo=pin&&!!f.bg;
  const placing=pin||v.tool==='aps'||v.tool==='zones'||v.sel?.kind==='aps'||v.resume;
  const layers=pin?{...v.layers,heat:false,bg:true,items:true,labels:false,rooms:false,dim:false,points:false,data:false,wires:false}:v.layers;
  return {floor:f.id,mode:v.mode,rotate:v.rotate,layers,aps:aps(),sel:v.sel,
   placement:placing&&v.mode==='plan'?sitePlan(f):null,
   rawPlan:photo&&!v.showLines,firstPin:(pin&&v.firstPin)||v.resume?.firstPin,inkHints:photo&&v.showLines?inkHints(f):null,
   draft,getBg,reflect:v.reflect,probe:v.probe,pathIndex:v.pathIndex,vertices:v.tool==='vertices',
   dataAP:v.dataAP,history:v.tab==='data'&&!v.results,suggest:v.suggest,moves:!!active(),original:v.original,ghost:v.ghost!==''?s.floors[+v.ghost]?.id:null};
 }
 function draw(){
  if(!v)return;
  map.draw(s,ctx,shown(),options());$('ratio').textContent=Math.round(map.zoom*100)+'%';
 }
 function preview(t,sel){
  const affected=['aps','walls','gaps','items','vertices'].includes(sel.kind);
  const c=affected?RF.setup(t):ctx;
  const m=affected||sel.kind==='targets'?RF.stats(t,c,t.aps,RF.gridFor(t,300)):stat;
  map.draw(t,c,m,{...options(),...(sel.kind==='aps'?{placement:sitePlan(floor())}:{}),fast:true,aps:t.aps,sel});
 }
 function fitCanvas(){
  if(!v)return;
  const b=$('mapBox');
  map.resize(b.clientWidth,b.clientHeight,Math.min(2,window.devicePixelRatio||1));draw();
 }
 function cleanOptions(){
  if(!floor())v.floor=s.floors[0].id;
  if(v.ghost!==''&&(!s.floors[+v.ghost]||s.floors[+v.ghost].id===v.floor))v.ghost='';
  if(!s.aps[v.dataAP])v.dataAP=0;
  if(!UI.goals(s).some(([k])=>k===v.goal))v.goal='area';
  if(!UI.scopes(s).some(([k])=>String(k)===String(v.scope)))v.scope='all';
  if(v.sel&&!Edit.locate(s,floor(),v.sel))v.sel=null;
  const batches=Measure.batches(s,v.dataAP);
  if(!batches.includes(v.from))v.from='';
  if(!batches.includes(v.to))v.to='';
 }
 function showPlan(){
  if(window.innerWidth<=760)canvas.scrollIntoView({block:'center'});
 }
 function hints(){
  const k=v.tool,p=v.points,stack=v.mode==='stack';
  const tip=stack?'点楼层进入平面 · 纵向间距仅作示意':v.results?'查看建议与原位置，确认后再应用':v.probe?'紫色虚线为信号直达路径 · 点击其他位置继续分析':
   k==='moveMain'?(v.showLines?'橙色仅表示图上粗线 · 点室内放主路由':'点一下主路由所在的位置，立即看覆盖'):
   k==='aps'?'点图上空地放'+UI.nextRouter(s)+'，或点「自动选址」':
   k==='zones'?'在通道两端点两个对角，也可以拖出矩形':
   k==='items'&&v.item==='clutter'?'点一下放置杂物堆，再调大小和高度':
   k==='select'?v.sel?'拖动位置 · 在属性中精确调整':v.tab==='edit'?'选工具画墙或放家具，点已有物件可修改':v.tab==='devices'?'把路由器拖到实际位置，再标出常用点':'拖动蓝色路由器看变化，或点上方「自动选址」':UI.tipKeys[k];
  $('hint').innerHTML='<span>'+esc(tip)+'</span>';
  const bar=$('draftTools');let h='';
  if(k==='aps'&&!v.busy&&!stack){
   h=UI.connectionChoices(v);
  }else if(k!=='select'&&k!=='moveMain'&&!v.results&&!v.busy&&!stack){
   h='<b>'+esc(k==='items'?Catalog.items[v.item].name:k==='gaps'?G.openings[v.openKind]:UI.names[k])+'</b>';
   if(k==='walls')h+=' '+esc(G.materials[v.wall].name);
   if(k==='items')h+=btn('rotateTool','reset',v.angle+'°');
   if(p.length)h+=btn('stepBack','undo','退一点');
   if(k==='outline')h+=btn('finish','check','闭合外框','',p.length<3?'disabled':'');
   h+=btn('back','close',k==='walls'||k==='vertices'||k==='sockets'?'完成':'退出');
  }
  bar.hidden=!h;bar.innerHTML=h;
  const sw=$('compareSwitch');
  sw.hidden=!v.results;
  if(v.results)sw.innerHTML=btn('original','',v.results.temporary?'临时位置':'原位置',v.original?'on':'','aria-pressed="'+v.original+'"')+btn('proposed','',esc(UI.optionName(v.results,v.rindex)),!v.original?'on':'','aria-pressed="'+!v.original+'"');
 }
 function render(stay=false){
  if(protect){queued=true;return}
  queued=false;cleanOptions();
  const f=floor(),k=s.floors.indexOf(f),m=shown(),stack=v.mode==='stack';
  const focus=document.activeElement?.dataset?.field,was=panel.scrollTop;
  const details=stay?Array.from(panel.querySelectorAll('details')).map(x=>x.open):[];
  $('projectName').textContent=s.name;$('project').title=s.name+' · 示例与文件';
  $('undo').disabled=!undo.length||v.busy;$('redo').disabled=!redo.length||v.busy;
  $('floorTabs').innerHTML=s.floors.map((q,i)=>btn('floor:'+i,'',esc(Blueprint.shorten(q.name,8)),q===f?'on':'','title="'+esc(q.name)+'" aria-pressed="'+(q===f)+'"')).join('')+
    btn('floorAdd','plus','','icononly','aria-label="添加楼层" title="添加楼层" '+(s.floors.length===6?'disabled':''))+
    btn('levels','settings','','icononly','aria-label="管理楼层" title="管理楼层"');
  $('smallFloors').innerHTML=btn('chooseFloor','', '<span>'+esc(Blueprint.shorten(f.name,6))+'</span>'+icon('chev'),'floorPicker','aria-label="切换楼层，当前'+esc(f.name)+'"')+
    (!v.results?btn('floorAdd','plus','','icononly','aria-label="添加楼层" '+(s.floors.length===6?'disabled':'')):'');
  const current=$('floorTabs').querySelector('.on');
  if(current)$('floorTabs').scrollLeft=Math.max(0,current.offsetLeft-$('floorTabs').clientWidth/2+current.offsetWidth/2);
  $('modes').innerHTML=btn('mode:plan','room','平面',!stack?'on':'')+btn('mode:stack','layers','叠层',stack?'on':'');
  $('startPhoto').hidden=!!f.bg||v.busy||!!v.results;
  $('toolbar').innerHTML=UI.tools(v,s);
  $('mapBox').classList.toggle('placingMain',v.tool==='moveMain');
  $('autoPlace').hidden=!!v.results;
  $('simSwitch').hidden=!!v.results;
  $('enhanced').checked=!!s.enhanced;
  $('enhanced').disabled=v.busy;
  $('autoPlace').disabled=v.busy;
  $('autoPlace').title=v.tool==='aps'?'保留现有设备，预览新路由器的位置':'按当前目标比较摆放位置，应用前不会改动设备';
  $('toolbar').hidden=!!v.results&&!stack||v.busy;
  $('tabs').querySelectorAll('button').forEach(b=>{
   const yes=b.dataset.act==='tab:'+v.tab;b.classList.toggle('on',yes);b.setAttribute('aria-pressed',String(yes));b.disabled=v.busy;
  });
  $('ramp').style.background=Blueprint.ramp;$('tick').style.left=((s.threshold+90)*2)+'%';$('tick').title='达标 '+label(s.threshold)+' dBm';
  const heat=v.tool!=='moveMain'&&v.layers.heat;
  $('floorSize').textContent=(stack?'全屋 '+fmt(Insights.area(s))+' m²':fmt(f.w,2)+' × '+fmt(f.h,2)+' m · '+fmt(G.area(f.outline))+' m²')+'　'+(heat?(stack?'全屋':'本层')+' '+Insights.pct(stack?m.coverage:m.floors[k].coverage):'热力图已关');
  $('legend').classList.toggle('noheat',!heat);
  $('tip').hidden=true;hints();
  panel.innerHTML=UI.content(s,v,m,ctx);$('footActions').innerHTML=UI.foot(s,v);
  if(stay)Array.from(panel.querySelectorAll('details')).forEach((q,i)=>{if(i<details.length)q.open=details[i]});
  panel.scrollTop=stay?was:0;
  if(focus&&stay){
   const found=Array.from(document.querySelectorAll('#panel [data-field],#footActions [data-field]')).find(q=>q.dataset.field===focus);
   if(found&&found.type!=='range'&&found.type!=='checkbox')found.focus({preventScroll:true});
  }
  const ratio=Math.min(2,window.devicePixelRatio||1);
  if(map.width!==$('mapBox').clientWidth||map.height!==$('mapBox').clientHeight)fitCanvas();else draw();
 }
 function snapshot(){
  return {s,floor:v.floor,tab:v.tab,layers:{...v.layers},dataAP:v.dataAP,batch:v.batch,mode:v.mode,example:v.example,
   pin:v.tool==='moveMain',firstPin:v.firstPin,showLines:v.showLines,prefer:v.prefer,resume:v.resume,tool:v.tool,item:v.item,sel:v.sel};
 }
 function push(history,item){
  history.push(item);
  // Bound both action count and distinct embedded-picture payloads.
  let bytes=0,cuts=new Set();
  for(let i=history.length-1;i>=0;i--){
   for(const f of history[i].s.floors)if(f.bg&&!cuts.has(f.bg.data)){cuts.add(f.bg.data);bytes+=f.bg.data.length}
   if(bytes>44000000||history.length-i>65){history.splice(0,i+1);break}
  }
 }
 function historyStep(back){
  if(v.busy)return;
  const from=back?undo:redo,to=back?redo:undo;
  if(!from.length)return;
  const old=from.pop(),id=old.floor,fit=old.s!==s&&(id!==v.floor||!Home.floorOf(old.s,v.floor)||Home.floorOf(old.s,v.floor).w!==floor().w||old.mode!==v.mode);
  push(to,snapshot());s=old.s;v={...fresh(id),tab:old.tab,layers:{...old.layers},dataAP:old.dataAP,batch:old.batch,mode:old.mode,example:old.example};
  v.prefer=old.prefer;
  if(old.resume){v.resume=old.resume;v.tool=old.tool;v.item=old.item;v.sel=old.sel}
  if(old.pin){v.tool='moveMain';v.firstPin=old.firstPin;v.showLines=old.showLines}
  if(fit)map.fit();
  calculate();schedule();render();message(back?'已撤销上一步。':'已恢复上一步。',1700);
 }
 function clearState(){
  v.showLines=false;v.firstPin=false;v.resume=null;
  v.sel=null;v.probe=null;v.pathIndex=null;v.suggest=null;v.points=[];v.cursor=null;v.tool='select';v.results=null;v.rindex=0;v.original=false;
 }
 function apply(t,o={}){
  if(v.busy)throw Error('请先结束本次选址。');
  let next;
  if(o.strict)next=Home.validate(t);
  else{
   const {s:candidate,moves}=Edit.repair(t);
   if(moves.length&&!o.firstPin&&!ask('这次编辑会使设备压墙或移出外框。是否一并调整以下设备？\n\n'+moves.join('\n'))){draw();return false}
   next=candidate;
  }
  let siteWarning='';
  if(o.sel?.kind==='aps'||o.showHeat){
   const i=o.sel?.kind==='aps'?o.sel.i:0,q=next.aps[i],old=s.aps[i];
   const moved=q&&(!old||q.floor!==old.floor||G.dist(q,old)>1e-8||o.showHeat);
   if(q&&(moved||q.z!==old?.z)){
    const info=PlanSearch.review(next,q,next.aps,i);
    if(info.blocked&&moved)throw Error(info.blocked);
    siteWarning=info.blocked||info.warnings[0]||'';
   }
  }
  if(next.revision!==s.revision&&s.samples.some(q=>q.revision===s.revision&&!q.demo)&&!o.confirmed&&
    !ask('本次编辑会改变实际户型，当前测量记录将保留为历史，不再参与校准。确定继续吗？')){draw();return false}
  push(undo,snapshot());redo.length=0;
  const prev=s,oldMode=v.mode,resume=v.resume;s=next;clearState();
  if(resume&&['zones','items'].includes(o.sel?.kind))v.resume=resume;
  const dataIndex=s.aps.findIndex(a=>a.id===prev.aps[v.dataAP]?.id);
  if(next.band!==prev.band||s.revision!==prev.revision||dataIndex<0){v.from='';v.to=''}
  v.dataAP=Math.max(0,dataIndex);
  if(v.ghost!==''){
   const ref=prev.floors[+v.ghost]?.id,current=s.floors.findIndex(q=>q.id===ref);
   v.ghost=current<0||ref===v.floor?'':String(current);
  }
  if(s.targets.length!==prev.targets.length&&v.goal.startsWith('point:'))v.goal='area';
  if(s.aps.length!==prev.aps.length||prev.aps.some((a,i)=>a.id!==s.aps[i]?.id))v.scope='all';
  if(o.floor&&o.floor!==v.floor){v.floor=o.floor;v.ghost='';map.fit()}
  if(o.tab)v.tab=o.tab;
  v.sel=o.sel||null;v.tool=o.tool||'select';v.points=o.points||[];
  if(o.fit||o.sel||v.tool!=='select')v.mode='plan';
  if(o.fit||v.mode!==oldMode)map.fit();
  if(o.firstPin){
   v.firstPin=true;v.layers.labels=false;v.layers.rooms=false;v.layers.bg=true;
  }
  if(o.showHeat)v.layers.heat=true;
  if(o.showRooms||v.sel?.kind==='rooms')v.layers.rooms=true;
  if(o.showItems)v.layers.items=true;
  calculate();schedule();render(o.stay);
  if(siteWarning||o.notice)message(siteWarning||o.notice);
  if(o.firstPin||o.showHeat)showPlan();
  return true;
 }
 function replace(input,notice='',tab='view',imported=false,example=false){
  if(v.busy)throw Error('请先结束本次选址。');
  const t=Home.validate(input);
  if(s!==checkpoint&&(!store.enabled||s!==draftSaved)&&!ask('当前项目还没有保存为文件。确定切换吗？可用撤销返回，若开启本机草稿也会同步替换。'))return false;
  if(store.enabled&&s===draftSaved&&s!==checkpoint&&!ask('本机只保留一份草稿。切换后旧草稿会被替换，是否继续？'))return false;
  push(undo,snapshot());redo.length=0;s=t;v=fresh(s.floors[0].id);v.tab=tab;v.example=example;
  if(imported)checkpoint=s;
  map.fit();calculate();schedule();render();
  if(notice)message(notice);
  return true;
 }
 function setFloor(i,{mode='plan',keepProbe=false,tab=null}={}){
  const f=s.floors[+i];if(!f)return;
  if(!keepProbe){v.probe=null;v.pathIndex=null}
  v.resume=null;v.sel=null;v.tool=v.tool==='aps'&&mode==='plan'&&!tab?'aps':'select';v.points=[];v.cursor=null;v.suggest=null;v.ghost='';
  v.floor=f.id;v.mode=mode;if(tab)v.tab=tab;map.fit();render(!!v.results||keepProbe);
 }
 function setTool(k){
  if(k==='moveMain'){
   if(s.aps[0].locked)throw Error('主路由已锁定，请先在设备页点主路由解除锁定。');
   if(s.aps[0].floor!==v.floor)throw Error('请先切换到主路由所在楼层。');
  }
  if(k==='aps'&&s.aps.length>=Home.limits.aps)throw Error('最多可以放 8 台路由器。');
  message('');
  if(k==='items'&&!Catalog.items[v.item])v.item='bed';
  const same=k===v.tool;
  clearState();v.tool=k;
  if(v.mode==='stack'&&k!=='pan'){v.mode='plan';map.fit()}
  if(k==='items')v.layers.items=true;
  if(k==='sockets')v.layers.sockets=true;
  if(k==='rooms')v.layers.rooms=true;
  if(k==='samples')v.layers.data=true;
  if(k==='targets')v.layers.points=true;
  if(k==='labels')v.layers.labels=true;
  if(!['select','pan'].includes(k))v.tab=k==='samples'?'data':k==='aps'||k==='targets'||k==='moveMain'?'devices':k==='probe'?'view':'edit';
  if(k==='probe')v.layers.heat=true;
  render(same);
  if(k!=='select')showPlan();
 }
 function select(h,vertex=false){
  const q=Edit.locate(s,floor(),h);if(!q)return;
  clearState();
  if(q.floor&&v.floor!==q.floor){v.floor=q.floor;v.ghost='';map.fit()}
  if(v.mode==='stack')map.fit();
  v.mode='plan';v.sel={...h};
  if(vertex||h.kind==='vertices')v.tool='vertices';
  v.tab=['aps','targets'].includes(h.kind)?'devices':h.kind==='samples'?'data':'edit';
  if(h.kind==='samples'){v.layers.data=true;v.dataAP=Math.max(0,s.aps.findIndex(a=>a.id===q.ap))}
  if(h.kind==='rooms')v.layers.rooms=true;
  if(['sockets','items','labels'].includes(h.kind))v.layers[h.kind]=true;
  if(h.kind==='targets')v.layers.points=true;
  render();
 }
 function inspect(p){
  if(!p||!Home.floorOf(s,p.floor))throw Error('请在室内选择一点。');
  if(v.floor!==p.floor||v.mode==='stack'){map.fit();v.ghost=''}
  clearState();v.probe={...p};v.tab='view';v.mode='plan';v.floor=p.floor;v.tool='probe';v.layers.heat=true;render();
 }
 function change(k,value){
  const [scope,param]=k.split('.');
  if(scope==='layers'){
   v.layers[param]=value;
   if(value&&['weak','line'].includes(param))v.layers.heat=true;
   if(value&&param==='rooms')v.layers.labels=true;
   if(!value&&param==='heat'){v.layers.weak=false;v.layers.line=false}
   render(true);return;
  }
  if(scope==='v'){
   if(param==='probeZ'){v.probe.z=value;render(true);return}
   if(param==='dataAP'){v.from='';v.to='';v.suggest=null;value=Number(value)}
   if(param==='batch'&&!value)throw Error('请给新批次起一个名称。');
   v[param]=value;
   if(param==='only'&&value)v.layers.sockets=true;
   if(param==='only'&&value&&!s.floors.some(f=>f.sockets.length))message('还没有插座，请使用“更多 → 插座”标出可放设备的位置。');
   render(true);return;
  }
  const sel=v.sel,old=scope==='obj'?Edit.locate(s,floor(),sel)?.[param]:scope==='global'?s[param]:floor()[param];
  if(old===value)return;
  if(scope==='obj'&&param==='kind'&&sel?.kind==='items'){
   const t=Home.clone(s),items=Home.floorOf(t,v.floor).items;
   items[sel.i]=UI.reclass(items[sel.i],value);t.revision++;
   if(!apply(t,{sel,tool:v.tool,stay:true,showItems:true}))render(true);
   return;
  }
  const t=Edit.field(s,v,k,value),q=Edit.locate(t,Home.floorOf(t,v.floor),sel);
  if(k==='global.enhanced'){
   // Only the RF model changes. Keep the current drawing, probe, original
   // photo, map zoom and temporary router untouched for a direct comparison.
   if(v.busy||v.results)throw Error('请先退出选址。');
   const next=Home.validate(t),pristine=v.example&&s===checkpoint;
   push(undo,snapshot());redo.length=0;s=next;v.suggest=null;
   if(pristine)checkpoint=s;
   calculate();schedule();render(true);
   message(value?'已开启门洞绕射和稳定选址。实测校准可选。':'已恢复普通模拟，读数会保留。');
   return;
  }
  const ok=apply(t,{sel,tool:v.tool,stay:true,floor:q?.floor||v.floor,strict:scope==='obj'&&sel?.kind==='aps'});
  if(!ok)render(true);
 }
 function dropObject(){
  const h=v.sel;if(!h)return;
  const q=Edit.locate(s,floor(),h);
  const t=Edit.erase(s,v.floor,h);
  const count=s.samples.length-t.samples.length;
  if((h.kind==='aps'||h.kind==='walls'&&q.gaps.length||h.kind==='samples')&&!ask('删除这项内容'+(count&&h.kind!=='samples'?'及关联的 '+count+' 条测量记录':'')+(h.kind==='walls'?'和墙上门窗':'')+'吗？可以撤销。'))return;
  apply(t,{notice:'已删除，可以撤销。',tool:h.kind==='vertices'?'vertices':'select'});
 }
 function duplicate(){
  const t=Home.clone(s),f=Home.floorOf(t,v.floor),a=Edit.locate(t,f,v.sel);
  const tryPos=[[a.w+.1,0],[-a.w-.1,0],[0,a.h+.1],[0,-a.h-.1],[.24,.24],[-.24,-.24],[.12,-.12]];
  const seq=tryPos.map(([x,y])=>({...a,x:a.x+x,y:a.y+y})).filter(q=>G.inBox(f.outline,q));
  if(!seq.length)throw Error('附近没有空间，请从设施面板另选位置添加。');
  const q=seq.find(q=>!f.items.some(r=>q.x<r.x+r.w&&q.x+q.w>r.x&&q.y<r.y+r.h&&q.y+q.h>r.y))||seq[0];
  const i=f.items.push(q)-1;t.revision++;
  apply(t,{sel:{kind:'items',i},notice:'已复制，可拖到合适位置。'});
 }
 function removeLevel(i){
  const {t,floor:id}=Edit.floorDelete(s,s.floors[i].id);
  const n=s.aps.length-t.aps.length,k=s.samples.length-t.samples.length;
  if(ask('确认删除「'+s.floors[i].name+'」及本层物品、'+n+' 台设备、'+(s.targets.length-t.targets.length)+' 个常用点、'+k+' 条相关读数吗？其他读数将转为历史记录。')){
   apply(t,{floor:id,tab:'edit',fit:true,confirmed:true,notice:'楼层已删除，可撤销。'});
  }
 }
 function reorder(i,d){
  const t=Home.clone(s),to=i+d;if(!t.floors[to])return;
  [t.floors[i],t.floors[to]]=[t.floors[to],t.floors[i]];t.revision++;
  if(apply(t,{tab:'edit',notice:'楼层顺序已更新。'}))dialog.manageLevels();
 }
 function merge(plan,confirmed=false){
  if(!confirmed&&plan.warnings?.length&&!ask(plan.warnings.join('\n')+'\n\n确认继续吗？'))return false;
  return apply({...s,samples:plan.samples},{tab:'data',notice:'已加入 '+plan.added+' 条记录。'});
 }
 function practice(){
  if(s.samples.some(q=>!q.demo))throw Error('请在空白实测项目中体验练习。');
  if(s.samples.length&&!ask('移除现有的模拟记录，生成一组新的练习数据？'))return;
  const i=v.dataAP,t={...s,samples:[]},raw=RF.setup(t);
  const data=Measure.practice(t,i,RF.gridFor(t,900),p=>RF.power(raw,s.aps[i],i,p));
  const plan=Measure.merge(t,data);
  v.layers.data=true;apply({...t,samples:plan.samples},{tab:'data',notice:'已加入 '+plan.added+' 条模拟读数，仅供练习。'});
 }
 function walkGrid(){
  const f=floor(),img=getBg(f),grid=RF.gridFloor(s,f,750);
  let picture;
  if(img){
   const cv=document.createElement('canvas'),scale=Math.min(52,1024/Math.max(f.w,f.h));
   cv.width=Math.ceil(f.w*scale);cv.height=Math.ceil(f.h*scale);
   const c=cv.getContext('2d');
   c.drawImage(img,0,0,cv.width,cv.height);
   picture=c.getImageData(0,0,cv.width,cv.height);
  }
  return Measure.walkGrid(s,f,grid,picture);
 }
 function suggest(){
  const i=v.dataAP,p=Measure.suggest(s,i,s.enhanced?walkGrid():RF.gridFor(s,900),q=>RF.power(ctx,s.aps[i],i,q,!!s.enhanced),v.floor);
  if(!p)throw Error('本层没有找到适合的新测点。可以换楼层或手动点图记录。');
  if(v.mode==='stack')map.fit();
  v.mode='plan';v.layers.data=true;v.suggest=p;v.tool='select';v.tab='data';render(true);
 }
 function hidePopup(){
  if(pop.hidden)return false;pop.hidden=true;pop.innerHTML='';pop.dataset.owner='';return true;
 }
 function popup(anchor,html,id=''){
  if(id&&pop.dataset.owner===id&&!pop.hidden){hidePopup();return}
  pop.dataset.owner=id;
  pop.innerHTML=html;pop.hidden=false;pop.style.left='6px';pop.style.top='6px';pop.scrollTop=0;
  const rect=(anchor||$('project')).getBoundingClientRect(),b=pop.getBoundingClientRect();
  const x=G.clamp(rect.left,7,Math.max(7,innerWidth-b.width-7));
  const y=rect.bottom+7+b.height<innerHeight?rect.bottom+7:Math.max(7,Math.min(innerHeight-b.height-7,rect.top-7-b.height));
  pop.style.left=x+'px';pop.style.top=y+'px';
 }
 function files(){
  return btn('new','plus','新建户型')+btn('examples','grid','户型示例')+btn('rename','edit','修改项目名')+'<hr>'+
    btn('openFiles','import','导入图片、项目或读数')+btn('save','save','保存项目 JSON')+btn('export','export','导出图与报告')+
    btn('audit','check','检查户型与摆放')+'<hr>'+btn('privacy','lock','本机草稿与隐私')+btn('help','help','使用指南');
 }
 function stop(){
  tid++;if(work){work.terminate();work=null}
  v.busy=false;
 }
 function searchContext(){
  const adding=v.tool==='aps'||v.resume?.tool==='aps';
  return {adding,scope:adding?'add':v.scope,connection:v.apType,floor:v.floor,
   temporary:!!((v.tool==='moveMain'&&v.firstPin)||v.resume?.firstPin)};
 }
 let lastSearch=null;
 function run(sites=null,request=null){
  if(v.busy)return;
  cleanOptions();
  request=request||searchContext();
  const {temporary,adding,scope,connection}=request;
  if(!s.aps.some(a=>!a.locked)&&scope!=='add'){dialog.constraints();return}
  if(!sites&&v.only&&!s.floors.some(f=>f.sockets.length))throw Error('请先标记插座，或取消“仅限插座位置”。');
  const opt={goal:v.goal,placement:v.prefer?'balanced':'signal',sockets:sites?false:v.only,crossFloors:v.cross&&s.floors.length>1,
    floor:request.floor,index:['all','add','compare'].includes(scope)?null:+scope,extend:scope==='add',decide:scope==='compare'};
  if(sites)opt.sites=sites;
  const previous=sites&&v.results?{results:v.results,rindex:v.rindex,original:v.original}:null;
  message('');clearState();v.busy=true;v.tab='view';v.layers.heat=true;render();
  showPlan();
  const runID=++tid;
  const progress=n=>{if(runID===tid&&$('checks'))$('checks').textContent='已评估 '+n.toLocaleString('zh-CN')+' 个位置组合…'};
  function done(result,e){
   if(runID!==tid)return;
   stop();
   if(e){
    if(previous)Object.assign(v,previous);
    render();
    if(sites)dialog.pickSites(request,sites,e.message);else fail(e);
    return;
   }
   lastSearch=request;
   // Never offer a bare patch of floor as an installation when a photo
   // shows cabinets but all of them are physically too small.
   if(result.preferSurface&&!result.extended&&!result.decision&&s.aps.length===1&&
      !result.ranked.some(q=>q.supported)&&!result.only){
    const f=Home.floorOf(s,result.ranked[0].aps[0].floor);
    const tv=f.items.filter(t=>t.kind==='tv'&&!t.block);
    if(f.bg&&tv.length&&tv.every(Placement.tooSmall)){
     if(temporary){v.tool='moveMain';v.firstPin=true}
     render();
     dialog.pickSites(request,[],'','按约 20 × 15 厘米的机身估计，电视柜两端放不下，图中也没找到其他合适的台面。');
     return;
    }
   }
   v.results=temporary?{...result,temporary:true}:result;v.original=false;
   v.rindex=adding?Math.max(0,result.ranked.findIndex(q=>q.aps.at(-1).type===connection)):0;
   const proposed=result.ranked[v.rindex].aps;
   if(v.mode==='plan'&&!proposed.some((a,i)=>a.floor===v.floor&&(!s.aps[i]||Insights.differs([a],[s.aps[i]])))){
    const moved=proposed.find((a,i)=>!s.aps[i]||Insights.differs([a],[s.aps[i]]));
    if(moved){v.floor=moved.floor;map.fit()}
   }
   render();
  }
  function local(){
   if(runID!==tid)return;
   if(work){work.terminate();work=null}
   const complex=s.floors.reduce((n,f)=>n+f.walls.length+f.items.length,0)*s.aps.length>450;
   if(complex&&!ask('浏览器不支持后台计算，改用快速搜索可能短暂占用页面。是否继续？')){stop();render();return}
   setTimeout(()=>{
    if(runID!==tid)return;
    try{done((opt.decide?PlanSearch.decide:opt.extend?PlanSearch.extend:PlanSearch.run)(s,{...opt,quick:complex},progress))}
    catch(e){done(null,e)}
   },30);
  }
  let url;
  try{
   const src=Array.from(document.querySelectorAll('script[data-worker]')).map(el=>el.textContent).join('\n;\n')+
    '\n;self.onmessage=function(ev){const {s,opt}=ev.data;try{const result=(opt.decide?PlanSearch.decide:opt.extend?PlanSearch.extend:PlanSearch.run)(s,opt,n=>postMessage({n}));postMessage({result})}catch(err){postMessage({err:err.message})}};';
   url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
   work=new Worker(url);
   work.onmessage=e=>{const d=e.data;if(d.n!=null)progress(d.n);else done(d.result,d.err?Error(d.err):null)};
   work.onerror=e=>{e.preventDefault();local()};
   work.onmessageerror=()=>done(null,Error('无法读取后台结果。请重新计算。'));
   const light={...s,floors:s.floors.map(f=>({...f,hasImage:!!f.bg,bg:null}))};
   work.postMessage({s:light,opt});
  }catch{local()}
  finally{if(url)URL.revokeObjectURL(url)}
 }
 function accept(){
  if(!v.results)return;
  if(v.original){v.original=false;render(true);return}
  const q=v.results.ranked[v.rindex];
  if(!Insights.differs(s.aps,q.aps)){clearState();render();showPlan();return}
  const worsens=stat.targets.reduce((n,z,i)=>n+(q.stats.targets[i]<s.threshold&&z>=s.threshold?1:0),0);
  if((worsens||q.stats.coverage<stat.coverage-.05)&&!ask('此方案'+(worsens?'会让 '+worsens+' 个原先达标的常用点低于门槛':'会使全屋达标率下降')+'。确认仍要应用吗？'))return;
  const added=q.aps.length>s.aps.length;
  if(apply({...s,aps:q.aps},{strict:true,tab:'view',notice:added?'已添加路由器，其他设备位置保持不变。':'已应用方案。可撤销，建议现场复测。'})){
   v.scope='all';showPlan();
  }
 }
 async function openFile(file,kind){
  if(!file)return;
  if(kind==='image'){const img=await Vault.readPhoto(file);dialog.photo(img,startPhoto);return}
  if(file.size>(kind==='csv'?2400000:32000000))throw Error('文件过大，请先检查文件类型。');
  const data=await file.text();
  if(kind==='csv'){dialog.csv(data);return}
  const doc=Vault.restore(data,{allowConflicts:true});
  const locked=Home.conflicts(doc.s).filter(o=>o.ap.locked).map(o=>o.index);
  if(locked.length&&!ask('文件中已锁定的「'+locked.map(i=>doc.s.aps[i].name).join('、')+'」与墙体或外框冲突。允许仅在导入副本中临时解锁，并预览修复位置吗？原文件不会更改，确认后位置将重新锁定。'))return;
  for(const i of locked)doc.s.aps[i].locked=false;
  const plan=Edit.repair(doc.s);
  for(const i of locked)plan.s.aps[i].locked=true;
  if(plan.moves.length&&!ask('导入时发现设备压墙。是否按以下方式修复后打开？\n'+plan.moves.join('\n')))return;
  replace(plan.s,doc.legacy?'已导入旧版。旧家具按原有设置保留为无损耗装饰。':'项目已打开。','view',!plan.moves.length&&!doc.legacy);
 }
 function download(project=s,label='户型项目'){
  Vault.download(Vault.body(project),'application/json',Vault.safeName(s.name)+'-'+Vault.safeName(label)+'.json');
  if(project===s){
   checkpoint=s;if(!store.enabled)status('已导出');
   message('已请求下载「'+label+'」。下次可从「导入」继续编辑。');
  }else message('已请求下载建议副本。当前项目仍在比较，未应用建议。');
 }
 async function exportView(key){
  const initial=s,shownResult=v.results;
  const show=v.layers.bg&&s.floors.some(f=>f.bg);
  if(show)await Promise.all(s.floors.map(fetchBg));
  if(s!==initial||v.results!==shownResult)throw Error('导出期间方案发生变化，请重新导出。');
  if(key==='report')Report.print(A);else{await Report.save(A,key==='comparePng');message('已生成高清图片。')}
 }
 function mode(k){
  v.mode=k;v.sel=null;v.suggest=null;v.probe=null;v.pathIndex=null;v.cursor=null;v.tool='select';v.points=[];map.fit();render(true);
 }
 function back(){
  const previous=v.tool,backTo=v.resume;
  if(backTo){
   setTool(backTo.tool);v.firstPin=backTo.firstPin;v.showLines=backTo.showLines;render();return;
  }
  clearState();if(previous==='vertices')v.tab='edit';render();
 }
 function go(action,button=null){
  try{
   const [k,arg,a,b]=action.split(':'),idx=+arg;
   if(v.tool==='outline'&&v.points.length){
    if(k==='tab'&&v.tab===arg||k==='floor'&&s.floors[idx]?.id===v.floor||k==='mode'&&v.mode===arg||k==='tool'&&arg==='outline')return;
    const ends=['tab','floor','editFloor','mode','tool','mark','back','pick','run','undo','redo','preset','import','pickItem','new','blank','newphoto','photo','rebuildPhoto','openFiles','floorAdd','resize','align','shiftUp','shiftDown','dropLevel','rotateItem','set','trace','clearBg','constraints','moreAP','decision','prior','weakRoom','weakFloor'];
    if(ends.includes(k)&&!ask('当前外框还没闭合。放弃这 '+v.points.length+' 个拐点并继续吗？'))return;
   }
   const menus=['files','more','projects','layers'];
   if(!menus.includes(k))hidePopup();
   if(v.busy&&!['cancel','plus','minus','fit','save','help','privacy'].includes(k)){message('计算中，可先按 Esc 停止。');return}
   if(v.results&&!['pickSites','experiment','original','proposed','choice','resultFloor','floor','chooseFloor','stopResults','apply','mode','spin','fit','minus','plus','help','export','save','report','png','comparePng','files','projects','layers','resetLayers','privacy'].includes(k)){
    if(!ask('离开比较会放弃尚未应用的建议。仍要继续吗？'))return;
    clearState();render();
   }
   switch(k){
    case 'projects':case 'files':return popup(button,files(),k);
    case 'layers':return popup(button,UI.layers(s,v),k);
    case 'more':return popup(button,'<div class="cap">绘制与标记</div>'+['rooms','sockets','zones','labels','outline','vertices','samples','pan'].map(t=>tool(t,v)).join('')+'<hr>'+btn('photo','image','导入底图')+btn('align','layers','上下层对齐','',s.floors.length<2?'disabled':''),k);
    case 'pinLines':
     if(v.tool==='moveMain'){v.showLines=!v.showLines;render(true)}
     return;
    case 'toggleBg':return change('layers.bg',!v.layers.bg);
    case 'resetLayers':v.layers={...Blueprint.defaults};return render(true);
    case 'layerRooms':v.layers.labels=true;v.layers.rooms=!v.layers.rooms;return render(true);
    case 'help':return dialog.help();
    case 'audit':return dialog.audit();
    case 'fieldHelp':return dialog.help(true);
    case 'privacy':return dialog.privacy();
    case 'undo':return historyStep(true);
    case 'redo':return historyStep(false);
    case 'save':
     if(v.results&&Insights.differs(s.aps,v.results.ranked[v.rindex].aps))return dialog.saveChoice(download);
     return download();
    case 'openFiles':return dialog.show('你想导入什么？','<div class="stack fileRoutes">'+
     btn('newphoto','image','<span><b>户型图片</b><small>上传平面图，自动标墙和家具，直接在原图上放路由器</small></span>','entry')+
     btn('import','import','<span><b>之前保存的项目</b><small>打开 JSON，继续编辑户型、设备和读数</small></span>','entry')+
     btn('readCSV','sample','<span><b>实测信号数据</b><small>把 CSV 读数加到当前项目，导入前可预览</small></span>','entry')+'</div>');
    case 'rebuildPhoto':{
     const plan=floor();if(!plan.bg)return;
     return fetchBg(plan).then(img=>{if(img&&plan===floor())dialog.photo(img,true)}).catch(fail);
    }
    case 'import':return $('openProject').click();
    case 'photo':case 'newphoto':startPhoto=k==='newphoto'||!floor().bg;return $('openImage').click();
    case 'readCSV':return $('openData').click();
    case 'export':return dialog.exportPanel();
    case 'png':case 'comparePng':case 'report':return exportView(k).catch(fail);
    case 'csv':return Vault.download(Measure.csv(s),'text/csv;charset=utf-8',Vault.safeName(s.name)+'-测量记录.csv');
    case 'csvTemplate':return Vault.download(Measure.template(),'text/csv;charset=utf-8','测量记录-简表.csv');
    case 'new':return dialog.wizard();
    case 'examples':return dialog.examples();
    case 'preset':return replace(Layout.preset(arg),'已打开示例。拖动设备即可查看变化。','view',false,true);
    case 'blank':return dialog.blank();
    case 'rename':return dialog.rename();
    case 'plus':map.setZoom(map.zoom*1.22);return draw();
    case 'minus':map.setZoom(map.zoom/1.22);return draw();
    case 'fit':map.fit();return draw();
    case 'spin':v.rotate=(v.rotate+90)%360;map.fit();return draw();
    case 'mode':return mode(arg);
    case 'chooseFloor':return dialog.show('切换楼层',UI.stack(s.floors.map((f,i)=>btn('floor:'+i,'floor',esc(f.name)+(v.floor===f.id?'　'+tag('当前','green'):''),'entry')).join('')+
     (v.results?'':btn('levels','settings','管理楼层','outline full'))));
    case 'levels':return dialog.manageLevels();
    case 'align':return dialog.align();
    case 'floorAdd':return dialog.addLevel();
    case 'dropLevel':return removeLevel(idx);
    case 'shiftUp':return reorder(idx,1);
    case 'shiftDown':return reorder(idx,-1);
    case 'resize':return dialog.resize();
    case 'floor':case 'resultFloor':return setFloor(idx);
    case 'editFloor':return setFloor(idx,{tab:'edit'});
    case 'pathFloor':return setFloor(idx,{keepProbe:true});
    case 'tab':
     message('');clearState();v.tab=arg;if(arg==='data')v.layers.data=true;
     if(arg==='view')v.layers.heat=true;
     if(arg==='edit'&&floor().bg)v.layers.bg=true;
     if(arg==='edit'&&v.mode==='stack'){v.mode='plan';map.fit()}
     return render();
    case 'back':return back();
    case 'stepBack':v.points.pop();v.cursor=null;return render(true);
    case 'finish':return gestures.finish();
    case 'palette':return dialog.palette();
    case 'mark':{
     const resume=['moveMain','aps'].includes(v.tool)?{tool:v.tool,firstPin:v.firstPin,showLines:v.showLines}:null;
     if(arg==='clutter'){v.angle=0;v.item=arg}
     setTool(arg==='clutter'?'items':'zones');
     v.resume=resume;render();return;
    }
    case 'pickItem':v.angle=0;v.item=arg;return setTool('items');
    case 'rotateTool':v.angle=(v.angle+90)%360;hints();return draw();
    case 'connect':
     if(v.tool==='aps'&&['mesh','wired'].includes(arg))return change('v.apType',arg);
     return;
    case 'tool':if(arg==='items')return dialog.palette();return setTool(arg);
    case 'set':return change('global.'+arg,+a);
    case 'pick':return select({kind:arg,i:+a,...(b!=null?{j:+b}:{})});
    case 'duplicate':return duplicate();
    case 'delete':return dropObject();
    case 'rotateItem':return apply(Edit.rotate(s,v),{sel:v.sel,stay:true});
    case 'primary':{
     const t=Home.clone(s),i=v.sel.i;if(t.aps[i].type!=='wired')return;
     [t.aps[0],t.aps[i]]=[t.aps[i],t.aps[0]];
     if(t.aps[i].name==='主路由')t.aps[i].name='有线节点 '+(i+1);
     return apply(t,{sel:{kind:'aps',i:0},notice:'已更新主路由，并重新估算无线中继链路。'});
    }
    case 'facade':return dialog.facade(idx);
    case 'trace':{
     const plan=floor();if(!plan.bg)throw Error('请先导入户型图。');
     return fetchBg(plan).then(img=>{if(!img||plan!==floor())throw Error('底图暂时不可用，请重新导入。');dialog.trace(img,false,arg==='items')}).catch(fail);
    }
    case 'clearBg':{
     const t=Home.clone(s);Home.floorOf(t,v.floor).bg=null;v.layers.heat=true;
     return apply(t,{stay:true,notice:'已移除底图，手绘内容保留。'});
    }
    case 'path':return inspect({...s.targets[idx],target:idx});
    case 'pathIndex':v.pathIndex=idx;return render(true);
    case 'turnTarget':{
     const t=Home.clone(s),p=v.probe;const i=t.targets.push(Home.target(p.floor,p.x,p.y,'位置 '+(s.targets.length+1),1,p.z))-1;
     return apply(t,{sel:{kind:'targets',i},floor:p.floor,tab:'devices'});
    }
    case 'weakRoom':case 'weakFloor':return inspect(Insights.weakest(s,ctx,stat,s.aps,idx,k==='weakRoom'?+a:null));
    case 'readHere':return dialog.record(v.probe);
    case 'repeat':{
     const q=s.samples[idx];
     if(!q||q.demo||q.revision!==s.revision||q.band!==s.band)throw Error('请在本次布局、同一频段选择真实测点。');
     v.dataAP=s.aps.findIndex(a=>a.id===q.ap);
     if(q.floor!==v.floor)setFloor(s.floors.findIndex(f=>f.id===q.floor),{tab:'data'});
     return dialog.record(q);
    }
    case 'practice':return practice();
    case 'suggest':return suggest();
    case 'startGuide':if(!s.enhanced)change('global.enhanced',true);return dialog.guide();
    case 'guide':return dialog.guide();
    case 'useSuggest':return dialog.record(v.suggest);
    case 'clearData':
     if(ask('确认清空所有楼层和所有设备的 '+s.samples.length+' 条读数？如需留存，请先将它们导出。'))apply({...s,samples:[]},{tab:'data'});
     return;
    case 'prior':return dialog.constraints(false,{goal:'point:'+idx});
    case 'just':return dialog.constraints(false,{scope:arg});
    case 'constraints':return dialog.constraints();
    case 'moreAP':return dialog.constraints(true);
    case 'decision':return dialog.constraints('compare');
    case 'tune':return dialog.tune();
    case 'scenarios':return dialog.scenarios(Insights.scenarios(s));
    case 'experiment':return dialog.experiment(Experiment.compare(s,v.results,v.rindex));
    case 'pickSites':{
     const request=v.results&&lastSearch||searchContext();
     if(!s.aps.some(a=>!a.locked)&&request.scope!=='add')return message('路由器已锁定，请先解除锁定或选择增设。');
     return dialog.pickSites(request,v.results?.sites);
    }
    case 'run':{
     const missing=s.floors.filter(f=>f.bg&&!f.walls.length),j=s.floors.indexOf(missing[0]);
     if(j>=0)return dialog.show('先确认图里的墙',UI.stack(UI.note('「'+esc(missing.map(f=>f.name).join('」「'))+'」有底图，还没有画内墙。直接计算会按开阔空间估算。','warm')+
      btn('prepareWalls:'+j,'wall','识别「'+esc(s.floors[j].name)+'」户型','primary full wrapText')+btn('drawWalls:'+j,'edit','自己画墙','outline')+btn('runOpen','','按无内墙计算，继续选址','link')));
     return run();
    }
    case 'prepareWalls':case 'drawWalls':
     setFloor(idx,{tab:'edit'});v.layers.bg=true;v.layers.heat=false;render();
     return k==='prepareWalls'?go('trace'):setTool('walls');
    case 'runOpen':return run();
    case 'cancel':stop();render();return message('已停止选址，位置保持原样。');
    case 'stopResults':clearState();render();return showPlan();
    case 'original':v.original=true;return render(true);
    case 'proposed':v.original=false;return render(true);
    case 'choice':v.rindex=idx;v.original=false;render(true);return showPlan();
    case 'apply':return accept();
   }
  }catch(e){fail(e);if(v)draw()}
 }
 // A newly drawn/imported floor plan inherits the switch. Opening a saved
 // project via openFile always uses the value in that file, including legacy files.
 const createProject=(input,...args)=>replace(s.enhanced?{...input,enhanced:true}:input,...args);
 const A={map,store,sitePlan,go,select,inspect,preview,apply,replace:createProject,merge,setTool,hidePopup,render,message,status,schedule,ask,getBg,fetchBg,walkGrid,draw,run,
  record:p=>dialog.record(p),get s(){return s},get v(){return v},get f(){return floor()},get ctx(){return ctx},get m(){return shown()},get aps(){return aps()}};
 function boot(){
  const selectors=document.querySelectorAll('i[data-ic]');for(const i of selectors)i.outerHTML=icon(i.dataset.ic);
  dialog=Dialogs.create(A);gestures=Interaction.attach(A,canvas,map);
  let old;
  if(store.init())try{old=store.load()}catch(e){fail(e);status('草稿暂停')}
  s=old?.s||Layout.preset('flat');checkpoint=old?null:s;
  v=fresh(Home.floorOf(s,old?.floor)?.id||s.floors[0].id);v.example=!old;
  if(old){draftSaved=s;status('已存草稿');message('已恢复本机草稿。')}
  calculate();render();
  new ResizeObserver(fitCanvas).observe($('mapBox'));
  document.addEventListener('pointerdown',e=>{
   if(!pop.contains(e.target)&&!e.target.closest('#project,#layers,[data-act="more"],[data-act="files"]'))hidePopup();
   if((panel.contains(e.target)||$('footActions').contains(e.target))&&document.activeElement?.dataset.field)protect=true;
  },true);
  function release(){
   protect=false;if(queued)render(true);
  }
  document.addEventListener('pointerup',()=>setTimeout(release,0),true);
  document.addEventListener('pointercancel',release);
  document.addEventListener('click',e=>{
   const button=e.target.closest('button[data-act]');
   if(button&&!button.disabled){protect=false;go(button.dataset.act,button)}
   if(queued&&!protect)render(true);
  });
  document.addEventListener('change',e=>{
   const t=e.target,k=t.dataset.field;
   if(!k||t.closest('dialog'))return;
   try{
    if(!t.checkValidity()){t.reportValidity();throw Error(t.validationMessage||'请检查参数。')}
    const num=['number','range'].includes(t.type)||['global.band','obj.beam','obj.weight'].includes(k);
    const value=t.type==='checkbox'?t.checked:num?(t.value.trim()===''?null:Number(t.value)):t.value.trim();
    change(k,value);
   }catch(ex){fail(ex);render(true)}
  });
  for(const [id,kind] of [['openProject','json'],['openImage','image'],['openData','csv']])$(id).addEventListener('change',e=>{
   const file=e.target.files[0];e.target.value='';openFile(file,kind).catch(fail);
  });
  window.addEventListener('storage',e=>{
   store.external(e.key);if(store.blocked){status('草稿暂停');message('检测到其他窗口更新了草稿，已暂停同步。请手动保存。')}
  });
  window.addEventListener('pagehide',store.flush);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')store.flush()});
  window.addEventListener('beforeunload',e=>{
   store.flush();if(checkpoint!==s&&(s!==draftSaved||!store.enabled)){e.preventDefault();e.returnValue=''}
  });
  window.addEventListener('resize',()=>{hidePopup();fitCanvas()});
 }
 boot();
})();
