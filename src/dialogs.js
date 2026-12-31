'use strict';
const Dialogs=(()=>{
 const {esc,icon,btn,attach,field,inp,nameInp,sel,range,tag,note,head,detail,stack,grid,sub,coord,mats,group,left,more,gap,row,slabOpts}=UI;
 const {fmt,label}=Blueprint,{pct}=Insights;
 const trio=h=>'<div class="three">'+h+'</div>';
 const extra=(act,text,ic,style='outline')=>btn('local:'+act,ic,text,style);
 const intro=t=>'<p class="intro">'+t+'</p>';
 const canvas=(id,cls='thumb')=>'<canvas id="'+id+'" class="'+cls+'"></canvas>';
 function create(A){
  const dialog=document.querySelector('#dialog'),body=dialog.querySelector('#dialogBody');
  let active=null;
  const $=id=>body.querySelector('#'+id),el=k=>body.querySelector('[data-field="'+k+'"]');
  const val=k=>{const q=el(k);return q.type==='checkbox'?q.checked:q.type==='number'||q.type==='range'?q.valueAsNumber:q.value.trim()};
  function error(ex){
   const p=$('dialogError');if(!p)return;
   p.hidden=!ex;p.textContent=ex?.message||ex||'';
   if(ex)p.scrollIntoView({block:'nearest'});
  }
  function close(){
   active?.cleanup?.();active=null;if(dialog.open)dialog.close();
  }
  function run(k){
   try{
    const task=active;if(!task)return;
    if(k==='close'){close();return}
    if(k==='ok'){
     const form=$('dialogForm');
     if(!form.reportValidity())return;
     if(task.save?.()!==false&&active===task)close();
    }else if(k.startsWith('local:'))task.act?.(k.slice(6));
    else{close();A.go(k)}
   }catch(ex){error(ex)}
  }
  body.addEventListener('click',e=>{
   const b=e.target.closest('[data-act]');if(!b)return;
   e.preventDefault();e.stopPropagation();run(b.dataset.act);
  });
  body.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();run('ok')});
  body.addEventListener('input',e=>{e.stopPropagation();try{active?.input?.(e.target.dataset.field,e.target)}catch(ex){error(ex)}});
  body.addEventListener('change',e=>{e.stopPropagation();try{active?.change?.(e.target.dataset.field,e.target)}catch(ex){error(ex)}});
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
  dialog.addEventListener('click',e=>{
   if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}
  });
  function show(title,html,o={}){
   active?.cleanup?.();active=o;
   dialog.className=o.wide===true?'wide':o.wide||'';
   const ok=o.ok?'<button type="submit" id="confirm" class="primary">'+(o.okIcon?icon(o.okIcon):'')+o.ok+'</button>':'';
   const bar='<div class="dFoot">'+(o.before||'')+btn('close','',o.cancel||(o.ok?'取消':'关闭'),'outline')+ok+'</div>';
   body.innerHTML='<form id="dialogForm"><div class="dHead spread"><h2 id="dialogTitle">'+title+'</h2>'+btn('close','close','','icononly','aria-label="关闭"')+'</div><div class="dMain">'+html+'</div><div id="dialogError" hidden role="alert"></div>'+bar+'</form>';
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=0;o.load?.();
  }
  // Convert from the current CSS content area to the coordinates of the
  // rendered frame, including when orientation has changed since the last draw.
  function toLogical(e,w,h){
   const cv=e.currentTarget,b=cv.getBoundingClientRect();
   return {x:(e.clientX-b.left-(cv.clientLeft||0))*w/Math.max(1,cv.clientWidth),
           y:(e.clientY-b.top-(cv.clientTop||0))*h/Math.max(1,cv.clientHeight)};
  }
  function preview(id,s,index=0,opts={}){
   const cv=$(id),w=Math.max(72,cv.clientWidth||300),h=Math.max(70,cv.clientHeight||210),view=Blueprint.makeSurface(cv);
   const ctx=opts.heat?RF.setup(s):null,m=ctx?RF.stats(s,ctx):null;
   view.resize(w,h,Math.min(2,window.devicePixelRatio||1));
   view.draw(s,ctx,m,{mini:true,floor:s.floors[index].id,paper:true,getBg:A.getBg,...opts,layers:{dim:false,heat:!!opts.heat,labels:false,points:false,...opts.layers}});
   return view;
  }
  function wizard(){
   const p=Layout.spec;
   let sample=null,timer=0,n=0,parsed='',individual=false,rows=0;
   const userText='<div class="promptline">'+
    '<input id="description" type="text" maxlength="250" autocomplete="off" aria-label="一句话描述户型" placeholder="如  一楼90平两室一厅一卫，二楼65平三室一卫">'+
    extra('parse','填入参数','edit','soft')+'</div>';
   const mode=sel('sizeMode',[['total','全屋总面积'],['each','每层面积'],['size','每层宽 × 深']],'total');
   const general=stack(grid(field('总楼层数',inp('floors',1,1,6,1)),field('外框形状',sel('shape',Object.entries(Layout.shapes),p.shape)))+
    field('尺寸口径',mode)+'<div id="areaBox">'+field('面积 (m²)',inp('area',100,1,60000))+'</div><div id="dimsBox" hidden>'+grid(field('宽 (m)',inp('w',12,2,100)),field('进深 (m)',inp('h',8,2,100)))+'</div>'+
    trio(field('卧室',inp('bedrooms',3,0,12,1))+field('厅',inp('halls',1,0,6,1))+field('卫浴',inp('baths',1,0,8,1)))+
    sub('房间数按全屋合计。各层先按同一尺寸生成。')+
    field('层高 (m)',inp('rise',p.rise,2,8))+
    grid(field('主要内墙',sel('wall',mats,p.wall)),field('主要楼板',sel('slab',slabOpts,p.slab))));
   const fields=stack('<div class="nameCount">'+field('项目名称',nameInp('name',p.name,48))+field('设备总数',inp('apCount',1,1,8,1))+'</div>'+
    grid(attach(true,'furnished','摆放示例家具'),attach(false,'basement','含地下一层'))+
    '<div class="seg" id="wizardModes">'+btn('local:all','','整屋填写','on','id="oneMode"')+btn('local:each','','逐层填写','','id="eachMode"')+'</div>'+
    '<fieldset id="wholeHouse">'+general+'</fieldset>'+
    '<fieldset id="perLevel" hidden><div id="levelRows" class="stack"></div><div class="btns space">'+extra('add','在上方加一层','plus','soft')+extra('pop','去掉顶层','minus')+'</div></fieldset>');
   const screen='<div class="wizscreen">'+head('草图预览','<div id="miniTabs" class="inline wrap"></div>')+canvas('miniPlan')+'<div id="sizes"></div>'+
    note('请核对自动分区和实际住宅是否一致。楼梯作为对齐参考，生成后可以单独移动每层。')+
    btn('examples','grid','选择示例户型','link full')+'</div>';
   function spec(){
    const mode=val('sizeMode'),size=mode==='size';
    const defined=['name','floors','bedrooms','halls','baths','furnished','basement','shape','wall','slab','rise','apCount'];
    return {...Object.fromEntries(defined.map(k=>[k,val(k)])),areaMode:mode==='each'?'each':'total',area:val('area'),w:size?val('w'):null,h:size?val('h'):null};
   }
   function rowHTML(a,i){
    const k='r'+i+'_',size=a.w!=null;
    const names=grid(field('楼层名称',nameInp(k+'name',a.name,24)),field('形状',sel(k+'shape',Object.entries(Layout.shapes),a.shape)));
    const dims=grid(field('宽 (m)',inp(k+'w',a.w??10,2,100)),field('进深 (m)',inp(k+'h',a.h??8,2,100)));
    return '<section class="layerInputs"><div class="spread"><b>第 '+(i+1)+' 层</b>'+extra('floor'+i,'看本层','room','link')+'</div>'+names+
     grid(field('尺寸方式',sel(k+'mode',[['area','按面积'],['size','按宽和深']],size?'size':'area')),field('层高 (m)',inp(k+'rise',a.rise,2,8)))+
     '<div id="rA'+i+'">'+field('本层面积 (m²)',inp(k+'area',a.area??(a.w*a.h),1,10000))+'</div><div id="rD'+i+'">'+dims+'</div>'+
     trio(field('卧室',inp(k+'bedrooms',a.bedrooms,0,12,1))+field('厅',inp(k+'halls',a.halls,0,6,1))+field('卫浴',inp(k+'baths',a.baths,0,8,1)))+
     grid(field('内墙材料',sel(k+'wall',mats,a.wall)),field(i?'脚下楼板':'首层楼板（不计）',sel(k+'slab',slabOpts,a.slab)))+'</section>';
   }
   function putRows(values){
    rows=values.length;
    $('levelRows').innerHTML=sub('从最底层向上填写，层数包含地下室。分层文字中没有写出的室、厅、卫按 0 处理。')+values.map(rowHTML).join('');
   }
   function readRows(){
    return Array.from({length:rows},(_,i)=>{
     const k='r'+i+'_',get=name=>val(k+name),size=get('mode')==='size';
     const fields=['name','shape','wall','slab','rise','bedrooms','halls','baths'];
     return {...Object.fromEntries(fields.map(v=>[v,get(v)])),area:get('area'),w:size?get('w'):null,h:size?get('h'):null};
    });
   }
   function build(){
    if(!individual)return Layout.make(spec());
    const base={name:val('name'),furnished:val('furnished'),apCount:val('apCount'),basement:val('basement'),floors:rows};
    return Layout.makeFloors(base,readRows());
   }
   function sync(){
    $('wholeHouse').disabled=$('wholeHouse').hidden=individual;$('perLevel').disabled=$('perLevel').hidden=!individual;
    $('oneMode').classList.toggle('on',!individual);$('eachMode').classList.toggle('on',individual);
    const size=val('sizeMode')==='size';
    $('areaBox').hidden=size;$('dimsBox').hidden=!size;
    el('w').disabled=el('h').disabled=!size;el('area').disabled=size;
    if(individual)for(let i=0;i<rows;i++){
     const k='r'+i+'_',sel=val(k+'mode')==='size';
     $('rA'+i).hidden=sel;$('rD'+i).hidden=!sel;
     el(k+'w').disabled=el(k+'h').disabled=!sel;el(k+'area').disabled=sel;
    }
   }
   function draw(){
    if(!sample||!$('miniPlan'))return;
    n=G.clamp(n,0,sample.floors.length-1);
    const f=sample.floors[n];
    $('miniTabs').innerHTML=sample.floors.map((f,i)=>extra('floor'+i,esc(Blueprint.shorten(f.name,6)),'',n===i?'on tiny':'tiny')).join('');
    preview('miniPlan',sample,n,{layers:{labels:true}});
    $('sizes').innerHTML=left('<b>'+fmt(Insights.area(sample))+' m² · '+sample.floors.length+' 层</b>',tag(fmt(f.w,2)+' × '+fmt(f.h,2)+' m'))+
     sub('本层 '+fmt(G.area(f.outline))+' m²，'+f.rooms.length+' 个分区，'+f.items.length+' 件设施，'+sample.aps.filter(a=>a.floor===f.id).length+' 台设备。');
   }
   function refresh(){
    clearTimeout(timer);if(!$('miniPlan'))return;
    try{sample=build();draw();error('')}catch(e){
     sample=null;$('miniTabs').innerHTML='';$('miniPlan').width=1;$('sizes').innerHTML=note(esc(e.message),'warm');
    }
   }
   function parseText(){
    const description=$('description').value.trim(),multiple=Layout.readFloors(description),o=multiple?.base||Layout.read(description);
    parsed=description;
    for(const [k,v] of Object.entries(o)){
     const input=el(k);if(!input||v==null)continue;
     if(input.type==='checkbox')input.checked=v;else input.value=v;
    }
    el('sizeMode').value=o.w?'size':o.areaMode;
    individual=!!multiple;rows=0;$('levelRows').innerHTML='';
    if(individual)putRows(multiple.specs);
    n=0;sync();refresh();$('confirm').textContent='生成可编辑户型';
   }
   function switchMode(k){
    if(k==='each'){
     if(!rows){
      const base=spec();base.floors=Math.max(2,base.floors||2);
      putRows(Layout.split(base));
     }
     individual=true;
    }else if(k==='all')individual=false;
    else if(k==='add'||k==='pop'){
     const list=readRows();
     if(k==='add'){
      if(rows>=6)throw Error('最多支持 6 层。');
      list.push({...list.at(-1),name:(rows+1)+' 层'});n=rows;
     }else{
      if(rows<=1)throw Error('请保留至少一层。');
      list.pop();n=rows-2;
     }
     putRows(list);
    }
    sync();refresh();
   }
   show('新建户型',stack(group(btn('newphoto','image','上传平面图 · 识别墙和家具','primary wrapText')+btn('blank','blank','自己画户型','outline'))+
    head('或用面积和房间数生成')+sub('写一句话并点「填入参数」，也可直接改表格。生成后还能拖动墙和家具。')+userText+
    '<div class="wizard">'+fields+screen+'</div>'),{
    wide:'wizardDialog',ok:'生成可编辑户型',okIcon:'check',
    load(){
     sync();refresh();
     $('description').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();run('local:parse')}};
    },
    input(k){
     if(!k){$('confirm').textContent=$('description').value.trim()&&$('description').value.trim()!==parsed?'解析描述并预览':'生成可编辑户型';return}
     const row=k.match(/^r(\d+)_/);if(row)n=+row[1];
     sync();clearTimeout(timer);timer=setTimeout(refresh,110)
    },
    act(k){
     if(k==='parse')parseText();
     else if(k.startsWith('floor')){
      n=+k.slice(5);draw();
      if(window.innerWidth<761)$('miniPlan').scrollIntoView({block:'center'});
     }else switchMode(k);
    },
    save(){
     const raw=$('description').value.trim();
     if(raw&&raw!==parsed){parseText();return false}
     return A.replace(build(),'已生成草图，可以拖动调整家具与设备。')
    },
    cleanup(){clearTimeout(timer)}
   });
  }
  function examples(){
   const html=Layout.presets.map((p,i)=>btn('preset:'+p.key,'',canvas('ex'+i,'exmini')+'<b>'+esc(p.name)+'</b>'+sub(esc(p.description)),'example')).join('');
   show('示例户型',intro('点选任一示例即可试用。每个房间、节点和摆放位置都可以修改。')+'<div class="examples">'+html+'</div>',{
    wide:'wizardDialog',before:btn('new','plus','自己建户型','soft'),
    load(){Layout.presets.forEach((q,i)=>{const s=Layout.preset(q.key);preview('ex'+i,s,0,{mode:s.floors.length>1?'stack':'plan'})})}
   });
  }
  function blank(){
   show('从空白平面开始',stack(field('项目名称',nameInp('name','我的家',48))+grid(field('宽度 (m)',inp('w',12,2,100)),field('进深 (m)',inp('h',8,2,100)))+sub('从单层矩形开始，可重画任意无自交的多边形外框，再加楼层。')),{
    ok:'创建画布',save(){return A.replace(Home.blank(val('w'),val('h'),val('name')),'已创建空白平面。','edit')}
   });
  }
  function palette(){
   const selected=Catalog.items[A.v.item]?.group||Catalog.groups[0];
   const items=Object.entries(Catalog.items);
   const aliases={clutter:'纸箱 堆物 物品 收纳箱 包裹 障碍物',pillar:'承重柱 柱子 水泥柱',closet:'衣橱 衣帽间',desk:'办公桌 写字台 电脑桌',box:'光纤箱 配电箱 多媒体箱',fridge:'冰柜 冷柜',stairs:'楼梯间 挑空',lift:'升降机',custom:'其他 自定',shaft:'管井',bunk:'高低床',ac:'空调柜机',car:'车辆',rack:'服务器 网络柜',metal:'铁柜',glass:'玻璃墙',bookshelf:'书柜',toilet:'马桶',aquarium:'水族箱',tank:'水箱',sink:'洗脸盆',tv:'电视机',counter:'橱柜 灶台',appliance:'家电',shower:'浴室',shelf:'铁架'};
   function draw(group,query=''){
    const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const choices=items.filter(([k,a])=>words.length?words.every(word=>(a.name+' '+a.group+' '+k+' '+(aliases[k]||'')).toLowerCase().includes(word)):a.group===group);
    $('category').innerHTML=Catalog.groups.map((g,i)=>extra('g'+i,esc(g),'',!words.length&&group===g?'on':'')).join('');
    $('resultCount').textContent=choices.length?(words.length?'找到 '+choices.length+' 项':group+' · '+choices.length+' 项'):'没有找到，可以换个词，或用自定义设施填写实际尺寸。';
    $('photos').innerHTML=choices.map(([k,a])=>btn('pickItem:'+k,'',canvas('i'+k,'fmini')+'<b>'+esc(a.name)+'</b>'+sub(fmt(a.w,2)+' × '+fmt(a.h,2)+' m'),'fixture')).join('');
    for(const [k,a] of choices){
     const cv=$('i'+k),w=cv.width=192,h=cv.height=112,scale=Math.min((w-14)/a.w,(h-14)/a.h);
     FixtureArt.draw(cv.getContext('2d'),Catalog.make(k,0,0),G.pt((w-a.w*scale)/2,(h-a.h*scale)/2),scale,{heat:false});
    }
   }
   show('选择家具与设施',stack(intro('选一件，再点击图中位置放下。选中后可旋转、拉伸或填写实际尺寸。')+
    '<div class="promptline"><input type="search" id="facilitySearch" data-field="facilitySearch" placeholder="搜索家具、家电或结构" maxlength="40" aria-label="搜索全部设施" autocomplete="off">'+btn('pickItem:custom','plus','自定义','soft')+'</div>'+
    '<div id="category" class="inline wrap"></div><div class="hint" id="resultCount" role="status"></div><div id="photos" class="fixtureGrid"></div>'+
    sub('预设参数用于比较。自定义设施默认禁止放置设备，信号损耗为零。可按材质、实际高度和读数调整。')),{wide:true,load(){draw(selected)},
    input(k,t){if(k==='facilitySearch')draw(selected,t.value)},act(k){$('facilitySearch').value='';draw(Catalog.groups[+k.slice(1)])},
    save(){return false}});
  }
  function addLevel(){
   const s=A.s,f=A.f,index=s.floors.indexOf(f);
   const input=grid(field('宽 (m)',inp('w',f.w,2,100)),field('进深 (m)',inp('h',f.h,2,100)));
   show('新增楼层',stack(
    field('名称',nameInp('name',s.floors.length+1+' 层',24))+
    field('插入位置',sel('where',[['above','在「'+f.name+'」上方'],['below','在「'+f.name+'」下方']],'above'))+
    field('新楼层的起点',sel('copy',[['all','复制本层墙体、房间、设施和插座'],['shell','仅复制外框、内墙、门窗和房间'],['empty','单独设定矩形尺寸']],'shell'))+
    '<div id="floorWH" hidden>'+input+'</div>'+
    grid(field('层高 (m)',inp('rise',f.rise,2,8)),field('脚下楼板',sel('slab',slabOpts,f.slab)))+
    sub('复制时保留左右和上下偏移。底图、设备、常用点和读数都不会复制。添加楼层后，原实测记录转为历史记录。')),{
    ok:'添加楼层',change(){const empty=val('copy')==='empty';$('floorWH').hidden=!empty;
     if(val('where')==='below'&&index===0&&el('name').value===s.floors.length+1+' 层')el('name').value='地下一层';},
    save(){
     const o=Object.fromEntries(['name','where','copy','w','h','rise','slab'].map(k=>[k,val(k)]));
     const {t,floor}=Edit.floorAdd(s,f.id,o);return A.apply(t,{floor,fit:true,tab:'edit',notice:'新楼层已添加，可继续调整。'});
    }
   });
  }
  function manageLevels(){
   const s=A.s,v=A.v,h=Home.elevations(s);
   const rows=s.floors.map((f,i)=>'<div class="storey '+(v.floor===f.id?'chosen':'')+'">'+btn('editFloor:'+i,'floor','<span class="grow"><strong>'+esc(f.name)+'</strong>'+sub(fmt(G.area(f.outline))+' m² · 层高 '+fmt(f.rise,2)+' m · 基准高 '+fmt(h[i],2)+' m')+'</span>','entry')+'<div class="inline">'+
    btn('shiftUp:'+i,'up','','icononly','title="上移一层" aria-label="上移" '+(i===s.floors.length-1?'disabled':''))+
    btn('shiftDown:'+i,'down','','icononly','title="下移一层" aria-label="下移" '+(i===0?'disabled':''))+
    btn('dropLevel:'+i,'trash','','icononly danger','title="删除本层" aria-label="删除本层" '+(s.floors.length===1?'disabled':''))+'</div></div>').reverse();
   show('楼层设置',stack(intro('从顶层到最底层排列。点楼层名切换并编辑，箭头改变实际楼层顺序。')+rows.join('')+sub('基准高度相对最底层地面。增删或调序会改变传播路径，旧读数保留为历史记录。')+group(btn('align','layers','对齐上下层','outline',s.floors.length===1?'disabled':'')+btn('floorAdd','plus','加一层','soft',s.floors.length>=6?'disabled':''))));
  }
  function resize(){
   const f=A.f;
   show('修改「'+esc(f.name)+'」尺寸',stack(grid(field('左右宽度 (m)',inp('w',f.w,2,100)),field('上下进深 (m)',inp('h',f.h,2,100)))+
    '<div id="scaled"></div>'+note('本层轮廓、墙体、设施占地和各点位置将按比例缩放。门窗宽度随墙长变化，墙厚和设备高度保留。旧读数会转为历史记录。','warm')),{ok:'按比例缩放',input(){
     $('scaled').textContent='预计轮廓面积 '+fmt(G.area(f.outline)*val('w')*val('h')/(f.w*f.h))+' m²';
    },save(){
     if(A.s.aps.some(q=>q.floor===f.id&&q.locked)&&(val('w')!==f.w||val('h')!==f.h))throw Error('本层存在已锁定位置，请先在设备属性中解锁。');
     return A.apply(Home.resize(A.s,f.id,val('w'),val('h')),{fit:true,tab:'edit',notice:'已按比例修改本层。'});
    }});
  }
  function align(){
   const s=A.s,f=A.f,n=s.floors.indexOf(f),refs=UI.floorOpts(s).filter(([i])=>i!==n);
   if(!refs.length)throw Error('加一层后即可对齐两层。');
   const bases=[n,Math.max(0,n-1)||refs[0][0]],points=[null,null];
   function draw(i){
    const view=preview('a'+i,s,bases[i],{layers:{items:true,labels:false}}),cv=$('a'+i),p=points[i];
    if(p){
     const c=cv.getContext('2d'),a=view.screen(p);Blueprint.circle(c,a,7,'#165ed6','white',2);
    }
    cv.onpointerdown=e=>{
     e.preventDefault();
     const q=view.real(toLogical(e,view.width,view.height)),fl=s.floors[bases[i]];
     points[i]={x:G.clamp(q.x,0,fl.w),y:G.clamp(q.y,0,fl.h)};draw(i);summary();
    };
   }
   function offset(){
    const ref=s.floors[bases[1]];
    return {ox:+(ref.ox+points[1].x-points[0].x).toFixed(3),oy:+(ref.oy+points[1].y-points[0].y).toFixed(3)};
   }
   function summary(){
    $('alignText').textContent=points.every(Boolean)?'对齐后「'+f.name+'」向右偏移 '+fmt(offset().ox,2)+' m，向下偏移 '+fmt(offset().oy,2)+' m。':'还需要在'+(points[0]?'参考楼层':'当前楼层')+'选择对齐点。';
   }
   show('用同一处建筑特征对齐',stack(intro('在两张图上分别点同一个外墙角、立柱或楼梯口。参考层保持固定。')+
    grid(stack(head('移动 · '+esc(f.name))+canvas('a0','pickMap')),stack(field('参考楼层',sel('ref',refs,bases[1]))+canvas('a1','pickMap')))+
    '<div id="alignText" class="note"></div>'+sub('此次操作只调整本层水平偏移。两张图各自需要有正确的尺寸和相同朝向。')),{wide:true,ok:'应用对齐',
    load(){draw(0);draw(1);summary()},change(){bases[1]=+val('ref');points[1]=null;draw(1);summary()},
    save(){if(!points.every(Boolean))throw Error('请在两张图上各选一个对齐点。');
     const t=Home.clone(s);Object.assign(t.floors[n],offset());t.revision++;
     if(!A.apply(t,{tab:'edit'}))return false;
     A.v.ghost=String(bases[1]);A.render();A.message('两层已经对齐，紫色虚线是参考层。');}
   });
  }
  function tune(){
   const s=A.s;
   show('覆盖与环境参数',stack(field('达标门槛 (dBm)',inp('cut',s.threshold,-90,-40))+
    '<div class="btns">'+[[-60,'更严格'],[-67,'常用'],[-75,'较宽松']].map(([n,t])=>extra('cut'+n,t+' '+label(n),'','soft')).join('')+'</div>'+
    sub('门槛越接近 0，要求越高。它只用于划分强弱，不代表某项业务必然可用。')+
    grid(field('接收高度 (m)',inp('rx',s.rx,.1,Math.min(...s.floors.map(f=>f.rise))-.05)),field('距离衰减指数',inp('exponent',s.exponent,1.5,4)))+
    sub('热力图按接收高度切片。常用点和已录入的测量点保留各自高度。距离指数越大，远处估计越弱，默认 2.3。')+
    attach(s.learn,'learn','允许按每台设备的实测读数修正')+extra('defaults','恢复默认参数','reset')),{ok:'应用参数',
    act(k){if(k.startsWith('cut'))el('cut').value=k.slice(3);else{el('rx').value=1.1;el('exponent').value=2.3;el('cut').value=-67;el('learn').checked=true}},
    save(){return A.apply({...s,exponent:val('exponent'),threshold:val('cut'),rx:val('rx'),learn:val('learn')},{notice:'覆盖参数已更新。'})}
   });
  }
  function constraints(extend=false,initial={}){
   const s=A.s,v=A.v;
   if(extend&&s.aps.length>=8)throw Error('已达到 8 台设备上限。');
   const locks=s.aps.map((a,i)=>left(attach(a.locked,'l'+i,esc(a.name)),tag(esc(Insights.where(s,a))))).join('');
   function refresh(){
    const add=val('scope')==='add',compare=val('scope')==='compare';
    $('lockBox').hidden=add;$('scopeInfo').innerHTML=compare?note('比较三种选择。第一种只移动未锁定的设备，另两种保持原位，分别加一台有线节点或无线中继（18 dBm，离地 1.3 m）。'+(s.floors.length>1?'不允许跨层时，新设备只放在「'+esc(A.f.name)+'」。':'')+' 同分优先不加设备。'):add?note('保留全部已有设备，试加一台 18 dBm、高 1.3 m 的全向节点。分别比较有线和单跳无线。关闭跨层搜索时，在当前楼层「'+esc(A.f.name)+'」上选址。'):sub('保留设备高度、方向与功率。关闭跨层搜索时，各设备只在原楼层移动。');
   }
   show('选址设置',stack(field('优先目标',sel('goal',UI.goals(s),initial.goal??v.goal))+field('设备范围',sel('scope',UI.scopes(s),extend==='compare'?'compare':extend?'add':initial.scope??v.scope))+
    '<div id="scopeInfo"></div>'+attach(v.only,'only','只允许放在标记的插座位置')+
    (s.floors.length>1?attach(v.cross,'cross','允许在不同楼层间选择位置'):'')+
    attach(v.prefer,'prefer','优先选方便摆放的位置')+
    sub('有底图时优先考虑已标的书桌、工作台和电视柜两端。其他位置尽量靠近插座，避开杂物和通道。取消后按信号排序，仍会避开门口和禁放区。')+
    '<div id="lockBox" class="tight">'+head('锁定不动的设备')+locks+'</div>'+
    note('门口两侧各预留约 75 cm。同层设备至少相隔 70 cm。请补标常走的过道、杂物和实际插座。')+
    group(btn('tool:sockets','socket','标记插座','outline')+btn('mark:zones','zone','留出过道','outline')+btn('mark:clutter','box','标杂物堆','outline'))),{
    load:refresh,change:refresh,ok:'开始计算',okIcon:'search',before:extra('keep','仅保存设置'),
    act(k){if(k==='keep')save(false)},save(){return save(true)}
   });
   function save(start){
    const t=Home.clone(s),scope=val('scope'),goal=val('goal'),only=val('only'),prefer=val('prefer'),cross=s.floors.length>1&&val('cross');
    if(scope!=='add')t.aps.forEach((a,i)=>a.locked=val('l'+i));
    if(!['add','all','compare'].includes(scope)&&t.aps[+scope]?.locked)throw Error('本次选择的设备已锁定，请先取消锁定。');
    if(start&&scope!=='add'&&t.aps.every(a=>a.locked))throw Error('设备都已锁定。可解锁一台或选择原位增设一台。');
    if(t.aps.some((a,i)=>a.locked!==s.aps[i].locked)&&!A.apply(t))return false;
    Object.assign(A.v,{scope,goal,only,cross,prefer});close();A.render();if(start)A.go('run');
   }
  }
  function photo(img,startNew){
   let crop=null,p1=[],p2=[],mode='scale',box=null;
   const W=img.naturalWidth,H=img.naturalHeight,source=()=>crop||{x:0,y:0,w:W,h:H};
   const choices=[['blank','新建独立项目'],['layer','新增到本项目的上层'],['over','叠加到当前楼层，保留原墙体和家具']];
   const dims=()=>{
    const r=source(),len=val('len');
    if(val('dest')==='over')return {w:A.f.w,h:A.f.h};
    if(p2.length<2||G.dist(...p2)<2||!Number.isFinite(len)||len<=0)return null;
    const factor=len/G.dist(...p2);return {w:+(r.w*factor).toFixed(3),h:+(r.h*factor).toFixed(3)};
   };
   function draw(){
    const cv=$('photoPreview'),w=Math.max(210,cv.clientWidth),h=cv.clientHeight||240,dpr=Math.min(window.devicePixelRatio||1,2);
    cv.width=w*dpr;cv.height=h*dpr;
    const c=cv.getContext('2d'),r=source(),k=Math.min((w-12)/r.w,(h-12)/r.h);
    c.scale(dpr,dpr);
    box={x:(w-r.w*k)/2,y:(h-r.h*k)/2,k,w,h};
    c.drawImage(img,r.x,r.y,r.w,r.h,box.x,box.y,r.w*k,r.h*k);
    const project=q=>G.pt((q.x-r.x)*k+box.x,(q.y-r.y)*k+box.y);
    const pts=(mode==='scale'?p2:p1).map(project);
    if(pts.length===2){
     const [a,b]=pts;
     if(mode==='scale'){Blueprint.line(c,a,b,'#fff',5);Blueprint.line(c,a,b,'#1065df',2.5)}
     else Blueprint.box(c,Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(a.x-b.x),Math.abs(a.y-b.y),0,'#1765d82a','#1765d8',2);
    }
    pts.forEach((p,i)=>{Blueprint.circle(c,p,7,'#1765d8','white',2);Blueprint.text(c,i?'B':'A',p.x,p.y-15,13,'#195599',700)});
    const over=val('dest')==='over',cut=mode==='crop';
    $('photoPurpose').textContent=over?'会保留「'+A.f.name+'」现有的 '+A.f.walls.length+' 面内墙和 '+A.f.items.length+' 件设施，只换背景图片。若是另一套房子，请改选新建独立项目。':val('dest')==='layer'?'在当前层上方加一层，自动识别墙线和家具。原楼层保持不变。':'只需标一段已知长度。接下来自动识别墙线和家具，直接在原图上放路由器。图片仅在本机处理。';
    $('photoPurpose').className=over?'note warm':'note';
    $('pickLine').textContent=over?'结束裁剪':'定标';
    $('pickLine').hidden=over&&!cut;
    const size=dims(),ready=!cut&&!over&&p2.length===2;
    $('scaleHint').textContent=cut?['点一下要保留区域的左上角','再点右下角','检查选框，点「确认裁剪」'][p1.length]:over?'检查比例，图片将铺满本层。':['第 1 步　点标尺或已知长度的墙的一端','第 2 步　点这段距离的另一端','第 3 步　填写 A 到 B 的实际米数'][p2.length];
    $('confirm').disabled=cut||(!over&&!size);
    $('confirm').textContent=cut?'请先完成裁剪':over?'确认叠加到底图':p2.length<2?'请先在图上点两端':!size?'请填写实际长度':val('dest')==='layer'?'添加到上层':'下一步 · 识别墙和家具';
    $('cropDo').hidden=mode!=='crop';$('cropDo').disabled=p1.length!==2;
    $('lengthBox').hidden=!ready;el('len').disabled=!ready;
    $('scaleStatus').hidden=!ready;
    $('scaleStatus').textContent=size?'整张图约 '+fmt(size.w,2)+' × '+fmt(size.h,2)+' 米，请核对尺寸。':'输入米数后，这里会显示整张图的尺寸。';
    $('pickCrop').classList.toggle('on',mode==='crop');$('pickLine').classList.toggle('on',mode==='scale');
   }
   function revealLength(){
    // A sticky footer can cover a focused field even when it is inside the scrollport.
    el('len').focus({preventScroll:true});
    const bar=body.querySelector('.dFoot');
    if(!bar)return;
    const bottom=bar.getBoundingClientRect().top-10;
    const top=body.querySelector('.dHead').getBoundingClientRect().bottom+8;
    const needed=$('scaleStatus').getBoundingClientRect().bottom-bottom;
    const room=$('lengthBox').getBoundingClientRect().top-top;
    dialog.scrollTop+=Math.max(0,Math.min(needed,room));
   }
   function pick(e){
    if(val('dest')==='over'&&mode==='scale')return;
    e.preventDefault();const js=toLogical(e,box.w,box.h),r=source();
    const p={x:(js.x-box.x)/box.k+r.x,y:(js.y-box.y)/box.k+r.y};
    if(!G.inRect(p,r))return;
    const pts=mode==='scale'?p2:p1;
    if(pts.length===2){pts.length=0;if(mode==='scale')el('len').value=''}
    if(mode==='scale'&&pts.length===1&&G.dist(pts[0],p)<2){
     $('scaleHint').textContent='第 2 步　两点太近，请重新点另一端';return;
    }
    pts.push(p);draw();
    if(mode==='scale'&&p2.length===2)revealLength();
   }
   const tools=btn('local:crop','fit','裁剪','outline','id="pickCrop"')+btn('local:scale','edit','定标','outline','id="pickLine"')+
    btn('local:doCrop','check','确认裁剪','soft','id="cropDo"')+extra('reset','还原','reset');
   show('导入户型图 · 确认比例',stack(field('把图片用在哪里',sel('dest',choices,startNew?'blank':'over'))+'<div id="photoPurpose" class="note"></div>'+ '<div class="inline wrap">'+tools+'</div><div class="hint" id="scaleHint" role="status"></div>'+canvas('photoPreview','photo')+
    '<div id="lengthBox">'+left(field('A 到 B 的实际距离（米）','<input type="number" inputmode="decimal" data-field="len" step="any" min="0.05" max="150" placeholder="例如 3.6" required>'),extra('remark','重选两点','','outline'))+'</div><div id="scaleStatus" class="note" role="status"></div>'+
    sub('请使用俯视平面图，建议先裁掉白边。可识别彩色分区图和黑白双线图，斜墙和不规则房间需人工核对。')),{wide:true,ok:'使用这张底图',
    load(){$('photoPreview').onpointerdown=pick;draw()},
    input:draw,change:draw,act(k){
     if(k==='doCrop'){
      const r=G.bounds(p1);if(Math.min(r.w,r.h)<18)throw Error('选择的区域太小，请重新点两个对角。');
      crop=r;p1=[];p2=[];mode='scale';el('len').value='';
     }else if(k==='reset'){crop=null;p1=[];p2=[];mode='scale';el('len').value=''}
     else if(k==='remark'){p2=[];el('len').value='';error(null)}
     else mode=k;
     draw();
    },save(){
     if(mode==='crop')throw Error('请先完成裁剪或切换到定标。');
     const size=dims(),dest=val('dest');
     if(!size)throw Error('请选择一段已知长度的两端并填写真实距离。');
     if(Math.min(size.w,size.h)<2||Math.max(size.w,size.h)>100)throw Error('定标后单边应在 2～100 米，请检查比例与裁剪。');
     if(dest==='over'&&(A.f.walls.length||A.f.items.length)&&!A.ask('确认把图片叠在当前墙线和家具下方？若要分析新房子，请取消并选择「新建独立项目」。'))return false;
     const {data,pic}=Vault.raster(img,crop),bg={data,opacity:.76};
     let t,floor,ok;
     if(dest==='blank'){
      t=Home.blank(size.w,size.h,'我的户型图');t.floors[0].bg=bg;
      ok=A.replace(t,'','edit');
     }else{
      if(dest==='layer'){
       ({t,floor}=Edit.floorAdd(A.s,A.v.floor,{name:A.s.floors.length+1+' 层',where:'above',copy:'empty',...size,rise:A.f.rise,slab:A.f.slab}));
      }else{t=Home.clone(A.s);floor=A.v.floor}
      Home.floorOf(t,floor).bg=bg;
      ok=A.apply(t,{floor,tab:'edit',fit:true,notice:'已导入底图。可识别户型或手动描墙。'});
     }
     if(!ok)return false;
     A.v.layers.bg=true;A.v.layers.heat=false;A.render();
     if(dest!=='over'){A.message('');trace(pic,true)}
    }
   });
  }
  function facade(i){
   const s=A.s,f=A.f,g=f.exterior?.[i];
   if(!g)return;
   const mid=G.mix(g.a,g.b,.5);
   const edge=G.edges(f.outline).find(e=>G.project(g.a,e.a,e.b).d<1e-7&&G.project(g.b,e.a,e.b).d<1e-7);
   const length=G.dist(edge.a,edge.b);
   show('外墙门窗 · '+(i+1),stack(
    sub(esc(f.name)+'，中心距左 '+fmt(mid.x,2)+' 米、距上 '+fmt(mid.y,2)+' 米，宽 '+fmt(G.dist(g.a,g.b),2)+' 米。')+
    field('类型与状态',sel('kind',[...Object.entries(G.openings),['remove','删除开口，恢复为外墙']],g.kind))+
    grid(field('开口宽度 (m)',inp('span',G.dist(g.a,g.b),.25,Math.min(80,Math.ceil(length*1e4)/1e4))),
      field('中心距橙色起点 (m)',inp('offset',G.dist(edge.a,mid),0,length)))+
    canvas('facadePos','pickMap')),{
     ok:'保存更改',load(){
      const v=preview('facadePos',s,s.floors.indexOf(f),{layers:{bg:true}});
      const c=$('facadePos').getContext('2d'),p=v.screen(edge.a);
      Blueprint.line(c,v.screen(g.a),v.screen(g.b),'#e67700',6);
      c.beginPath();c.arc(p.x,p.y,5,0,Math.PI*2);c.fillStyle='#e67700';c.fill();
     },save(){
      const t=Home.clone(s),o=t.floors[s.floors.indexOf(f)].exterior;
      if(val('kind')==='remove')o.splice(i,1);
      else{
       const width=val('span'),center=val('offset'),at=d=>G.mix(edge.a,edge.b,G.clamp(d/length,0,1));
       if(center-width/2< -.0001||center+width/2>length+.0001)throw Error('开口超出这段外墙。请调整中心位置或减小宽度。');
       if(Math.abs(width-G.dist(g.a,g.b))>.000051||Math.abs(center-G.dist(edge.a,mid))>.000051)
        o[i]={a:at(center-width/2),b:at(center+width/2)};
       o[i].kind=val('kind');
      }
      t.revision++;return A.apply(t,{tab:'edit',notice:'已更新外墙开口，可以撤销。'});
     }
    });
  }
  // Explicit places to test are temporary, independent of the socket map.
  function pickSites(request,initial=[],failure='',reason=''){
   const s=A.s,v=A.v,sites=initial.slice(),scope=request.scope;
   const add=scope==='add',compare=scope==='compare';
   const moving=s.aps.filter((a,i)=>!add&&!a.locked&&(scope==='all'||compare||+scope===i));
   const fixed=s.aps.filter(a=>!moving.includes(a));
   const needed=add||compare?1:moving.length;
   const floors=s.floors.filter(f=>v.cross||moving.some(a=>a.floor===f.id)||((add||compare)&&request.floor===f.id));
   let f=floors.find(q=>q.id===v.floor)||floors[0];
   if(!f)throw Error('请先解锁待移动的路由器。');
   const mode=UI.scopes(s).find(([k])=>String(k)===String(scope))?.[1]||'比较位置';
   function draw(hint=''){
    const cv=$('sitePreview');if(!cv)return;
    const view=preview('sitePreview',s,s.floors.indexOf(f),{aps:fixed,layers:{items:!f.bg,bg:true,sockets:false,grid:false}});
    const c=cv.getContext('2d');
    sites.forEach((p,i)=>{
     if(p.floor!==f.id)return;
     const q=view.screen(p);
     Blueprint.circle(c,q,11,'#007563','#fff',2);
     Blueprint.text(c,String(i+1),q.x,q.y,12,'#fff',700);
    });
    const missing=floors.filter(g=>!v.cross&&!compare&&sites.filter(p=>p.floor===g.id).length<
     (add?1:moving.filter(a=>a.floor===g.id).length));
    const enough=sites.length>=needed&&!missing.length;
    $('siteCount').textContent='已选 '+sites.length+' 处'+(enough?'':missing.length?' · 请补选'+missing.map(q=>'「'+q.name+'」').join('')+'的位置':' · 至少选 '+needed+' 处');
    $('siteHint').textContent=hint||(!f.walls.length&&f.bg?'本层没有标内墙，信号估算可能偏高。':'再点编号即可取消。只在本次比较中使用，不会改动已标的插座。');
    $('siteHint').className=hint?'note warm':'hint';
    $('confirm').disabled=!enough;
    $('confirm').textContent=sites.length===1&&enough?'试算这个位置':'只比较选中位置';
    cv.onpointerdown=e=>{
     e.preventDefault();
     const pixel=toLogical(e,view.width,view.height),p={...view.real(pixel),floor:f.id};
     const hit=sites.findIndex(q=>q.floor===f.id&&G.dist(pixel,view.screen(q))<13);
     if(hit>=0){sites.splice(hit,1);draw();return}
     const review=PlanSearch.review(s,p,fixed,fixed.length);
     if(review.blocked){draw(review.blocked);return}
     if(sites.length>=Home.limits.sockets){draw('候选点已满，请取消部分点位。');return}
     sites.push(p);draw(review.warnings.join(' '));
    };
   }
   function refresh(){
    draw();
    if(f.bg&&!A.getBg(f)){
     const el=$('sitePreview'),current=f;
     A.fetchBg(f).then(img=>{if(img&&f===current&&el===$('sitePreview'))draw()});
    }
   }
   show(reason?'请点一下能放路由器的位置':'只比较能放的位置',stack(
    (reason?note(reason+' 不确定时可先取消，量好位置再选。','warm'):'')+
    intro('在图上点一处或多处有电源、放得下路由器的桌面或墙架。避开门口和杂物。')+
    sub(esc(mode)+(v.only?' · 本次点选临时代替「仅限插座位置」。':'')+(v.cross?' · 允许跨层。':''))+
    (floors.length>1?field('楼层',sel('siteFloor',floors.map(q=>[q.id,q.name]),f.id)):'')+
    canvas('sitePreview','pickMap')+
    left('<b id="siteCount" role="status"></b>',extra('clearSites','清空','','tiny outline'))+
    '<div id="siteHint" role="status"></div>'),{
    wide:true,ok:'只比较选中位置',
    load(){refresh();if(failure)error(failure)},
    change(k){if(k==='siteFloor'){f=floors.find(q=>q.id===val(k))||f;refresh()}},
    act(k){if(k==='clearSites'){sites.length=0;error();draw()}},
    save(){
     if($('confirm').disabled)throw Error('请先在图上选好可摆放的位置。');
     A.run(sites.slice(),request);
    }
   });
  }
  function trace(image,fromPhoto=false,itemsOnly=false){
   const s=A.s,f=A.f,n=s.floors.indexOf(f),img=Vault.raster(image),data=img.pic.getContext('2d').getImageData(0,0,img.w,img.h).data;
   const fresh=PlanReader.available(s,f),readItems=fresh||itemsOnly;
   const titles=itemsOnly?{}:{walls:'内墙',door:'门洞',window:'窗户',rooms:'分区'};
   if(readItems)titles.items='家具';
   const firstPin=fromPhoto&&fresh&&s.floors.length===1&&s.aps.length===1&&!s.aps[0].locked&&s.aps[0].floor===f.id;
   let weakLines=new Set(),draft,groups,tab='walls',timer,hidden=false,bold=[];
   const boundary=()=>!!draft.outline&&val('useBoundary');
   const enabled=o=>o.wall?o.wall.keep:!o.outside||boundary();
   const selected=o=>o.keep&&enabled(o);
   const list=k=>groups[k].filter(selected);
   const modes=[['auto','自动判断'],['tint','彩色填充分区图'],['scan','黑白双线图'],['lines','只提取直墙']];
   function collect(){
    const walls=list('walls').map(o=>({...o.q,mat:val('wall'),gaps:o.gaps.filter(selected).map(k=>k.q)}));
    const rooms=list('rooms').map(o=>o.q),exterior=[...list('window'),...list('door')].filter(o=>!o.wall).map(o=>o.q);
    return {walls,rooms,exterior,items:list('items').map(o=>o.q)};
   }
   function itemRow({q,likely},i){
    const kinds=UI.furnitureKinds.some(([k])=>k===q.kind)?UI.furnitureKinds:[...UI.furnitureKinds,[q.kind,Catalog.items[q.kind].name]];
    return '<div class="traceItem">'+attach(likely,'itemKeep'+i,'<b>'+(i+1)+'</b><span>'+(likely?'推荐':'待核对')+'</span>')+
     sel('itemKind'+i,kinds,q.kind,'aria-label="第 '+(i+1)+' 件家具的类型"')+
     '<span class="hint">'+fmt(q.w,2)+' × '+fmt(q.h,2)+' m</span></div>';
   }
   function drawItems(c,view,items){
    const active=tab==='items',count=groups.items.length;
    $('traceFurnitureList').hidden=!active||!count;
    $('recoverItems').hidden=!active||!count;
    $('traceChoice').hidden=!groups[tab].some(enabled);
    $('traceFurniture').hidden=!readItems;
    if(!readItems)return;
    const byKind=new Map();
    for(const q of items)byKind.set(q.kind,(byKind.get(q.kind)||0)+1);
    const summary=Array.from(byKind,([kind,num])=>(kind==='tv'?'疑似电视柜':Catalog.items[kind].name)+' × '+num).join('、');
    $('traceItemSummary').textContent=count?'已选 '+items.length+' 件家具'+(summary?' · '+summary:'')+(count>items.length?'，另有 '+(count-items.length)+' 件未选':''):
     itemsOnly?'未识别出可补充的家具。':'未识别出家具。';
    $('traceItemTip').textContent=f.items.length>=Home.limits.items?'本层已达到 '+Home.limits.items+' 件设施的上限。':count?(byKind.has('tv')?'选址会避开床、沙发和衣柜，并试算电视柜两端。请核实台面。':'自动选址会避开所选占地。')+(active?'可点图取消，也可按编号改类型。转角沙发请核对短边。':'点「家具」核对或改类型。'):'可在「设施」里手动补充。';
    groups.items.forEach(({q,keep},i)=>{
     if(active){el('itemKeep'+i).checked=keep;el('itemKind'+i).value=q.kind}
     if(hidden||!active&&(tab!=='walls'||!keep))return;
     const a=view.screen(q),w=q.w*view.scale,h=q.h*view.scale;
     const color=keep?'#007563':'#99520b';
     c.save();
     if(!keep)c.setLineDash([4,3]);
     Blueprint.box(c,a.x,a.y,w,h,2,keep?'#00af8830':'#ffbe4926',color,active?2:1.5);
     c.restore();
     if(active||w>46&&h>18){
      const x=a.x+w/2,y=a.y+h/2;
      const caption=active?String(i+1):Catalog.items[q.kind].name;
      const half=active?Math.max(8,caption.length*4+3):caption.length*6+4;
      Blueprint.box(c,x-half,y-8,2*half,16,4,color);
      Blueprint.text(c,caption,x,y,11,'white',700);
     }
    });
   }
   function draw(){
    if(!draft)return;
    const cv=$('tracePreview');if(!cv)return;
    const q=collect(),extended=!!draft.outline;
    const floor=boundary()?{...f,outline:draft.outline,exterior:q.exterior}:f;
    const plan={...s,floors:s.floors.map(t=>t===f?floor:t)};
    const view=preview('tracePreview',plan,n,{aps:[],getBg:()=>img.pic,proposed:hidden||tab==='items'?[]:q.walls,layers:{bg:true}});
    const c=cv.getContext('2d'),color=o=>selected(o)?'#006ce0':'#b33636';
    const paint=o=>Blueprint.line(c,view.screen(o.a),view.screen(o.b),color(o),tab==='walls'?2.5:5,selected(o)?[]:[4,4]);
    const marks=bold.filter(({i})=>i<groups.walls.length?groups.walls[i].keep:boundary());
    $('weightToggle').hidden=!marks.length;
    $('weightHint').hidden=hidden||tab!=='walls'||!draft.walls.length;
    $('weightText').textContent=(marks.length?'粗线只供核对。':'')+'仅凭平面图无法确定承重或墙材。';
    if(hidden){
     const origin=view.screen(G.pt(0,0));
     c.clearRect(0,0,view.width,view.height);
     c.drawImage(img.pic,origin.x,origin.y,f.w*view.scale,f.h*view.scale);
    }else{
     if(tab==='walls'&&val('showBold')){
      for(const g of marks){
       Blueprint.line(c,view.screen(g.a),view.screen(g.b),'#fff9e3',5);
       Blueprint.line(c,view.screen(g.a),view.screen(g.b),'#da690e',3.2);
      }
     }
     if(tab==='rooms')groups.rooms.forEach((o,i)=>{
      const a=view.screen(o.q),w=o.q.w*view.scale,h=o.q.h*view.scale;
      Blueprint.box(c,a.x+1,a.y+1,w-2,h-2,2,selected(o)?'#008c7b30':'#e440351c',color(o),1.5);
      Blueprint.text(c,String(i+1),a.x+w/2,a.y+h/2,13,color(o),700);
     });
     else if(tab!=='items')groups[tab].forEach(o=>{if(!enabled(o))return;if(tab!=='walls'||!o.keep)paint(o)});
    }
    drawItems(c,view,q.items);
    function pick(e){
     e.preventDefault();if(timer||hidden)return;
     const p=view.real(toLogical(e,view.width,view.height));
     const hit=tab==='rooms'||tab==='items'?groups[tab].find(o=>G.inRect(p,o.q)):groups[tab].filter(enabled)
       .map(o=>[o,G.project(p,o.a,o.b).d]).sort((a,b)=>a[1]-b[1]).find(([,d])=>d<12/view.scale)?.[0];
     if(hit){hit.keep=!hit.keep;draw()}
    }
    // On touchscreens, a scroll cancels the pointer before release.
    cv.onpointerdown=e=>{if(e.pointerType!=='touch')pick(e)};
    cv.onpointerup=e=>{if(e.pointerType==='touch')pick(e)};
    $('traceTabs').innerHTML=Object.keys(titles).map(k=>btn('local:view-'+k,'',titles[k]+' '+(k==='items'?groups.items.length:list(k).length),k===tab?'on':'','aria-pressed="'+(k===tab)+'" '+(!groups[k].some(enabled)?'disabled':''))).join('');
    const ready=q.walls.length||q.exterior.length||q.rooms.length||q.items.length;
    let hint=tab==='items'?groups.items.length?'点图中家具可取消或恢复。绿色实框保留，橙色虚框跳过。':'请检查图中是否有清晰的床、沙发或衣柜符号。':
     draft.warning||(!draft.walls.length?'没找到清晰的墙线，试试其他识别方式或手动画墙。':
      !ready?'请至少保留一项，或取消后手动描墙。':
      '点图中'+titles[tab]+'可取消或恢复。'+(tab==='rooms'?'分区是近似矩形，名称可改。':tab==='walls'?'红色跳过，其他保留。':'取消后该段按墙计算。'));
    if(firstPin&&!q.walls.length){
     const caution=draft.walls.length?'未选内墙，试摆时会按开阔空间估算。':'没有识别出内墙。可切换识别方式，或先按无内墙试摆，结果可能偏高。';
     hint=(tab==='items'?hint:'')+caution;
    }
    $('traceText').textContent=hidden?'正在对照底图，点「显示标记」继续核对。':hint;
    $('traceBoundary').hidden=!extended;
    $('traceInfo').textContent=itemsOnly?'仅补充新识别的家具，已有的墙线、家具和设备保持不变。':extended&&!boundary()?'已保留原边界，外墙门窗将一起跳过。':extended?(draft.method==='tint'?'彩色分区':'黑白双线')+' · 轮廓内约 '+fmt(G.area(draft.outline),1)+' m²。请核对凹角、阳台和公共走廊。':
     fresh?weakLines.size?'已跳过 '+weakLines.size+' 条穿过家具的细线，请核对红线和门口。':'当前只提取直墙，不自动添加门窗和分区。':'已保留本层布局，只补充直墙。';
    $('rawToggle').textContent=hidden?'显示标记':'对照底图';
    $('confirm').hidden=itemsOnly&&!groups.items.length;
    $('confirm').disabled=!!timer||!ready&&!firstPin;
    $('confirm').textContent=itemsOnly?'加入 '+q.items.length+' 件家具':firstPin?!q.walls.length?'按无内墙试摆':'确认并在原图放路由器':extended||q.items.length?'使用已选结果':'加入已选墙体';
   }
   function detect(){
    timer=0;if(!$('tracePreview'))return;
    tab='walls';hidden=false;
    draft=itemsOnly?{walls:[],rooms:[],exterior:[]}:PlanReader.detect(f,data,img.w,img.h,val('cut'),fresh?val('method'):'lines');
    bold=itemsOnly?[]:WallWeight.onPlan({...f,outline:draft.outline||[],walls:draft.walls,exterior:draft.exterior},data,img.w,img.h);
    groups={walls:[],rooms:[],door:[],window:[],items:[]};
    if(readItems){
     const plan=itemsOnly?f:{...f,outline:draft.outline||f.outline,walls:draft.walls,rooms:draft.rooms,exterior:draft.exterior};
     // On a fresh line trace only, a dimension through the centre of a
     // symbol is often mistaken for a partition. Allow the user to restore
     // these thin candidates. Never discard pre-existing walls on re-scan.
     const reconcile=!itemsOnly&&fresh&&draft.method==='lines'&&val('method')==='auto';
     const found=FurnitureReader.detect(reconcile?{...plan,walls:plan.walls.filter(w=>w.cm>8)}:plan,data,img.w,img.h);
     weakLines=new Set(reconcile?plan.walls.filter(w=>w.cm<=8&&found.some(t=>t.likely&&FurnitureReader.crosses(t.item,w))):[]);
     groups.items=found.map(({item,likely})=>({q:item,initial:item,keep:likely,likely}));
     if(itemsOnly||!draft.walls.length&&groups.items.length)tab='items';
     $('traceFurnitureList').innerHTML=groups.items.map(itemRow).join('');
    }
    function opening(q,a,b,wall=null){
     const o={q,a,b,wall,outside:!wall,keep:true};groups[q.kind==='window'?'window':'door'].push(o);return o;
    }
    draft.walls.forEach(q=>{
     const wall={q,a:q.a,b:q.b,keep:!weakLines.has(q)},L=G.dist(q.a,q.b);
     wall.gaps=q.gaps.map(o=>opening(o,G.mix(q.a,q.b,o.t-o.width/(2*L)),G.mix(q.a,q.b,o.t+o.width/(2*L)),wall));
     groups.walls.push(wall);
    });
    draft.rooms.forEach(q=>groups.rooms.push({q,keep:true}));
    draft.exterior.forEach(q=>opening(q,q.a,q.b));
    draw();
   }
   show(itemsOnly?'补识别图中家具':firstPin?'核对自动标出的墙线和家具':'核对识别结果',stack(
    left('<span class="hint" id="traceInfo"></span>',btn('local:raw','','对照底图','tiny soft','id="rawToggle"'))+
    '<div class="seg" id="traceTabs" aria-label="选择要核对的内容"></div>'+
    '<div id="traceFurniture" hidden><strong id="traceItemSummary" aria-live="polite"></strong><div class="hint" id="traceItemTip"></div></div>'+
    canvas('tracePreview','pickMap trace')+
    '<div class="traceActions"><div id="traceText" class="hint" role="status"></div><div id="traceChoice" class="btns">'+
    extra('all','全选','','tiny soft')+extra('none','清空','','tiny outline')+btn('local:recommended','','恢复推荐','tiny outline','id="recoverItems" hidden')+'</div></div>'+
    '<div id="traceFurnitureList" hidden></div>'+
    '<div id="weightHint"><span id="weightToggle">'+attach(true,'showBold','突出图中粗线')+'</span><span id="weightText"></span></div>'+
    '<div id="traceBoundary" hidden>'+attach(true,'useBoundary','采用识别的外轮廓及外墙门窗')+'</div>'+
    (itemsOnly?'':grid(field('识别方式',sel('method',fresh?modes:[modes[3]],fresh?'auto':'lines')),field('内墙材料（估算用）',sel('wall',mats,A.v.wall)))+
    more('识别设置与限制',field('深色阈值',range('cut',128,28,215))+sub('调整阈值或切换方式会重新识别，重置勾选和家具类型。内部门洞的开关状态请核对。取消门窗会将该段补成墙。分区是近似矩形，名称可以再改。')))),{
    wide:true,ok:'使用已选结果',cancel:itemsOnly?'关闭':'取消',load:detect,
    change(k){
     const m=/^item(Keep|Kind)(\d+)$/.exec(k);
     if(m){
      const o=groups.items[+m[2]];
      if(m[1]==='Keep')o.keep=val(k);
      else{o.q=UI.reclass(o.q,val(k));o.keep=true}
      hidden=false;draw();
     }else if(k==='showBold'){draw()}
     else if(k==='method'){clearTimeout(timer);detect()}
     else if(k==='useBoundary'){if(!groups[tab].some(enabled))tab='walls';hidden=false;draw()}
    },
    input(k){if(k==='cut'){clearTimeout(timer);$('confirm').disabled=true;$('traceText').textContent='正在重新识别…';timer=setTimeout(detect,180)}},
    act(k){
     if(timer)return;
     if(k.startsWith('view-')){tab=k.slice(5);hidden=false}
     else if(k==='raw')hidden=!hidden;
     else if(k==='all'||k==='none'){groups[tab].filter(enabled).forEach(o=>o.keep=k==='all');hidden=false}
     else if(k==='recommended'){groups.items.forEach(o=>{o.q=o.initial;o.keep=o.likely});hidden=false}
     draw();
    },
    cleanup(){clearTimeout(timer)},save(){
     if(timer)throw Error('请稍等，识别还没结束。');
     const t=Home.clone(s),dest=t.floors[n],q=collect();
     if(!q.walls.length&&!q.rooms.length&&!q.exterior.length&&!q.items.length){
      if(!firstPin)throw Error('请至少保留一项。');
      A.setTool('moveMain');A.v.firstPin=true;A.render();return;
     }
     if(boundary()){dest.outline=draft.outline;dest.exterior=q.exterior}
     if(draft.outline)dest.rooms=q.rooms;
     dest.walls.push(...q.walls);dest.items.push(...q.items);t.revision++;
     const showItems=!!q.items.length;
     if(firstPin)return A.apply(t,{tab:'devices',tool:'moveMain',firstPin:true,showItems});
     if(itemsOnly)return A.apply(t,{tab:A.v.tab,tool:A.v.tool,firstPin:A.v.firstPin,showItems,notice:'已补充 '+q.items.length+' 件家具，已纳入选址。'});
     return A.apply(t,{tab:'edit',showRooms:!!q.rooms.length,showItems,notice:'已加入 '+q.walls.length+' 面内墙'+(showItems?'、'+q.items.length+' 件家具':'')+'。请检查门窗、分区和设备位置。'});
    }
   });
  }
  // Plan all stops before collecting RSSI. Only an explicit save mutates the
  // project. Reserve coordinates, never invented readings, while choosing.
  function guide(){
   const {s,v,f}=A,level=s.floors.indexOf(f),prior=s.samples.filter(r=>!r.demo);
   if(!s.enhanced)throw Error('请先开启增强模拟。');
   const capacity=Home.limits.samples-prior.length;
   if(!capacity)throw Error('读数已满。请先导出备份并清理旧记录。');
   let i=v.dataAP,at=0,stops=[],batch=v.batch,source='',choices=[];
   const keys=['guideDb1','guideDb2','guideDb3'];
   const occupied=p=>f.items.some(t=>G.inRect(p,t));
   const nearby=p=>s.aps.some(a=>a.floor===f.id&&G.dist(a,p)<.7);
   const grid=A.walkGrid();
   function plan(index,requested){
    const ap=s.aps[index],reserved=[],cache=new Map(),next=[];
    const walk=Measure.walkPlan(s,index,f.id,v.batch,p=>!occupied(p)&&!nearby(p)&&G.freePosition(f,p,.1));
    const repeat=requested===undefined?
     walk.sources.find(q=>q.name===v.from)||walk.sources[0]:walk.sources.find(q=>q.name===requested);
    if(repeat)for(const point of repeat.points.slice(0,capacity))next.push({...point,values:['','','']});
    const power=p=>{
     const k=p.x+'|'+p.y+'|'+p.z;
     if(!cache.has(k))cache.set(k,RF.power(A.ctx,ap,index,p,true));
     return cache.get(k);
    };
    // Names link samples across batches, so a second walk must not reuse
    // the first walk's identifiers for physically different locations.
    const names=new Set(prior.map(q=>q.site));
    let serial=1;
    while(!repeat&&next.length<Math.min(capacity,6)){
     const q=Measure.suggest({...s,samples:prior.concat(reserved)},index,grid,power,f.id);
     if(!q)break;
     const p={floor:f.id,x:q.x,y:q.y,z:s.rx},holdout=next.length>=4;
     while(names.has('引导点'+serial))serial++;
     next.push({p,holdout,site:'引导点'+serial++,values:['','','']});
     reserved.push({...p,ap:ap.id,band:s.band,revision:s.revision,holdout});
    }
    if(!next.length)throw Error('本层找不到分散的空地。请换楼层，或在实测页手动点图记录。');
    i=index;at=0;stops=next;batch=walk.batch;source=repeat?.name||'';choices=walk.sources;
   }
   function filled(q){return q.values.some(Boolean)}
   function readings(q){
    return q.values.filter(Boolean).map(t=>{
     const text=t.replace('−','-'),value=-Math.abs(Number(text));
     if(!/^-?\d+(?:\.\d+)?$/.test(text)||value< -120||value> -10)
      throw Error('请填写 −120 到 −10 之间的 dBm 数字，如 −65 或 65。');
     return value;
    });
   }
   function finish(){
    if(A.s!==s)throw Error('户型已变化，请重新开始测量。');
    const rows=stops.flatMap(q=>readings(q).map(db=>Home.reading(s,i,q.p,db,{site:q.site,batch,holdout:q.holdout})));
    if(!rows.length)throw Error('请至少填写一条读数。');
    if(!A.merge(Measure.merge(s,rows)))return false;
    A.v.dataAP=i;A.v.batch=batch;A.v.layers.data=true;
    if(source){A.v.from=source;A.v.to=batch}
    A.render();
    return true;
   }
   function replacePoint(p){
    if(source)throw Error('复测需保持原位置。可以跳过，或改为选择新测点。');
    if(filled(stops[at]))throw Error('此点已有读数。要换位置，请先清空本点的读数。');
    if(!G.freePosition(f,p,.3)||occupied(p)||nearby(p))throw Error('请点室内空地，避开家具、墙边和路由器。');
    const used=prior.filter(r=>r.revision===s.revision&&r.ap===s.aps[i].id&&r.band===s.band&&r.floor===f.id);
    if(used.some(r=>G.dist(r,p)<.55)||stops.some((q,j)=>j!==at&&G.dist(q.p,p)<.55))
     throw Error('这里离其他测点太近，请相隔至少 55 厘米。');
    stops[at].p=p;refresh();
   }
   function draw(){
    const cv=$('guideMap');
    const view=preview('guideMap',s,level,{aps:[s.aps[i]],layers:{bg:true,items:!f.bg,grid:false,sockets:false}});
    const c=cv.getContext('2d');
    function mark(q,j){
     const p=view.screen(q.p),active=j===at,color=active?'#006d5c':filled(q)?'#175abc':'#526977';
     if(active)Blueprint.circle(c,p,17,'#c2ffe9','#006d5c',1.5);
     Blueprint.circle(c,p,active?13:10,color,'white',2);
     Blueprint.text(c,String(j+1),p.x,p.y,active?14:11,'white',700);
    }
    stops.forEach((q,j)=>{if(j!==at)mark(q,j)});mark(stops[at],at);
    cv.onclick=e=>{
     const q=view.real(toLogical(e,view.width,view.height));
     try{replacePoint({floor:f.id,x:q.x,y:q.y,z:s.rx})}catch(ex){error(ex)}
    };
   }
   function progress(){
    const last=at===stops.length-1,count=stops.filter(filled).length;
    if(el('guideAp'))el('guideAp').disabled=count>0;
    if(el('guideSource'))el('guideSource').disabled=count>0;
    $('guideSkip').disabled=last||filled(stops[at]);
    $('guideFinish').hidden=!count||last;
    $('guideFinish').textContent='先存 '+count+' 点';
    $('confirm').textContent=last?'保存 '+count+' 点':'下一点';
    $('confirm').disabled=last&&!count;
    $('guideNav').innerHTML=stops.map((q,j)=>btn('local:station'+j,'',(j+1)+(filled(q)?' ✓':''),j===at?'on':'',
     'aria-label="第 '+(j+1)+' 点，'+(q.holdout?'独立验证':'校准')+(filled(q)?'，已填':'')+'" aria-pressed="'+(j===at)+'"')).join('');
   }
   function refresh(){
    error('');
    const {p,holdout,values}=stops[at],room=f.rooms.find(t=>G.inRect(p,t));
    $('guidePosition').innerHTML=left('<b>第 '+(at+1)+' 点 · '+esc(room?.name||f.name)+'</b>',tag(holdout?'独立验证':'用于校准',holdout?'blue':'green'));
    $('guideWhere').textContent='距图左 '+fmt(p.x,2)+' m，上边 '+fmt(p.y,2)+' m。'+(source?'在原地点复测，不能到达可跳过。':'点图内空地可换位置。');
    $('guideRoute').innerHTML=choices.length?field('测量方式',sel('guideSource',[...choices.map(q=>[q.name,'复测「'+q.name+'」的原位置']),['','选择新测点']],source)):'';
    $('guideRoute').hidden=!choices.length;
    $('guideInfo').textContent='确认手机连着这台路由器的 '+s.band+' GHz，高度约 '+fmt(p.z,2)+' m。'+(source||batch!==v.batch?'保存为「'+batch+'」。':'');
    const train=stops.filter(q=>!q.holdout).length;
    $('guidePlan').textContent='本层 '+train+' 点校准，'+(stops.length-train)+' 点独立验证。'+(source?'保存后自动比较，建议每处测两次。':(train<4?'训练地点共需至少 4 个。':'')+'点编号可返回修改。');
    keys.forEach((k,j)=>{el(k).value=values[j]});
    progress();draw();
   }
   function move(j){
    readings(stops[at]);at=j;refresh();
    if(window.matchMedia('(pointer: fine)').matches)el(keys[0]).focus({preventScroll:true});
   }
   plan(i);
   const device=s.aps.length>1?field('实际连接的设备',sel('guideAp',UI.apOpts(s),i)):tag(esc(s.aps[i].name));
   const inputs=keys.map((k,j)=>field(j?'第 '+(j+1)+' 次（选填）':'信号 dBm',
    '<input type="text" inputmode="numeric" autocomplete="off" data-field="'+k+'" placeholder="'+(j?'选填':'如 65')+'">')).join('');
   show('引导测量 · '+s.band+' GHz','<div class="tight">'+
    left('<b>'+esc(f.name)+'</b>',device)+
    '<div id="guideRoute" hidden></div><div id="guideInfo" class="hint"></div>'+
    '<div id="guidePosition" aria-live="polite"></div>'+canvas('guideMap','pickMap')+
    '<div id="guideWhere" class="hint"></div>'+
    '<div class="seg" id="guideNav"></div><div id="guidePlan" class="hint"></div>'+
    trio(inputs)+left(sub('填 65 表示 −65 dBm。可隔几秒再读两次。'),btn('local:skip','','跳过','outline','id="guideSkip"'))+
    (s.samples.some(q=>q.demo)?note('保存真实读数时将移除模拟读数。','warm'):'')+
    '</div>',{
    cancel:'取消不存',ok:'下一点',before:btn('local:finish','','先保存','soft','id="guideFinish"'),
    load(){
     refresh();
     const cv=$('guideMap');
     if(f.bg&&!A.getBg(f))A.fetchBg(f).then(img=>{if(img&&cv===$('guideMap'))draw()});
    },
    change(k){
     if(k==='guideSource'){
      try{plan(i,val(k));refresh()}finally{if(el(k))el(k).value=source}
      return;
     }
     if(k!=='guideAp')return;
     try{plan(+val(k));refresh()}finally{el(k).value=String(i)}
    },
    input(k){
     if(!keys.includes(k))return;
     error('');stops[at].values=keys.map(val);progress();
    },
    act(k){
     if(k==='finish'){if(finish())close()}
     else if(k==='skip')move(at+1);
     else if(k.startsWith('station'))move(+k.slice(7));
    },
    save(){
     if(at===stops.length-1)return finish();
     if(!filled(stops[at]))throw Error('请先填一个信号值，或点「跳过」。');
     move(at+1);return false;
    }
   });
  }
  function record(p){
   const v=A.v,s=A.s,f=Home.floorOf(s,p.floor);
   const known=p.site||'',verify=p.holdout??v.holdout;
   p={x:p.x,y:p.y,z:p.z??s.rx,floor:f.id};
   const next=v.dataAP;
   const apOptions=UI.apOpts(s).map(([i,name])=>[i,name+' · '+Insights.where(s,s.aps[i])]);
   const info='<div id="readingHint" class="note"></div>';
   const strength=(key,extra=false)=>'<input data-field="'+key+'" type="number" min="-120" max="-10" step="any" placeholder="'+(extra?'选填':'如 -65')+'" '+(extra?'':'required autofocus')+'>';
   show('记录现场读数',stack(
    left('<b>'+esc(f.name)+'</b>',tag(s.band+' GHz'))+
    field('实际连接设备',sel('index',apOptions,next))+
    trio(field('读数 1 (dBm)',strength('value'))+field('读数 2',strength('value2',true))+field('读数 3',strength('value3',true)))+
    '<small id="readingMean">建议隔几秒读一次，可只填第一项。</small>'+
    trio(field('距左侧 (m)',inp('x',p.x,0,f.w))+field('距上侧 (m)',inp('y',p.y,0,f.h))+field('离地高 (m)',inp('z',p.z,.1,f.rise-.05)))+
    grid(field('批次',nameInp('batch',v.batch,32)),field('测点编号（选填）',nameInp('site',known,32).replace(' required',' placeholder="如 书桌 A"')))+
    attach(verify,'holdout','作为独立验证地点')+info+
    (s.samples.some(q=>q.demo)?note('录入真实读数后，将清除本项目的模拟读数。','warm'):'')+sub('多次测同一个位置时，保持坐标、高度和测点编号一致。先确认设备和频段，再记录 dBm 读数。')),{
    ok:'保存读数',load:hint,input:hint,save(){
     const i=+val('index'),batch=val('batch'),holdout=val('holdout');
     const point={x:val('x'),y:val('y'),z:val('z'),floor:f.id};
     const rows=values().map(db=>Home.reading(s,i,point,db,{batch,holdout,site:val('site')}));
     const merge=Measure.merge(s,rows);
     if(!A.merge(merge))return false;
     A.v.batch=batch;A.v.dataAP=i;A.v.holdout=holdout;A.v.layers.data=true;A.render();
    }
   });
   function values(){return ['value','value2','value3'].map(val).filter(Number.isFinite)}
   function hint(){
    const i=+val('index'),a=s.aps[i],db=values();
    $('readingMean').textContent=db.length>1?'平均 '+fmt(db.reduce((a,b)=>a+b,0)/db.length)+' dBm，最大与最小相差 '+fmt(Math.max(...db)-Math.min(...db))+' dB。每条单独保存。':'建议隔几秒读一次，可只填第一项。';
    $('readingHint').textContent='测量时的路由器 · '+Insights.where(s,a)+' '+coord(a)+'，高 '+fmt(a.z,2)+' m。请确认实际位置相符。';
   }
  }
  function csv(text){
   const s=A.s,v=A.v;
   let plan;
   function check(){
    try{
     plan=Measure.importCSV(s,text,{index:+val('index'),floor:s.floors[+val('floor')].id,batch:val('batch'),holdout:val('holdout'),trustLegacy:val('trust')});
     $('csvStatus').innerHTML=note('将加入 '+plan.added+' 条记录，合计 '+plan.samples.length+' 条。','good')+
      plan.warnings.map(t=>gap(note(esc(t),'warm'))).join('');$('confirm').disabled=false;
    }catch(e){plan=null;$('csvStatus').innerHTML=note(esc(e.message),'warm');$('confirm').disabled=true}
   }
   show('导入测量记录',stack(intro('完整 CSV 采用文件中的发射参数和位置。简表缺失的信息按下面的设置补齐。')+
    grid(field('默认设备',sel('index',UI.apOpts(s),v.dataAP)),field('测量楼层',sel('floor',UI.floorOpts(s),s.floors.indexOf(A.f))))+
    field('简表批次',nameInp('batch',v.batch,32))+attach(v.holdout,'holdout','简表作为独立验证')+
    attach(false,'trust','已核对旧版 CSV 的布局与本项目一致')+
    sub('请只在确认来自同一户型时勾选。若不确定，旧版历史读数不参与校准。')+'<div id="csvStatus"></div>'),{
    ok:'确认导入',load:check,input:check,save(){check();return plan?A.merge(plan,true):false}
   });
  }
  function privacy(){
   const store=A.store;let raw;
   try{raw=store.raw()}catch{}
   const text=store.blocked?'草稿已暂停。请先下载当前项目，再处理浏览器里的旧草稿。':store.enabled?'已开启。下次用同一浏览器打开同一文件时将尝试恢复。':'默认只在当前页面里处理。关闭页面前请手动保存项目。';
   show('本机草稿与隐私',stack(note(text,store.blocked?'warm':'')+
    intro('本工具没有服务器。户型、设施、实测数据和底图只由本页处理，不会发往网络。')+
    sub('开启后仅保留一份草稿，切换项目时会替换。浏览器隐私模式、存储空间或文件位置变化都可能影响恢复。项目文件包含底图及已保存的测量信息，请妥善保管。')+
    btn('save','save','下载当前项目','outline full')+
    (store.enabled?extra('off','关闭并删除本机草稿','trash','danger full'):store.blocked?'':extra('on','开启本机草稿','check','soft full'))+
    (raw&&!store.enabled?group(extra('raw','备份旧草稿','export')+extra('off','清除旧草稿','trash','danger')):'')),{
    act(k){
     if(store.raw()!==raw)throw Error('草稿刚刚发生变动。请重新打开隐私选项，核对最新版本后再操作。');
     if(k==='raw'){Vault.download(raw,'application/json','本地草稿备份.json');return}
     if(k==='on'&&raw)throw Error('请先备份并清除浏览器中的旧草稿。');
     if(k==='off'&&!A.ask('关闭并删除这个浏览器里的本地草稿？当前页面内的项目会保留。'))return;
     store.set(k==='on',k==='off');close();A.status(k==='on'?'已开启':'仅本地');if(k==='on')A.schedule();
     else A.message('本机草稿已清除，当前项目仍可手动保存。');
    }
   });
  }
  function scenarios(rows){
   const r=rows[0].m,s=A.s,targets=s.targets.length>0;
   const item=({name,m})=>'<tr><td>'+esc(name)+'</td><td>'+pct(m.coverage)+'</td><td>'+pct(m.worstFloor)+'</td><td>'+label(m.min)+'</td><td>'+Insights.change(r.coverage,m.coverage)+'</td></tr>';
   show('同一摆位，不同条件',stack(
    intro('每一行只改变列出的条件。当前频段 '+s.band+' GHz，达标门槛 '+label(s.threshold)+' dBm。')+
    '<div class="tablewrap"><table><thead><tr><th>模拟条件</th><th>全屋</th><th>最弱楼层</th><th>'+(targets?'最弱常用点':'较弱区域')+'</th><th>全屋变化</th></tr></thead><tbody>'+rows.map(item).join('')+'</tbody></table></div>'+
    note('所有行均关闭实测修正，保证可比。信号单位为 dBm，未标常用点时看全屋较弱的一成区域。门窗、楼板和墙体变化只用于试算，不会改动项目。')+
    sub('此表比较信号余量。相同发射功率下覆盖更远的频段，实际吞吐量仍取决于干扰、带宽、收发能力等因素。')),{wide:true});
  }
  function help(fieldOnly=false){
   const study=note('想少点几步？打开「增强模拟」后点「跟着测信号」。系统会在本层选点，填手机看到的 dBm 即可。搬动路由器后先在图上更新位置，再用引导复测。')+
    '<ol><li>在设备页核对主路由和节点位置，选定当前 Wi-Fi 频段。实测页再选手机实际连接的那一台。</li><li>到书桌、房门、转角和楼梯附近测量。记录接收信号的 dBm 数字，在图中点同一位置填写。避免使用信号格数或测速值。</li><li>至少分散记录四个训练地点，可另留两个未参与训练的地点验证。相距小于 25 cm 的位置可能合并为一个地点。</li><li>调整路由器前把读数放在一个批次。移机后换批次，在同一地点、同一高度各测至少两次，再选择参考和对比批次。</li></ol>'+
    note('真实读数与模拟读数不能混合。改动墙体、足迹、楼高等结构会让旧记录转入历史。移动设备时保留采集时的坐标和功率。');
   if(fieldOnly){show('实测与复测',stack(study+sub('校准按设备和频段分别验证。查看独立验证误差，判断修正是否能推广到新位置。')+btn('csvTemplate','export','下载 CSV 模板','outline')));return}
   show('路由器放哪儿？ · 使用指南',stack(
    '<div class="guide"><b>1　把房子画对</b><p>上传平面图，标一段已知长度，核对墙线和家具后直接在原图放主路由。也可以用“新建户型”生成草图或手绘。通过楼层栏添加楼层，按相同墙角对齐。</p><b>2　标出实际位置</b><p>系统会尝试识别床、沙发和衣柜。推荐的家具默认选中，点“家具”可以改类型或取消，确认后自动选址会避开所选占地。已有底图也能单独识别家具。点“留出过道”框出常走的路，用“标杂物堆”补充占地和高度。不能移动的设备可在属性中锁定。</p><b>3　比较再摆放</b><p>点击“帮我找摆放位置”。在原位置和方案间切换，再决定是否应用。也可以比较增设一台有线或无线节点。</p><b>4　保存并到现场验证</b><p>保存 JSON 可继续编辑。导出图片和报告便于现场对照。本机草稿需要主动开启。</p></div>'+
    more('如何看懂颜色与数字','<p>红橙色偏弱，黄绿色到青绿色逐渐变强。信号值常为负数，−50 dBm 比 −70 dBm 强。达标率是估计高于所设门槛的户型面积比例，P10 是较弱一成位置的分界值。</p><p>热力图按统一接收高度计算，每个常用点可以指定自己的高度。不同高度或贴近门边时，点位结果与平滑色块可能略有不同。</p>')+
    more('建模规则和限制','<p>使用三维直达路径，合计距离、频段、朝向、墙体、开口、穿越的楼板和家具损耗。分区用于统计，命名为走廊、过道或卫浴等还会影响摆放建议。楼梯在本层脚下的楼板开口，楼层叠图拉开了垂直间距便于查看。</p><p>当前模拟同一频段。有线节点假设回程充足，无线节点只考虑主路由直连的一跳。没有模拟干扰、拥塞、漫游与完整多径，墙体等参数是可改的假设。</p><p>选址采用候选点搜索与细网格复核。预计达标率不能替代现场勘测或真实网速测试。</p>')+
    more('怎样用手机实测',study)+
    more('绘图与键盘','<p>鼠标滚轮或双指缩放，空格拖动平移。点选对象后拖动，箭头键每次移动 5 cm，Shift 加箭头移动 50 cm。矩形右下角可调大小。画墙时按 Alt 暂停吸附。</p><p>Esc 退出当前工具，Enter 完成外框，R 旋转设施，Delete 删除选中项。Ctrl+Z 撤销，Ctrl+Y 重做，Ctrl+S 下载项目，0 显示全图。</p>')+
    sub('1.1 · 离线单文件 · 项目格式 2 · 仅在本机计算')),{wide:true,before:btn('examples','grid','试用示例','outline')+btn('new','plus','新建户型','primary')});
  }
  function saveChoice(onSave){
   const {s,v}=A,r=v.results,q=r.ranked[v.rindex],name=UI.optionName(r,v.rindex);
   const option=(key,title,m,selected)=>extra(key,'<span><b>'+esc(title)+(selected?'　'+tag('正在查看','green'):'')+'</b>'+
    sub(m.aps.length+' 台设备 · 全屋达标 '+pct(m.stats.coverage))+'</span>','save','entry');
   show('要保存哪套摆放？',stack(intro('下载一份可再次编辑的项目文件，保留当前比较画面。')+
    '<div class="stack fileRoutes">'+option('next','建议位置 · '+name,q,!v.original)+option('base','原位置',r.base,v.original)+'</div>'+
    sub('下次从「导入 → 之前保存的项目」打开。下载建议副本不会改动当前项目。')),{
    cancel:'取消',act(k){
     if(v!==A.v||r!==A.v.results||q!==r.ranked[v.rindex]||s!==A.s)throw Error('项目或方案已变化，请关闭后重新保存。');
     if(k==='base')onSave(s,'原位置');
     else if(k==='next')onSave({...s,aps:q.aps},'建议位置-'+name);
     else return;
     close();
    }
   });
  }
  function exportPanel(){
   const r=A.v.results,stage=r?'包含原方案和当前所选方案。':'包含各层平面、设备位置与常用点。';
   show('导出与分享',stack(
    btn('png','image','<span class="grow"><b>当前视图 PNG</b>'+sub('按当前楼层、图层和显示方案导出清晰图片。')+'</span>'+icon('right'),'entry')+
    (r?btn('comparePng','compare','<span class="grow"><b>摆放前后对比图</b>'+sub('适合发给家人，显示本层原位置与建议位置。')+'</span>'+icon('right'),'entry'):'')+
    btn('report','export','<span class="grow"><b>全屋报告 · 打印或存为 PDF</b>'+sub(stage+'可在打印窗口中另存为 PDF。')+'</span>'+icon('right'),'entry')+
    btn('save','save','<span class="grow"><b>可继续编辑的项目 JSON</b>'+sub(r?'可选原位置或建议位置，保存后仍可继续比较。':'完整保存当前户型、设备、底图和读数。')+'</span>'+icon('right'),'entry')+
    sub('分享工具只需发送离线 HTML 文件。让对方继续编辑，请同时发送「保存」下载的 JSON，让对方点击「导入」。')+
    note('项目可能包含户型底图、设备位置和实测数据。分享前请检查个人信息。')));
  }
  function audit(){
   const s=A.s,checks=Insights.audit(s,true);
   const counts=[['楼层',s.floors.length],['内墙',s.floors.reduce((n,f)=>n+f.walls.length,0)],['设施',s.floors.reduce((n,f)=>n+f.items.length,0)],['设备',s.aps.length]];
   const head=counts.map(([n,x])=>tag(n+' '+x)).join(' ');
   let html=checks.map((q,i)=>btn('local:check'+i,'','<span class="grow">'+tag(esc(s.floors[q.level].name),q.priority>=2?'warn':'')+' <b>'+esc(q.name)+'</b>'+sub(esc(q.why))+'</span>'+icon('right'),'entry')).join('');
   show('检查户型与摆放',stack('<div>'+head+'</div>'+
    (checks.length?intro('有 '+checks.length+' 处建议复核。点选一项定位，可以手动修改。')+html:
     note('没有发现明显的设备、插座、分区和墙线冲突。','good'))+
    sub('本检查只看图上的几何关系。请再对照现场核实户型尺度、墙体材料、门的开关状态、电源与网线位置。')),{act(k){
     const q=checks[+k.slice(5)];if(!q)return;
     close();A.go('editFloor:'+q.level);
     if(q.act)A.go(q.act);
     else if(q.kind)A.go('pick:'+q.kind+':'+q.id);
    }});
  }
  function rename(){
   show('修改项目名',field('名称',nameInp('name',A.s.name,48)),{ok:'保存名称',save(){return A.apply({...A.s,name:val('name')},{notice:'已更新项目名。'})}});
  }
  function experiment(result){
   const r=A.v.results,g=r.goal,pc=Insights.percent(g),ref=result.rows[0];
   const unit=n=>n==null?'—':pc?pct(n):fmt(n)+' dBm';
   const reversed=q=>['base','center'].some(k=>q[k]!=null&&ref[k]!=null&&(q.choice-q[k])*(ref.choice-ref[k])< -1e-8);
   const rows=result.rows.map(q=>{
    const high=Math.max(q.base,q.choice,q.center??-Infinity);
    const cell=n=>'<td class="'+(n===high?'green':'')+'">'+(n===high?'<b>'+unit(n)+'</b>':unit(n))+'</td>';
    return '<tr><td>'+esc(q.name)+(reversed(q)?' '+tag('逆转','warn'):'')+'</td>'+cell(q.base)+cell(q.center)+cell(q.choice)+'<td>'+Insights.change(q.base,q.choice,pc)+'</td></tr>';
   }).join('');
   const pos=result.center?result.center.map((a,i)=>a.name+' · '+Insights.where(A.s,a)+' '+coord(a)).join('，'):'';
   show('换个条件，摆放建议还适用吗？',stack(intro('比较「'+esc(Insights.names(A.s,g))+'」。三套摆位都固定不动，每次只改变表中的条件，绿色为该行较优值。')+
    note(result.reversals?'有 '+result.reversals+' 种变化会让推荐位置与原位或中心位置的先后顺序颠倒。请按最常用的频段和门窗状态复查。':'这几种条件下没有观察到明确的排序反转。仍建议用真实读数复测。',result.reversals?'warm':'good')+
    '<div class="tablewrap"><table><thead><tr><th>条件</th><th>原位</th><th>中心附近</th><th>建议</th><th>建议比原位</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    (result.centerReason?sub(esc(result.centerReason)):'')+
    (pos?more('中心参照的位置',sub(esc(pos))):'')+
    sub('中心方案沿用建议的楼层分配和放置限制，优先靠近各层面积重心。所有行均关闭实测修正以便比较，因此可能与已校准的结果页不同。')),{wide:true});
  }
  return {wizard,audit,experiment,examples,blank,palette,addLevel,manageLevels,align,resize,tune,constraints,photo,pickSites,trace,facade,guide,record,csv,privacy,scenarios,help,saveChoice,exportPanel,rename,show,close};
 }
 return {create};
})();
