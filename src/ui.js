'use strict';
const UI=(()=>{
 const paths={
  chev:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',undo:'M9 4 4 9l5 5M4 9h10a6 6 0 1 1 0 12h-3',redo:'m15 4 5 5-5 5m5-5H10a6 6 0 1 0 0 12h3',
  import:'M3 14v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5M12 3v13m-5-5 5 5 5-5',
  export:'M3 14v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5M12 16V3m-5 5 5-5 5 5',
  save:'M4 3h12l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 1-2ZM8 3v6h8V3M7 21v-8h10v8',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4.4 2.7C12 12.6 12 13 12 14m0 3h.01',
  menu:'M4 6h16M4 12h16M4 18h16',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  fit:'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',layers:'m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  select:'m4 3 16 8-7 2-2 7L4 3ZM14 14l6 6',wall:'M3 5h18v14H3zM3 12h18M8 5v7m8-7v7m-4 0v7',
  door:'M3 21h3V3h12v18h3M6 3l9 2v17L6 20Zm5 10h.1',
  cable:'M6 3h12v11h-3v3H9v-3H6zM9 3v5m3-5v5m3-5v5m-3 9v4',
  ap:'M2 8a15 15 0 0 1 20 0M5 12a10.5 10.5 0 0 1 14 0m-11 4a6.2 6.2 0 0 1 8 0m-3 4a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  target:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  probe:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM2 12h4m12 0h4M12 2v4m0 12v4m2-10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  more:'M5 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0Zm8 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0Zm8 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  outer:'M3 4h18v9H12v7H3zM3 4v3m0 10v3m15-7h3',
  zone:'M3 4h18v16H3zM3 10l6-6M3 17 16 4m-8 16 10-10m0 7-3 3',
  socket:'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm5 5v4m6-4v4m-4 4h2',
  label:'M4 7V4h16v3M12 4v16m-4 0h8',sample:'M3 20v-3m5 3v-7m5 7V9m5 11V5',
  pan:'M12 2v20m-4-16 4-4 4 4M8 18l4 4 4-4M2 12h20M6 8l-4 4 4 4m12-8 4 4-4 4',
  image:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 17l5-5 5 5 3-3 4 4M16 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  box:'M3 7l9-4 9 4v10l-9 4-9-4ZM3 7l9 4 9-4M12 11v10M7.5 5l9 4v4',
  blank:'M3 4h18v16H3ZM8 12h8m-4-4v8',folder:'M3 5h7l2 2h9v12H3ZM3 10h18',
  close:'M5 5l14 14M5 19 19 5',back:'M20 12H4m6-6-6 6 6 6',
  trash:'M3 6h18M5 6l1 15h12l1-15m-10 4v7m6-7v7M9 6V3h6v3',
  search:'M12 2v3m0 14v3M2 12h3m14 0h3m-3 0a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  check:'m4 12 5 5L20 6',lock:'M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3m-4 4v3',
  edit:'M15 5l4 4M4 20l4-1L21 6l-4-4L4 15zM3 22h18',
  grid:'M3 3h18v18H3zM3 12h18M12 3v18',reset:'M4 4v6h6M4 10a9 9 0 1 1 2 8',
  copy:'M8 8h13v13H8zM4 16H3V3h13v1',info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10h.01'
,
  sofa:'M5 13V7q0-3 3-3h8q3 0 3 3v6M5 9Q2 9 2 12v5q0 2 2 2h16q2 0 2-2v-5q0-3-3-3M6 19v2m12-2v2M5 14h14M12 4v10',
  floor:'M4 21V3h11v18M2 21h20m-7-12h5v12M7 7h1m3 0h1M7 11h1m3 0h1M7 15h1m3 0h1',
  room:'M3 3h18v18H3zM12 3v10h9M3 10h5m0 0v11',
  up:'M12 21V4m-7 7 7-7 7 7',down:'M12 3v17m-7-7 7 7 7-7',
  settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  compare:'M3 5h18v14H3zm9-3v20M6 12h3m6 0h3',
  pin:'M3 3h18v18H3zM7 9l4 4 6-6'
 };
 const R=G,B=Blueprint,{fmt,label}=B;
 const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
 const icon=n=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[n]||'')+'"/></svg>';
 const btn=(a,n,t,cls='',more='')=>'<button type="button" data-act="'+a+'" class="'+cls+'" '+more+'>'+(n?icon(n):'')+t+'</button>';
 const attach=(s,key,title)=>'<label class="check"><input type="checkbox" data-field="'+key+'" '+(s?'checked':'')+'>'+title+'</label>';
 const field=(name,inside)=>'<label class="field">'+name+inside+'</label>';
 const inp=(k,v,min,max,step='any')=>'<input type="number" data-field="'+k+'" value="'+fmt(v,4)+'" min="'+min+'" max="'+max+'" step="'+step+'" required>';
 const nameInp=(k,v,n=18)=>'<input type="text" data-field="'+k+'" maxlength="'+n+'" value="'+esc(v)+'" required>';
 const opts=(values,curr)=>values.map(([v,n])=>'<option value="'+esc(v)+'"'+(String(curr)===String(v)?' selected':'')+'>'+esc(n)+'</option>').join('');
 const sel=(k,values,v,extra='')=>'<select data-field="'+k+'" '+extra+'>'+opts(values,v)+'</select>';
 const range=(key,v,min,max,step=1)=>'<input data-field="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'">';
 const tag=(t,cls='')=>'<span class="pill '+cls+'">'+t+'</span>';
 const note=(t,cls='')=>'<div class="note '+cls+'">'+t+'</div>';
 const head=(t,b='')=>'<div class="spread"><h3>'+t+'</h3>'+b+'</div>';
 const detail=(t,r)=>'<div class="detail"><span>'+t+'</span><b>'+r+'</b></div>';
 const section=h=>'<section class="section">'+h+'</section>';
 const stack=h=>'<div class="stack">'+h+'</div>';
 const grid=(a,b)=>'<div class="two">'+a+b+'</div>';
 const sub=t=>'<div class="hint">'+t+'</div>';
 const coord=p=>'('+fmt(p.x,2)+', '+fmt(p.y,2)+') m';
 const toggle=(k,items,v)=>'<div class="seg">'+items.map(([a,t])=>btn('set:'+k+':'+a,'',esc(t),String(v)===String(a)?'on':'','aria-pressed="'+(String(v)===String(a))+'"')).join('')+'</div>';
 const band=s=>toggle('band',R.bands.map(v=>[v,v+' GHz']),s.band);
 const mats=Object.entries(R.materials).map(([id,m])=>[id,m.name]);
 const gaps=Object.entries(R.openings);
 const xButton=()=>btn('back','close','','icononly','aria-label="关闭详情" title="返回"');
 const noItem=t=>'<div class="empty">'+t+'</div>';
 const apOpts=s=>s.aps.map((a,i)=>[i,(i+1)+' · '+a.name]);
 const status=(v,s)=>tag(v>=s.threshold?'达标':'偏弱',v>=s.threshold?'green':'warn');
 function bar(v,s){
  const col=v<s.threshold?'#e38155':v<s.threshold+7?'#e5b24b':'#20a58c';
  return '<div class="bar"><i style="width:'+R.clamp((v+95)*100/60,4,100).toFixed(1)+'%;background:'+col+'"></i></div>';
 }

 const I=Insights,{pct}=I;
 const gap=t=>'<div class="gap">'+t+'</div>',row=t=>'<div class="row">'+t+'</div>';
 const group=t=>'<div class="btns">'+t+'</div>',list=t=>'<div class="list">'+t+'</div>';
 const more=(t,body,opened=false)=>'<details'+(opened?' open':'')+'><summary>'+t+'</summary><div class="stack gap">'+body+'</div></details>';
 const left=(t,a)=>'<div class="spread"><span class="grow">'+t+'</span>'+a+'</div>';
 const val=(t,cls='')=>'<span class="v '+cls+'">'+t+'</span>';
 const dBm=v=>label(v)+' <small>dBm</small>';
 const names={select:'选择',moveMain:'放主路由',walls:'画墙',gaps:'门窗',aps:'路由器',targets:'常用点',probe:'查信号',more:'更多',outline:'重画外框',vertices:'调外框',zones:'禁放区',sockets:'插座',labels:'文字标记',items:'设施',rooms:'房间分区',samples:'记读数',pan:'平移'};
 const icons={select:'select',moveMain:'ap',walls:'wall',gaps:'door',aps:'ap',targets:'target',probe:'probe',more:'more',outline:'outer',vertices:'edit',zones:'zone',sockets:'socket',labels:'label',items:'sofa',rooms:'room',samples:'sample',pan:'pan'};
 const tool=(k,v,text=names[k])=>btn('tool:'+k,icons[k],text,v.tool===k?'on':'','title="'+names[k]+'" aria-pressed="'+(v.tool===k)+'"');
 const floorOpts=s=>s.floors.map((f,i)=>[i,(i+1)+' · '+f.name]);
 const slabOpts=Object.entries(RF.slabTypes).map(([k,r])=>[k,r.name]);
 const floors=(s,v)=>s.floors.findIndex(f=>f.id===v.floor);
 const floor=(s,v)=>Home.floorOf(s,v.floor);
 const apType=[['wired','网线连接'],['mesh','无线连接']];
 const goals=s=>[['area','提高全屋达标率'],...(s.floors.length>1?[['floor','改善最弱楼层']]:[]),...(s.floors.some(f=>f.rooms.length)?[['rooms','按房间重要程度']]:[]),...(s.targets.length?[['target','改善最弱常用点'],['mean','按常用点重要程度'],...s.targets.map((t,i)=>['point:'+i,'优先保障 '+t.name])]:[])];
 const scopes=s=>[['all','移动未锁定设备'],...s.aps.flatMap((a,i)=>a.locked?[]:[[i,'只移动 '+a.name]]),...(s.aps.length<8?[['add','原位增设一台'],['compare','比较挪动和增设']]:[])];
 const weights=[[1,'1 · 普通'],[2,'2'],[3,'3 · 较重要'],[4,'4'],[5,'5 · 很重要']];
 const loss=(k,q,v)=>field('自定损耗 (dB)','<input type="number" data-field="'+k+'" min="0" max="60" step="any" value="'+(q==null?'':fmt(q,3))+'" placeholder="默认 '+fmt(v,2)+'">');
 const tipKeys={select:'点选查看属性，拖动调整位置',moveMain:'在图上点主路由的实际位置',walls:'点起点再点终点，可连续画墙',gaps:'点击内墙或外墙放门窗',aps:'点图上空地放路由器，也可以让系统选位置',targets:'点击常用位置，如床头、书桌',probe:'点击室内位置查看沿途损耗',sockets:'点选插座旁可摆设备的位置',samples:'点击实际测量位置',items:'点击室内放置，按 R 旋转',pan:'按住拖动平移画布',zones:'点击禁放区的两个对角',rooms:'点击房间的两个对角',labels:'点击放置文字标记',outline:'依次点外框拐角，回到起点闭合',vertices:'拖动外框拐点，点边线可插入新拐点'};
 const nextRouter=s=>'第'+('一二三四五六七八'[s.aps.length]||'八')+'台路由器';
 function addRouter(s,v,compact=false){
  const adding=v.tool==='aps',full=s.aps.length>=8;
  const title=full?'已达 8 台上限':adding?'取消添加':'添加'+nextRouter(s);
  const text=compact?'<span class="routerLong">'+title+'</span><span class="routerShort">'+(full?'已满':adding?'取消':'加路由器')+'</span>':title;
  return btn(adding?'back':'tool:aps',adding?'close':'plus',text,compact?'addRouter'+(adding?' on':''):'soft full','aria-label="'+title+'"'+(full?' disabled':''));
 }
 function pinButton(s,v,title='在图上标主路由',cls='soft full'){
  if(s.aps[0].floor!==v.floor)return '';
  if(s.aps[0].locked)return btn('pick:aps:0','lock','主路由已锁定 · 查看','outline full');
  return btn('tool:moveMain','target',title,cls);
 }
 function tools(v,s){
  if(v.mode==='stack')return btn('mode:plan','back','返回平面')+btn('spin','reset','旋转视角')+btn('levels','floor','楼层设置')+btn('tool:pan','pan','平移')+'<span class="grow"></span>'+btn('scenarios','compare','情景比较','desktop');
  const f=floor(s,v);
  if(v.tool==='moveMain')return (f.bg?btn('pinLines','layers',v.showLines?'只看原图':'显示墙线',v.showLines?'on':'','aria-pressed="'+v.showLines+'"'):'')+
   btn('tab:edit','edit','修改户型')+addRouter(s,v,true)+btn('back','close','退出');
  const pin=f.bg&&s.aps[0].floor===f.id&&!s.aps[0].locked;
  const activeTools=pin?['select','moveMain','aps','probe','walls','gaps','items','targets']:['select','walls','gaps','items','aps','targets','probe'];
  return activeTools.map(k=>k==='aps'?addRouter(s,v,true):tool(k,v)).join('')+btn('more','more',names.more,['select','walls','gaps','items','aps','targets','probe'].includes(v.tool)?'':'on');
 }
 function layers(s,v){
  const items=[['heat','信号热力图'],['weak','突出未达标区域'],['line','达标分界线'],['labels','房间名称'],['rooms','房间分区与达标率'],['points','常用点信号'],['wires','无线回程连线'],['items','家具与设施'],['sockets','插座位置'],['data','当前设备读数'],['bg','户型底图'],['grid','辅助网格'],['dim','尺寸标记']];
  return '<div class="cap">图层与显示</div>'+items.map(([id,n])=>attach(v.layers[id],'layers.'+id,n)).join('')+'<hr>'+btn('resetLayers','reset','恢复默认显示');
 }
 function markTools(){
  return '<div class="siteActions">'+btn('mark:zones','zone','留出过道','outline')+btn('mark:clutter','box','标杂物堆','outline')+'</div>';
 }
 const furnitureKinds=['bed','single','sofa','closet','tv'].map(k=>[k,Catalog.items[k].name]);
 function reclass(item,kind){
  if(item.kind===kind)return item;
  const d=Catalog.items[kind],{x,y,w,h}=item;
  return Catalog.make(kind,x,y,{w,h,angle:(w>h)!==(d.w>d.h)?90:0});
 }
 function furnitureButton(f){
  return btn('trace:items','sofa',f.items.length?'补识别图中家具':'识别图中家具','outline full');
 }
 function siteButton(s,v){
  if(!s.floors.some(f=>f.bg))return '';
  const label=v.results?.sites?'修改可放位置':v.results?'这里放不下？点图选可放位置':'点图指定能放的位置';
  return btn('pickSites','target',label,'soft full');
 }
 function siteControls(s,v,pin=false){
  const f=floor(s,v),hasDoors=f.walls.some(w=>w.gaps.some(g=>g.kind!=='window'))||f.exterior?.some(g=>g.kind!=='window');
  const text=f.bg&&!hasDoors?'这层还没有标出门口，请核对开门和走路的位置。':pin&&hasDoors?'红框是门前预留区。'+(Placement.prepare(f).routes.length?'黄线是可能的通行路线。':''):'自动选址会避开已标的门口和禁放区。';
  const count=f.items.filter(q=>q.block).length;
  return section(stack(head('避开通道和杂物',btn('constraints','settings','选址设置','link'))+
   sub(text+(count?'选址还会避开本层已标的 '+count+' 件家具和设施。':'')+'可以补画常走的路线和杂物占地。')+
   siteButton(s,v)+(f.bg?furnitureButton(f):'')+markTools()));
 }
 function siteInfo(s,aps,i,label='',info=PlanSearch.review(s,aps[i],aps,i)){
  const warning=info.blocked||info.warnings.join(' ');
  const positive=info.positives.join('，');
  const title=label?esc(label)+' · ':'';
  return note('<div class="siteInfo"><b>'+title+(info.blocked?'需要挪开':warning?'摆放提醒':'摆放条件')+'</b>'+
   esc(warning||positive||'请核对供电和台面空间。')+(warning&&positive?sub(esc(positive)):'')+'</div>',warning?'warm':'good');
 }
 function options(s,v){
  const add=v.scope==='add',compare=v.scope==='compare';
  return '<div class="spread"><b>选址目标</b>'+sel('v.goal',goals(s),v.goal,'aria-label="选址目标" style="max-width:73%"')+'</div>'+
    '<div class="spread">'+attach(v.only,'v.only','仅限插座位置')+btn('constraints','settings',compare?'挪动与增设':add?'增设一台':v.scope!=='all'?'指定设备':v.cross&&s.floors.length>1?'可跨层选址':'设备与限制','link')+'</div>'+
    btn('run','search',compare?'比较挪动和增设':add?'比较加一台的效果':'帮我找摆放位置','primary full run')+
    (!compare&&s.aps.length<8?btn('decision','compare','试算挪位置或加一台','link full'):'');
 }
 function actionCard(t){
  return btn(t.act,'','<span class="grow"><b>'+esc(t.name)+'</b><span class="subtext">'+esc(t.text)+'</span></span>'+icon('right'),'advice');
 }
 function nextStep(s,v){
  const f=floor(s,v);
  if(f.bg&&!f.walls.length)return '<div class="firstStep">'+head('图片已放好，接下来标出墙')+
   sub('当前按无内墙估算，信号可能偏高。可以自动识别墙线，也可以手动画墙。')+
   group(btn('trace','wall','识别户型','primary')+btn('tool:walls','edit','手动画墙','outline'))+
   (v.tab==='edit'?furnitureButton(f)+pinButton(s,v,'先按无内墙试摆主路由','link'):'')+'</div>';
  if(f.bg&&f.walls.length){
   if(v.tab==='view'&&s.aps[0].floor===f.id)return '<div class="firstStep compact">'+
    head('在原图上试摆',btn('tab:edit','edit','修改户型','link'))+
    group(pinButton(s,v,'移动主路由','outline')+btn('tool:probe','probe','点图查信号','outline'))+
    sub('选「点图查信号」再点房间，看看距离和每道墙分别影响了多少信号。')+'</div>';
   if(v.tab!=='edit')return '';
   return '<div class="firstStep compact">'+head('已标出 '+f.walls.length+' 面内墙',btn('toggleBg','layers',v.layers.bg?'隐藏底图':'显示底图','link','aria-pressed="'+!!v.layers.bg+'"'))+
    sub((f.rooms.length?f.rooms.length+' 个分区，':'')+f.items.length+' 件家具及设施。点墙、门窗、分区或家具可以修改。')+
    furnitureButton(f)+
    (pinButton(s,v,'在原图上标主路由','primary full')||btn('tab:devices','ap','摆放设备','primary full'))+
    more('墙线和底图对不上？',sub('可以保留图片，重新定标并从空白户型开始。')+btn('rebuildPhoto','image','用此图新建','outline'))+'</div>';
  }
  if(!v.example)return '';
  return '<div class="firstStep introPhoto">'+head('有平面图？直接用原图')+
   sub('自动标出墙线，尝试识别床、沙发和衣柜。点一下路由器的位置就能看覆盖。')+
   btn('newphoto','image','导入户型图','primary full')+
   left(sub('没有图片？'),btn('new','edit','填面积和房间数','link'))+
   left(sub('正在体验示例'),btn('examples','grid','换个示例','link'))+'</div>';
 }
 function simulation(s,v,mode,model=null,inferred=0){
  if(!s.enhanced)return mode==='data'?btn('startGuide','sample','开启增强模拟，跟着测信号','soft full'):'';
  const open=floor(s,v).walls.some(w=>w.gaps.some(g=>g.kind==='open'));
  const hint=mode==='data'?(model?.count?esc(model.reason):'自动选出测点。到图上标出的位置，填手机显示的信号值。'):
   (open?'已考虑敞开门洞的绕射。':inferred?'':'本层未标敞开门洞，暂不计算门边绕射。')+
   (inferred?'按 '+inferred+' 处墙端缺口估算绕射，请核对原图。':'')+
   '选址会试移最多 25 厘米。'+(mode==='pin'?'':s.learn?'无需实测也能选址。':'实测修正已手动关闭。');
  return '<div class="simOption">'+
   left('<b>'+(mode==='data'?'引导测量':'增强模拟')+'</b>',mode==='pin'?'':btn('guide','sample','跟着测信号','link'))+
   sub(hint)+(mode==='data'&&model?.holdoutCount?sub('独立验证 '+model.holdoutCount+' 处，平均误差 '+fmt(model.holdoutBefore)+' → '+fmt(model.holdoutApplied)+' dB。'):'')+
   (mode==='view'&&model?.shifted&&!model.simulated?sub('这里不显示移机前的读数。点「跟着测信号」可回到原测点复测。'):'')+'</div>';
 }
 function overview(s,v,m,ctx){
  const {rooms,floors,targets,links}=I.rank(s,m),weak=targets.filter(t=>t.value<s.threshold).length,models=ctx.models.filter(t=>t.use).length;
  const demo=s.samples.some(q=>q.demo),summary=head('全屋预测',tag(demo?'模拟读数':models?'实测修正 '+models+' 台':'模型估算',demo?'warn':models?'green':''))+gap(band(s))+
   '<div class="metrics"><div><span class="metricLabel">达标面积占比</span><div class="num green">'+fmt(m.coverage)+'<span class="unit">%</span></div></div>'+
   '<div><span class="metricLabel">'+(targets.length?'最弱常用点':'较弱区域 P10')+'</span><div class="num '+(m.min<s.threshold?'red':'')+'">'+label(m.min)+'<span class="unit">dBm</span></div></div></div>'+
   left(sub('门槛 '+label(s.threshold)+' dBm · '+m.count.toLocaleString('zh-CN')+' 点'),btn('tune','settings','参数','link'));
  const tips=I.tips(s,m);
  const rec=actionCard(tips[0])+(tips.length>1?more('还有 '+(tips.length-1)+' 条提示',tips.slice(1).map(actionCard).join('')):'');
  const levels=s.floors.length<2?'':section(head('分层覆盖',btn('mode:stack','layers','叠层图','link'))+list(floors.map(f=>btn('floor:'+f.i,'','<span class="grow"><strong>'+esc(f.name)+'</strong>'+progress(f.coverage)+'</span>'+val(pct(f.coverage))+icon('right'),v.floor===s.floors[f.i].id?'entry on':'entry')).join('')));
  const points=head('常用点'+(targets.length?' · '+targets.length:''),targets.length?tag(weak?weak+' 处偏弱':'全部达标',weak?'warn':'green'):btn('tool:targets','plus','添加','link'))+
   (targets.length?list(targets.map(t=>btn('path:'+t.i,'','<span class="grow"><strong>'+esc(t.name)+'</strong>'+(s.floors.length>1?' <small>'+esc(I.where(s,t))+'</small>':'')+bar(t.value,s)+'</span>'+val(dBm(t.value),t.value<s.threshold?'red':'green')+icon('right'),'entry')).join('')):gap(sub('标出书桌和床头等位置，就能单独比较信号。')));
  const rs=head('房间达标率',btn('layerRooms','room',v.layers.rooms?'隐藏分区':'标在图上','link'))+list(rooms.map(r=>btn('weakRoom:'+r.floor+':'+r.i,'','<span class="grow"><strong>'+esc(r.name)+'</strong> '+(s.floors.length>1?'<small>'+esc(floors.find(q=>q.i===r.floor).name)+'</small>':'')+progress(r.coverage)+'</span>'+val(pct(r.coverage))+icon('right'),'entry')).join(''));
  return nextStep(s,v)+section(summary+simulation(s,v,'view',ctx.models[v.dataAP],ctx.world.byId.get(v.floor)?.inferred))+siteControls(s,v)+section(rec)+levels+section(points)+(rooms.length?section(rs):'')+
   section(stack(head('进一步比较')+group(btn('scenarios','compare','情景比较','outline')+btn('moreAP','ap','试加设备','outline',s.aps.length>=8?'disabled':''))+sub('达标率按各层轮廓面积加权。无线中继按入户链路和终端链路中较弱的一段估算。结果不等于实际网速。')));
 }
 function progress(v){
  const color=v>=90?'#19a38e':v>=70?'#d8a344':'#e77a56';
  return '<div class="bar"><i style="width:'+R.clamp(v||0,0,100)+'%;background:'+color+'"></i></div>';
 }

 function levels(s,v){
  const f=floor(s,v),i=floors(s,v);
  const floorSummary=esc(f.name)+' · '+fmt(R.area(f.outline))+' m²';
  return head(floorSummary,btn('levels','settings','管理楼层','link'))+
   sub(fmt(f.w,2)+' × '+fmt(f.h,2)+' m · 层高 '+fmt(f.rise,2)+' m · '+f.walls.length+' 面内墙')+
   group(btn('resize','fit','改尺寸','outline')+btn('floorAdd','plus','加一层','outline',s.floors.length===6?'disabled':''))+
   (s.floors.length>1?field('叠看另一层的墙线',sel('v.ghost',[['','关闭'],...floorOpts(s).filter(([j])=>j!==i)],v.ghost)):'')+
   more('本层尺寸与材质',
    field('本层名称',nameInp('floor.name',f.name,24))+
    grid(field('层高 (m)',inp('floor.rise',f.rise,2,8)),field('外墙材料',sel('floor.outer',mats,f.outer)))+
    grid(field('向右偏移 (m)',inp('floor.ox',f.ox,-150,150)),field('向下偏移 (m)',inp('floor.oy',f.oy,-150,150)))+
    (i>0?grid(field('脚下楼板',sel('floor.slab',slabOpts,f.slab)),loss('floor.slabLoss',f.slabLoss,RF.slabTypes[f.slab].loss[R.bands.indexOf(s.band)])):'')+
    sub('偏移按左上角计算，负值向左或向上移动。本层楼板连接下方楼层。')+btn('align','layers','选两层相同位置来对齐','outline',s.floors.length<2?'disabled':''));
 }
 function edit(s,v){
  const f=floor(s,v),perm=['walls','gaps','rooms','labels','sockets','zones','outline','vertices','pan'];
  const bg=f.bg?field('底图可见度 '+Math.round(f.bg.opacity*100)+'%',range('floor.opacity',Math.round(f.bg.opacity*100),0,100))+group(btn('trace','wall',f.walls.length?'补提直墙':'识别户型','outline')+btn('clearBg','trash','移除底图','danger')):'';
  const facade=f.exterior?.length?more('外墙门窗 · '+f.exterior.length,list(f.exterior.map((g,i)=>btn('facade:'+i,'door','<span class="grow">'+(i+1)+' · '+R.openings[g.kind]+' · '+fmt(R.dist(g.a,g.b),2)+' m</span>'+icon('right'),'entry')).join(''))):'';
  const objects=['rooms','items','walls','zones','sockets','labels'].map(k=>f[k].length?more(names[k]+' · '+f[k].length,list(f[k].map((a,i)=>btn('pick:'+k+':'+i,icons[k],'<span class="grow">'+esc(a.name||(k==='walls'?R.materials[a.mat].name+' '+fmt(R.dist(a.a,a.b))+' m':names[k]+' '+(i+1)))+'</span>'+icon('right'),'entry')).join(''))):'').join('');
  return nextStep(s,v)+section(stack(levels(s,v)+btn('audit','check','检查户型与摆放','soft full')))+
    section(stack(head('绘制户型',btn('palette','sofa','添加家具设施','link'))+'<div class="toolgrid">'+perm.map(k=>tool(k,v)).join('')+'</div>'+
     field('新墙材料',sel('v.wall',mats,v.wall))+grid(field('新门窗类型',sel('v.openKind',gaps,v.openKind)),field('开口宽度 (m)',inp('v.openWidth',v.openWidth,.25,20)))+
     sub('点墙体可改材质和厚度。把走道分区命名为「过道」，选址会预留通行空间。实际隔断请用画墙工具。')))+
    section(stack(head('户型底图',btn('photo','image',f.bg?'更换底图':'导入户型图','link'))+bg+sub('支持 PNG、JPEG、WebP，可裁剪并用已知长度定标。')))+
    (objects||facade?section(head('本层对象')+gap(facade+objects)):'');
 }
 function connectionChoices(v){
  const choice=(type,name)=>btn('connect:'+type,type==='mesh'?'ap':'cable',name,type===v.apType?'soft':'outline','aria-pressed="'+(type===v.apType)+'"');
  return '<div class="btns connections">'+choice('mesh','无线连接')+choice('wired','网线连接')+'</div>';
 }
 function placingMain(s,v,ctx){
  const f=floor(s,v),image=!!f.bg,lines=f.walls.length;
  const status=lines?'已标出 '+lines+' 面内墙':'本层暂无内墙';
  const check=lines?'按墙体材料、厚度、门窗、距离和频段估算信号。点「修改户型」可核对实际墙材。':'当前按无内墙估算，覆盖可能偏高。请先核对墙线。';
  return section(stack(head('标出主路由的位置')+
   '<div class="placeRouter">'+icon('target')+'<b>在'+(image?'原图':'图')+'上点一下，查看这里放路由器的效果</b></div>'+
   sub(v.firstPin?'虚线圆圈是临时位置。标出你家的实际位置，方便和推荐方案比较。':'点击会移动现有主路由。其他设备和墙线保持原位。')+
   simulation(s,v,'pin',null,ctx.world.byId.get(v.floor)?.inferred)+
   btn('run','search',v.firstPin?'还没装？帮我自动选址':'自动选址','primary full')))+
   siteControls(s,v,true)+
   section(stack(head(status,btn('tab:edit','edit','修改户型','link'))+
    (lines?sub(check):note(check,'warm'))+
    (image?btn('pinLines','layers',v.showLines?'只看原图':'在原图上显示墙线','outline full'):'')+
    (image&&v.showLines?sub('橙色是图上较粗的实线，无法据此判断是否承重。'):'')+
    (image&&!lines?btn('trace','wall','重新识别墙线','outline full'):'')))+
   (s.aps.length<8?section(stack(head('还要放一台？')+addRouter(s,v))):'');
 }
 function placing(s,v){
  const wireless=v.apType==='mesh';
  return section(stack(head('添加'+nextRouter(s))+
   '<div class="placeRouter">'+icon('target')+'<b>在户型图上点一下，放在实际位置</b></div>'+
   head(wireless?'通过 Wi-Fi 连接主路由':'用网线连接主路由')+connectionChoices(v)+
   sub(wireless?'两台之间隔墙太多，无线连接可能偏弱。':'请选择网线能到达的位置。')+
   sub('放好后还能拖动，或点设备更改连接方式。')))+
   section(stack(head('还没想好放哪儿？')+
    sub('保留现有 '+s.aps.length+' 台的位置，先预览新路由器的摆放建议，确认应用后才添加。')+
    btn('run','search','帮我选这台的位置','primary full')))+siteControls(s,v,true);
 }
 function devices(s,v,m){
  const dev=s.aps.map((a,i)=>{
   const back=a.type==='mesh'?' · 回程 '+label(m.backs[i])+' dBm':'';
   return btn('pick:aps:'+i,'','<span class="apdot" style="color:'+B.apColors[i]+'">'+icon(a.locked?'lock':'ap')+'</span><span class="grow"><strong>'+esc(a.name)+'</strong> '+tag(!i?'主路由':a.type==='wired'?'有线':'无线',a.type==='mesh'&&m.backs[i]<s.threshold?'warn':'')+
    '<span class="subtext">'+esc(I.where(s,a))+' · 高 '+fmt(a.z,2)+' m'+back+'</span></span>'+icon('right'),'entry');
  }).join('');
  const pts=s.targets.map((t,i)=>btn('pick:targets:'+i,'target','<span class="grow">'+esc(t.name)+' <small>×'+fmt(t.weight)+'</small></span>'+val(dBm(m.targets[i]),m.targets[i]<s.threshold?'red':'green')+icon('right'),'entry')).join('');
  return section(stack(head('路由器 · '+s.aps.length+' 台')+pinButton(s,v,'在图上标主路由','primary full')+addRouter(s,v)+list(dev)+
   sub('拖动图上的路由器可调整位置。主路由不能移动时，点它并勾选「锁定位置」。')+
   (s.aps.length<8?btn('moreAP','compare','只试算加一台的效果','link full'):'')))+
   section(stack(head('常用点',btn('tool:targets','plus','添加','link'))+(pts?list(pts):noItem('目前还没有常用点'))+sub('权重只在按常用点重要程度选址时生效。')))+
   section(stack(head('放置限制',btn('constraints','settings','选址设置','link'))+
    markTools()+group(tool('sockets',v,'标插座')+tool('items',v,'放家具'))+sub('把插座标在旁边能摆放设备的位置。红色虚线框会在试摆时标出门口。')));
 }
 function object(s,v,m,ctx){
  const f=floor(s,v),{kind:k,i,j}=v.sel,q=Edit.locate(s,f,v.sel);
  if(!q)return section(head('未选中对象',xButton()));
  const title=({walls:'墙体',rooms:'房间分区',aps:i?'路由器':'主路由',vertices:'轮廓拐点',samples:q.demo?'模拟读数':'测量记录'})[k]||names[k];
  const h=head('<span class="inline">'+icon(icons[k])+' '+title+'</span>',xButton());
  const n=(label,key,min,max,step='any')=>field(label,inp('obj.'+key,q[key],min,max,step));
  const xy=()=>grid(n('距左侧 (m)','x',0,f.w),n('距上侧 (m)','y',0,f.h));
  const wh=()=>grid(n('宽度 (m)','w',.01,f.w),n('进深 (m)','h',.01,f.h));
  const choose=(t,k,options)=>field(t,sel('obj.'+k,options,q[k]));
  const z=()=>n('离地高度 (m)','z',.1,f.rise-.05);
  const location=()=>xy()+grid(z(),field('所在楼层',sel('obj.floor',floorOpts(s),floors(s,v))));
  let main=q.name?field('名称',nameInp('obj.name',q.name,24)):'',extra='',bottom='';
  if(k==='aps'){
   main=(i?'':addRouter(s,v))+siteInfo(s,s.aps,i)+main+
    (i?choose('连接主路由的方式','type',apType):'')+
    attach(q.locked,'obj.locked','锁定位置，选址时保留')+(q.locked?sub(esc(f.name)+' '+coord(q)+' · 高 '+fmt(q.z,2)+' m'):location())+
    (q.type==='mesh'?note('主路由到这里约 '+label(m.backs[i])+' dBm。'+(m.backs[i]<s.threshold?'无线连接偏弱，可以靠近主路由。':'两台之间的无线连接预计达标。'),m.backs[i]<s.threshold?'warm':'good'):'');
   if(!q.locked&&s.aps.length>1)main+=(v.scope==='all'?sub('自动选址会移动所有未锁定的设备。想固定其他路由器，可以单独给这台选址。'):'')+btn('just:'+i,'search','只优化这一台','soft full');
   extra=more('功率与天线方向',grid(n('等效功率 (dBm)','power',0,33),choose('水平波束角','beam',[360,180,120,90,60].map(b=>[b,b===360?'全向':b+'°'])))+
    (q.beam<360?n('朝向 (°) · 向右 0，向下 90','angle',-180,360):'')+
    sub('功率只改变仿真，不会修改路由器。所有设备统一模拟 '+s.band+' GHz。'),q.beam<360)+
    (i>0&&q.type==='wired'?btn('primary','ap','将此设备设为主路由','outline'):'');
  }else if(k==='targets'){
   main+=left(dBm(m.targets[i]),status(m.targets[i],s))+location()+choose('常用点重要程度','weight',weights)+group(btn('path:'+i,'probe','看信号路径','outline')+btn('prior:'+i,'search','优先这里','soft'));
  }else if(k==='walls'){
   const L=R.dist(q.a,q.b);
   main+=left('墙长 '+fmt(L,2)+' m',tag('损耗约 '+fmt(R.wallLoss(q,s.band))+' dB'))+
    grid(choose('墙体材料','mat',mats),n('墙厚 (cm)','cm',.5,80))+loss('obj.loss',q.loss,R.wallLoss({...q,loss:null},s.band))+
    sub('留空按材料与厚度估算。自定值对全部频段生效。')+
    more('精确调整端点',grid(field('起点 X',inp('obj.ax',q.a.x,0,f.w)),field('起点 Y',inp('obj.ay',q.a.y,0,f.h)))+grid(field('终点 X',inp('obj.bx',q.b.x,0,f.w)),field('终点 Y',inp('obj.by',q.b.y,0,f.h))));
   extra=head('墙上门窗 · '+q.gaps.length,btn('tool:gaps','plus','开门窗','link'))+list(q.gaps.map((g,j)=>btn('pick:gaps:'+i+':'+j,'door','<span class="grow">'+R.openings[g.kind]+' · '+fmt(g.width,2)+' m</span>'+icon('right'),'entry')).join(''))+sub('拖动蓝色端点能调整墙的长度和方向。连接在该端点上的其他墙会跟随。');
  }else if(k==='gaps'){
   const w=f.walls[i],L=R.dist(w.a,w.b);
   main+=choose('类型与状态','kind',gaps)+n('开口宽度 (m)','width',.25,L)+field('中心距墙起点 (m)',inp('obj.mid',q.t*L,0,L))+sub('门窗宽度包含在墙长内。沿墙拖动可以平移。')+btn('pick:walls:'+i,'wall','回到所属墙体','outline');
  }else if(k==='items'){
   const stairs=q.kind==='stairs';
   if(furnitureKinds.some(([kind])=>kind===q.kind))main+=choose('家具类型','kind',furnitureKinds)+sub('更换类型会保留位置和占地，名称、高度、损耗和避让设置改用新类型的默认值。');
   main+=left(esc(Catalog.items[q.kind].name)+' · '+q.angle+'°',btn('rotateItem','reset','旋转 90°','soft tiny'))+wh()+xy()+
    (stairs?note(floors(s,v)?'这个矩形会在本层脚下的楼板留出开口。请对齐下层实际楼梯位置。':'最底层没有下方楼板。要模拟通向上层的开口，请在上一层也画出楼梯。'):
    grid(n('高度 (m)','height',0,10),loss('obj.loss',q.loss,Catalog.loss({...q,loss:null},s.band)))+
    sub('信号路径穿过该设施时约减弱 '+fmt(Catalog.loss(q,s.band))+' dB。从上方经过不计。清空自定值可恢复预设。'))+
    (q.kind==='clutter'?sub('杂物材质各异，损耗是示例估计。请按实际堆放范围和高度调整。'):'')+
    attach(q.block,'obj.block','自动选址避开这件设施')+group(btn('duplicate','copy','复制','outline')+btn('palette','plus','添加设施','outline'));
   if(!R.inBox(f.outline,q))main+=note('设施有部分在外框之外，请调整位置或大小。','warm');
  }else if(k==='rooms'||k==='zones'){
   if(k==='rooms'){
    const rm=m.floors[floors(s,v)].rooms[i];
    main+=left('房间达标率 '+pct(rm.coverage),btn('weakRoom:'+floors(s,v)+':'+i,'probe','检查弱区','link'))+choose('房间重要程度','weight',weights);
   }
   main+=xy()+wh()+sub(k==='rooms'?'房间为矩形统计范围，轮廓以外的区域不参与统计。若与其他房间重叠，重叠部分会在各自房间内统计。':'已给通行留空，选址会避开这个矩形。过道本身不产生信号损耗。');
  }else if(k==='samples'){
   const ap=s.aps.find(a=>a.id===q.ap);
   main+=left(esc(ap.name)+' · '+q.band+' GHz',tag(q.holdout?'独立验证':'训练点'))+sub(esc(f.name)+' '+coord(q)+'，测量高度 '+fmt(q.z,2)+' m')+sub('测量时设备在 '+esc(I.where(s,q.tx))+' '+coord(q.tx)+'，离地 '+fmt(q.tx.z,2)+' m')+
    (q.revision!==s.revision?note('旧户型的历史读数，不参与当前估算。','warm'):'')+n('接收信号 (dBm)','value',-120,-10)+field('批次',nameInp('obj.batch',q.batch,32))+field('测点编号',nameInp('obj.site',q.site,32).replace(' required',''))+attach(q.holdout,'obj.holdout','作为独立验证点')+
    (!q.demo&&q.band===s.band&&q.revision===s.revision?btn('repeat:'+i,'sample','在原测点继续记录','soft'):'');
  }else main+=xy();
  if(!(k==='aps'&&(i===0||q.locked)))bottom=btn('delete','trash','删除'+title,'danger full');
  return section(stack(h+main))+(extra?section(stack(extra)):'')+(bottom?section(bottom):'');
 }

 function probe(s,v,m,ctx){
  const p=v.probe,r=RF.at(ctx,s.aps,m.backs,p,true),i=v.pathIndex??r.index,d=r.links[i],a=s.aps[i];
  const around=s.enhanced?PlanSearch.neighbours(Home.floorOf(s,p.floor),p)
   .map(q=>Math.min(d.back,RF.power(ctx,a,i,q))):[];
  const low=Math.min(d.net,...around),high=Math.max(d.net,...around);
  const path=d.hits.map(h=>btn('pathFloor:'+s.floors.findIndex(f=>f.id===h.floor),'','<span class="grow">'+esc(h.name)+(s.floors.length>1?' <small>'+esc(I.where(s,h))+'</small>':'')+'</span>'+val('−'+fmt(h.loss)+' dB'),'entry')).join('');
  const keys=r.links.map((q,j)=>btn('pathIndex:'+j,'ap','<span class="grow">'+esc(s.aps[j].name)+(j===r.index?' '+tag('推荐连接','green'):'')+'</span>'+val(dBm(q.net),q.net<s.threshold?'red':'green'),i===j?'entry on':'entry')).join('');
  const canReflect=a.floor===p.floor,path2=v.reflect&&canReflect?RF.reflections(ctx,a,p)[0]:null;
  return section(stack(head('这里的信号',xButton())+
   left('<b>'+esc(p.name||I.where(s,p))+'</b>',tag((p.name?esc(I.where(s,p))+' ':'')+coord(p)))+
   left('<span class="num">'+label(d.net)+'<span class="unit">dBm</span></span>',status(d.net,s))+
   sub('模型估算，'+(Math.abs(d.net-s.threshold)<.05?'接近目标':'比目标'+(d.net>s.threshold?'高 ':'低 ')+fmt(Math.abs(d.net-s.threshold))+' dB')+'。点击其他位置继续查看。')+
   (around.length?note('保持连接「'+esc(a.name)+'」，这里和周围 25 厘米的 '+around.length+' 个位置预计为 '+fmt(low)+' ～ '+fmt(high)+' dBm。'+
    (low<s.threshold&&high>=s.threshold?'轻微移动就可能跨过达标线。':''),low<s.threshold&&high>=s.threshold?'warm':''):'')+
   (d.hits.some(h=>h.diffraction)?note((d.hits.some(h=>h.inferred)?'已估算墙端缺口的绕射，请核对图上缺口是否敞开。':'信号路径靠近敞开门洞，已按门边绕射估算。')+'图中虚线仍是直线参考。'+
    d.hits.filter(h=>h.diffraction).map(h=>detail('该处损耗 · 直线 → 增强',fmt(h.straight)+' → '+fmt(h.loss)+' dB')).join('')):'')+
   (floor(s,v).bg&&floor(s,v).walls.length?btn('rebuildPhoto','image','墙线和图片不符？用此图新建','soft full'):'')+
   (d.back<d.value?note('终端接收约 '+label(d.value)+' dBm，无线回程约 '+label(d.back)+' dBm。当前受回程限制。','warm'):'')+
   field('观察高度 (m)',inp('v.probeZ',p.z,.1,Home.floorOf(s,p.floor).rise-.05))+
   list(keys)+sub('点设备可切换路径。自动连接取较强的可用链路，实际设备的漫游策略可能不同。')))+
   section(stack(more('沿途损耗 · '+fmt(d.d,2)+' m',left(esc(a.name)+' 发射',fmt(a.power)+' dBm')+
    '<div class="pathline">'+detail('距离与频率','−'+fmt(d.path)+' dB')+(d.aim>.01?detail('偏离朝向','−'+fmt(d.aim)+' dB'):'')+(path||sub('未穿过计损障碍'))+'</div>'+
    detail('障碍合计',(d.wall?'−':'')+fmt(d.wall)+' dB')+(ctx.models[i]?.use?detail('实测修正',(d.adjust>0?'+':'')+fmt(d.adjust)+' dB'):'')+detail('终端接收',fmt(d.value)+' dBm')+
    (a.floor!==p.floor?group(btn('pathFloor:'+s.floors.findIndex(f=>f.id===a.floor),'floor','发射层','outline')+btn('pathFloor:'+s.floors.findIndex(f=>f.id===p.floor),'floor','接收层','outline')):'')+
    (canReflect?attach(v.reflect,'v.reflect','查看一条镜面反射示意')+
     (v.reflect?path2?note('反射路径 '+fmt(path2.d,2)+' m，路径差 '+fmt(path2.delta,3)+' m。蓝色虚线仅展示一种可能路径，不叠加到热力图。'):sub('没有找到合适的反射墙面。'):''):''))+
    (p.target!=null?group(btn('pick:targets:'+p.target,'edit','修改常用点','outline')+btn('prior:'+p.target,'search','优先这里','soft')):btn('turnTarget','plus','设为常用点','outline'))+
    btn('readHere','sample','在这里录入读数','soft')));
 }
 function data(s,v,ctx){
  const i=v.dataAP,a=s.aps[i],model=ctx.models[i],demo=s.samples.some(r=>r.demo),cur=s.samples.map((a,j)=>({...a,j})).filter(q=>q.ap===a.id&&q.band===s.band);
  const batches=Measure.batches(s,i),opts=[['','请选择'],...batches.map(n=>[n,n])];
  const pair=Measure.paired(s,i,v.from,v.to);
  const delta=v=>v>=0?'+'+fmt(v):fmt(v);
  const prep=cur.filter(q=>!q.demo&&q.revision===s.revision);
  const sites=Measure.groups(prep).filter(g=>!g.wide&&g.vertical<.11&&g.names.length<=1);
  const repeat=sites.length?more('在原处复测 · '+sites.length+' 个地点',
   sub('复测位置保持不变，发射参数按现在的设备记录。移动过设备时请先改用新批次。')+
   list(sites.map(g=>{
    const q=g.records.reduce((a,b)=>a.j>b.j?a:b),here=g.records.filter(r=>r.batch===v.batch&&Measure.sameTx(a,r.tx,.001));
    return btn('repeat:'+q.j,'target','<span class="grow"><strong>'+esc(q.site||coord(q))+'</strong><small class="subtext">'+esc(I.where(s,q))+' · '+coord(q)+' · 该批次已测 '+here.length+' 次</small></span>'+icon('right'),'entry');
   }).join(''))):'';
  const cmp=batches.length<2?sub('使用两个批次在相同地点复测，保持连接设备与频段一致。每个位置每批至少读两次。'):
    grid(field('参考批次',sel('v.from',opts,v.from)),field('对比批次',sel('v.to',opts,v.to)))+
    (pair.pairs.length?left(pair.pairs.length+' 处 · 未配对 '+pair.missing,tag('平均 '+delta(pair.delta)+' dB',pair.uncertain?'warn':'green'))+
    sub('达标测点 '+pair.passBefore+' → '+pair.passAfter)+
    '<div class="tablewrap"><table><thead><tr><th>地点</th><th>参考</th><th>复测</th><th>差值</th></tr></thead><tbody>'+pair.pairs.map(q=>'<tr><td>'+esc(q.site||I.where(s,q)+' '+coord(q))+'</td><td>'+fmt(q.before)+'</td><td>'+fmt(q.after)+'</td><td>'+delta(q.diff)+'</td></tr>').join('')+'</tbody></table></div>':'')+note(esc(pair.reason),pair.uncertain?'warm':'good');
  const rows=cur.reverse().map(q=>btn('pick:samples:'+q.j,'','<span class="grow"><strong>'+esc(q.site||I.where(s,q))+' '+coord(q)+'</strong><small class="subtext">'+esc(q.batch)+' · '+(q.revision!==s.revision?'旧户型':q.holdout?'独立验证':'训练')+'</small></span>'+val(dBm(q.value))+icon('right'),'entry')).join('');
  return section(stack(head('现场测量',btn('fieldHelp','help','怎么测','link'))+
   simulation(s,v,'data',model)+
   (s.enhanced&&pair.pairs.length?note(esc(pair.from)+' → '+esc(pair.to)+'，'+pair.pairs.length+' 个相同地点平均变化 '+delta(pair.delta)+' dB。'+esc(pair.reason),pair.uncertain?'warm':'good'):'')+
   (demo?note('练习模式 · 当前项目只含模拟读数。录入第一条真实读数前会请你确认移除模拟记录。','warm'):'')+
   band(s)+field('确认手机实际连接的设备',sel('v.dataAP',apOpts(s),i))+field('新读数批次',nameInp('v.batch',v.batch,32))+attach(v.holdout,'v.holdout','把新地点单独留作验证')+
   group(btn('tool:samples','sample',v.tool==='samples'?'点击地图录入':'点图录入','primary')+btn('suggest','target','建议测点','outline'))+
   (v.suggest?note(esc(v.suggest.reason)+' '+coord(v.suggest)+' '+btn('useSuggest','','录入','link')):'')+repeat+
   sub('记录手机显示的负数信号值，单位 dBm。无线中继录终端直收值。')))+
   section(stack(head('校准检验',tag(model.use?'修正已启用':'基础模型',model.use?'green':''))+
    left('读数 '+model.count+' 条',model.m+' 个训练地点')+
    (s.enhanced&&model.m>=4?detail(model.use?'当前修正':'候选修正',esc(model.methodName)):'')+
    (model.repeatOutliers?sub('已忽略 '+model.repeatOutliers+' 条明显偏离的重复读数，原始记录保留。'):'')+
    (model.stale?sub('另有 '+model.stale+' 条旧布局记录未用于校准。'):'')+
    (model.shifted?sub('包含移机前的读数，按采集时的发射位置计算。'):'')+
    (model.wide?note('合并地点中最大跨度 '+fmt(model.maxSpan,2)+' m，请核对编号与位置。','warm'):'')+
    (Number.isFinite(model.before)?detail('留点误差 · 基础 → 候选',fmt(model.before)+' → '+fmt(model.after)+' dB'):'')+
    (model.txCheck?detail('换位置检验 · 基础 → 候选',fmt(model.txCheck.before)+' → '+fmt(model.txCheck.after)+' dB'):
     s.enhanced&&model.use?sub('暂未验证移动路由器后的效果。移动后可在原处复测。'):'')+
    (model.holdoutCount?detail('独立验证 · 基础 → 现用',fmt(model.holdoutBefore)+' → '+fmt(model.holdoutApplied)+' dB')+
    (model.holdoutAfter>model.holdoutBefore?note('候选校准在独立地点的误差变大。建议补测，或暂时关闭修正。','warm'):''):sub('尚无独立验证结果。'))+
    note(esc(model.reason),model.use?'good':'')+attach(s.learn,'global.learn','对通过留点检验的设备启用修正')+
    (s.samples.length===0||demo?btn('practice','sample','用模拟读数练习校准','outline'):'') ))+
   section(stack(head('移动前后实测对比')+cmp))+
   section(stack(head('本设备记录 · '+cur.length,btn('csvTemplate','','下载模板','link'))+
    group(btn('readCSV','import','导入 CSV','outline')+btn('csv','export','导出全部','outline',s.samples.length?'':'disabled'))+
    (rows?list(rows):noItem('这个设备和频段还没有记录'))+(s.samples.length?btn('clearData','trash','清空全部 '+s.samples.length+' 条记录','danger'):'') ));
 }
 function optionName(r,i){
  const q=r.ranked[i];
  return r.decision?I.strategy(q):r.extended?(q.aps.at(-1).type==='wired'?'网线连接':'无线连接'):'方案 '+(i+1);
 }
 function easier(r,q){
  return r.placement==='balanced'&&(q.penalty<r.base.penalty-.001||q.supported>r.base.supported);
 }
 function canKeep(r,q){
  if(easier(r,q))return false;
  if(q.stability&&r.base.stability&&q.stability.loss<r.base.stability.loss-.05)return false;
  return (q.validCurrent??r.validCurrent)&&Math.abs(I.value(q.stats,r.goal)-I.value(r.base.stats,r.goal))<.05;
 }
 function needsStand(s,r,q){
  if(r.only||r.extended||r.decision||q.aps.length!==1)return false;
  const a=q.aps[0],f=s.floors.find(t=>t.id===a.floor);
  return !!f?.bg&&!PlanSearch.review(s,a,q.aps,0).support;
 }
 function results(s,v){
  const r=v.results,b=r.base,o=r.ranked[v.rindex],m=o.stats,g=r.goal,d=I.value(m,g)-I.value(b.stats,g);
  const uncertain=needsStand(s,r,o);
  const tv=uncertain?s.floors.find(f=>f.id===o.aps[0].floor).items.filter(t=>t.kind==='tv'&&!t.block):[];
  const reason=tv.length&&tv.every(Placement.tooSmall)?'按约 20 × 15 厘米的机身估计，电视柜两端空间不足。':'';
  const intro=uncertain?'仅供信号参考':r.decision?'挪位置还是加一台？':r.extended?'试放'+nextRouter(s):r.sites?'按指定位置选址':r.only?'按插座选址':'摆放建议';
  const numbers=p=>r.sites?p.aps.map((a,j)=>!((p.indices||r.indices||[]).includes(j))?0:
   r.sites.findIndex(q=>q.floor===a.floor&&R.dist(q,a)<.001)+1).filter(Boolean):[];
  const which=(_,i)=>optionName(r,i),name=optionName(r,v.rindex);
  const best=I.toleranceBest(r);
  const tied=canKeep(r,o);
  const add=o.aps.length>s.aps.length;
  const message=r.temporary?'从系统临时位置开始比较。先标出家中主路由的位置，才能与实际摆放方案对比。':v.original?'正在查看原位置。点方案切换预览。':
   o.stability&&b.stability&&o.stability.loss<b.stability.loss-.05&&Math.abs(d)<.05?'指标接近，建议方案在位置偏移时更稳定。':
   easier(r,o)&&!add&&Math.abs(d)<.05?'覆盖指标接近，建议位置更方便摆放。':
   tied?(add?'按这个目标，暂时不用加设备。':'按这个目标，保留原位置就好。'):
   add?'现有位置不变。应用后才会添加新路由器。':'正在预览'+esc(name)+'，还没有改动原位置。';
  const choices=r.ranked.map((p,i)=>{
   const t=p.sensitivity;
   const low=t?.count&&t.goal===g?sub('试移 '+I.trialDistance(t)+' · 最低 '+I.toleranceValue(t.low,g)+(i===best?'　'+tag('最低值较高','green'):'')):'';
   const selected=numbers(p);
   return btn('choice:'+i,'',left('<b>'+which(p,i)+(r.preferSurface&&!r.extended&&!r.decision&&s.aps.length===1?(p.supported?' · 有候选台面':' · 需确认支撑'):'')+(selected.length?' · 点位 '+selected.join('、'):'')+'</b>',tag(I.unit(p.stats,g),i===v.rindex?'green':''))+
    sub('全屋 '+pct(p.stats.coverage)+' · '+(s.targets.length?'最弱常用点':'较弱区域')+' '+label(p.stats.min)+' dBm')+low,'card pick'+(!v.original&&v.rindex===i?' on':''),'aria-pressed="'+(!v.original&&v.rindex===i)+'"');
  }).join('');
  const moves=o.aps.flatMap((a,i)=>{
   const prev=s.aps[i],add=!prev;
   if(prev&&prev.floor===a.floor&&R.dist(prev,a)<.001)return [];
   return [btn('resultFloor:'+s.floors.findIndex(f=>f.id===a.floor),'','<span class="grow"><b>'+esc(a.name)+' · '+esc(I.where(s,a))+'</b>'+
    '<span class="subtext">'+esc(add?(a.type==='mesh'?'无线回程 '+label(m.backs[i])+' dBm':'新设备需要接入网线'):I.directions(s,prev,a))+'</span><span class="subtext">'+esc(I.locate(s,a))+'</span><span class="subtext">距左 '+fmt(a.x,2)+' m，距上 '+fmt(a.y,2)+' m，高 '+fmt(a.z,2)+' m</span></span>'+icon('right'),'entry')];
  }).join('')||note('当前摆放已经是本次搜索中得分最高的方案之一。','good');
  const sites=v.original?b.aps:o.aps;
  const checkDoors=s.floors.some(f=>f.bg&&sites.some(a=>a.floor===f.id)&&
   !f.walls.some(w=>w.gaps.some(g=>g.kind!=='window'))&&!f.exterior?.some(g=>g.kind!=='window'));
  const selected=o.indices||r.indices||[];
  const reviews=sites.flatMap((a,i)=>{
   if(v.original&&r.temporary&&i===0)return [];
   const retained=!v.original&&!selected.includes(i);
   const info=PlanSearch.review(s,a,sites,i);
   if(retained&&!info.blocked&&!info.warnings.length)return [];
   const priority=info.blocked?3:info.warnings.length?2:1;
   const html=siteInfo(s,sites,i,a.name+(retained?'（原位保留）':''),info);
   return [{priority,html}];
  }).sort((x,y)=>y.priority-x.priority).map(q=>q.html);
  const t=o.sensitivity;
  const lost=s.targets.filter((a,i)=>m.targets[i]<s.threshold&&b.stats.targets[i]>=s.threshold);
  const comparison=(name,x,y)=>'<tr><td>'+esc(name)+'</td><td>'+x+'</td><td>'+y+'</td></tr>';
  const rows=comparison('全屋达标率',pct(b.stats.coverage),pct(m.coverage))+
   (s.floors.length>1?s.floors.map((f,i)=>comparison(f.name,pct(b.stats.floors[i].coverage),pct(m.floors[i].coverage))).join(''):'')+
   s.targets.map((q,i)=>comparison(q.name,label(b.stats.targets[i]),label(m.targets[i]))).join('');
  return section(stack(head(intro,btn('stopResults','close','','icononly','aria-label="退出方案比较"'))+sub('选址目标 · '+esc(I.names(s,g)))+
   '<div class="outcome" role="status">'+left('<b>'+(r.temporary?'临时位置':'原位置')+' → '+esc(name)+'</b>',tag(I.change(I.value(b.stats,g),I.value(m,g),I.percent(g)),d<-.05?'warn':'green'))+
   '<strong>'+I.unit(b.stats,g)+' → '+I.unit(m,g)+'</strong>'+
   sub(message)+'</div>'+
   (o.stability&&!v.original?note('<b>增强模拟</b> · '+esc(I.stabilitySummary(r,v.rindex))+
    more('怎样判断稳定性？',sub(esc(I.stabilityNote(o,g))))):'')+
   (r.decision?note(esc(I.advice(s,r)))+r.unavailable.map(t=>note(esc(t),'warm')).join(''):'')+
   (uncertain&&!v.original?note(reason+'图上未确认这里有合适的台面或墙架。请先核对支撑和电源，或点图指定能放的位置。','warm'):'')+
   (reviews.length?reviews[0]+(reviews.length>1?more('其他设备的摆放条件',reviews.slice(1).join('')):''):'')+
   (r.sites?sub('仅从你指定的 '+r.sites.length+' 个位置选择。点位仅用于本轮比较，应用后只保存设备位置。'):'')+
   siteButton(s,v)+
   (checkDoors?note('底图上有楼层未标门口，请对照原图检查开门和过道。挡路时可用「留出过道」再选址。','warm'):'')+
   (r.preferSurface?sub('优先比较图中能摆设备的台面，达标率可能低于空地。台面或供电不合适时，可点图指定其他位置。'):r.placement?sub(r.placement==='balanced'?'新位置避开标明的门口和禁放区。信号接近时优先考虑通行、台面和遮挡。':'新位置避开标明的门口和禁放区，按信号'+(o.stability?'和稳定性':'')+'排序。'):'')+
   '<div class="tight">'+choices+'</div>'+
   (best>=0?sub('预计位置难以摆准时，可留意「'+which(r.ranked[best],best)+'」。各方案可试移的方向不同，最低值只代表本次试算。'):'')+
   btn('experiment','compare','换频段或关上门，结论会变吗？','outline')+
   (!(o.validCurrent??r.validCurrent)?note('原位置不满足当前选址限制，受限方案的指标可能降低。','warm'):'')+
   (lost.length?note(esc('有 '+lost.length+' 个原先达标的常用点会变弱到门槛以下，包括「'+lost.slice(0,3).map(t=>t.name).join('」「')+'」。'),'warm'):'')+
   (m.coverage+.05<b.stats.coverage?note('全屋达标率下降，请结合你的优先目标决定是否应用。','warm'):'')+
   (o.aps.length>s.aps.length&&m.backs.at(-1)<s.threshold?note('新增节点的无线回程偏弱，建议优先评估网线方案。','warm'):'')))+
   section(stack(head('怎样摆放',btn('export','export','导出对比','link'))+list(moves)+
    sub('以每层画布左上角为原点。空心“旧”为原位。插座距离未计绕墙，请核对实际供电、网线和放置空间。')))+
   section(stack(head('前后比较')+'<table><thead><tr><th>位置</th><th>原来</th><th>建议</th></tr></thead><tbody>'+rows+'</tbody></table>'+sub('常用点信号单位 dBm。数值越接近 0，信号越强。')+
    (t?note(esc(I.toleranceNote(o))):'')+
    sub((r.sites?(r.exhaustive?'已枚举指定位置的可用组合。':'已从指定位置中搜索可用组合。'):r.exhaustive?'已枚举可用插座组合。':'网格搜索后复核候选，不保证全局最优。')+'共评估 '+r.checks.toLocaleString('zh-CN')+' 次，按 '+r.samples+' 个室内点复核。')));
 }
 function content(s,v,m,ctx){
  if(v.busy)return section(stack(head('正在比较摆放位置')+'<div class="inline"><i class="spinner"></i><span id="checks">准备计算…</span></div>'+sub('已锁定设备、禁放区和设施限制会保留。')+btn('cancel','close','停止计算','outline')));
  if(v.results)return results(s,v);
  if(v.tool==='moveMain')return placingMain(s,v,ctx);
  if(v.tool==='aps')return placing(s,v);
  if(v.probe)return probe(s,v,m,ctx);
  if(v.tool==='zones'||(v.tool==='items'&&v.item==='clutter')){
   const path=v.tool==='zones';
   return section(stack(head(path?'留出通道或禁放区':'标出杂物堆',xButton())+
    (path?note('在常走的路上拖出一个矩形，或依次点两个对角。选址会让出这片区域。'):
     note('在图上点一下放置杂物堆。放好后可以拖动，拉右下角改占地，再填写实际高度。'))+
    sub(path?'过道只限制摆放，不会让信号变弱。':'杂物堆默认不能放路由器，信号穿过时会按高度和损耗估算遮挡。')));
  }
  if(v.sel)return object(s,v,m,ctx);
  return v.tab==='edit'?edit(s,v):v.tab==='devices'?devices(s,v,m):v.tab==='data'?data(s,v,ctx):overview(s,v,m,ctx);
 }
 function foot(s,v){
  if(v.busy)return '';
  if(v.results){
   const q=v.results.ranked[v.rindex];
   const same=!I.differs(s.aps,q.aps);
   const tied=canKeep(v.results,q);
   return '<div class="resultActions">'+(same?btn('stopResults','check','与原位相同，返回全屋','primary full'):group(btn('stopResults','','保留原状',tied&&!v.original?'primary':'outline')+
     (v.original?btn('proposed','compare','查看建议位置','primary'):btn('apply','check',q.aps.length>s.aps.length?'应用并添加':needsStand(s,v.results,q)?'仅试摆看信号':'应用此方案',tied?'outline':'primary'))))+
     btn('save','save','保存项目','link full')+'</div>';
  }
  if(v.tool==='aps'||v.tool==='moveMain')return '';
  if(v.resume)return group(btn('back','back',v.resume.tool==='aps'?'继续加路由器':'继续放主路由','outline')+btn('run','search','自动选址','primary'));
  if(v.sel?.kind==='aps')return group(btn('back','back','设备列表','outline')+btn('run','search','自动选址','primary'));
  if(v.probe)return '<div class="spread"><b>选址目标</b>'+sel('v.goal',goals(s),v.goal,'aria-label="选址目标" style="max-width:72%"')+'</div>'+
    group(btn('back','back','返回全屋','outline')+btn('run','search','自动选址','primary'));
  if(v.sel&&(v.sel.kind==='zones'||v.sel.kind==='items'&&floor(s,v).items[v.sel.i]?.kind==='clutter'))
   return group(btn('back','back','返回编辑','outline')+btn('run','search','重新选址','primary'));
  if(v.sel)return btn('back','back','返回'+({edit:'户型编辑',view:'覆盖分析',devices:'设备列表',data:'实测记录'})[v.tab],'outline full');
  if(v.tab==='view')return options(s,v);
  if(v.tab==='edit'&&floor(s,v).bg&&floor(s,v).walls.length)return group(btn('tab:view','sample','查看覆盖','outline')+(pinButton(s,v,'标主路由','soft')||btn('tab:devices','ap','摆路由器','soft')));
  if(v.tab==='edit')return group(btn('tab:view','sample','查看覆盖','outline')+btn('tab:devices','ap','下一步 · 摆设备','primary'));
  if(v.tab==='devices')return group(btn('constraints','settings','选址设置','outline')+btn('run','search','自动选址','primary'));
  return btn('tab:view','sample','返回覆盖分析','outline full');
 }
 return {esc,icon,btn,attach,field,inp,nameInp,opts,sel,range,tag,note,head,detail,section,stack,grid,sub,coord,toggle,band,mats,gaps,noItem,apOpts,status,bar,group,left,more,gap,row,tool,names,icons,tools,nextRouter,connectionChoices,layers,goals,scopes,floorOpts,slabOpts,tipKeys,content,foot,progress,apType,optionName,furnitureKinds,reclass};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=UI;
