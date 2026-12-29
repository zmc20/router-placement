'use strict';
const Interaction=(()=>{
 const {esc}=UI,{pt,dist,clamp}=G;
 const clean=h=>h&&({kind:h.kind,i:h.i,...(h.kind==='gaps'?{j:h.j}:{})});
 const immovable=['samples','floors','suggest','facade'];
 function attach(A,canvas,map){
  const touches=new Map(),tip=document.getElementById('tip');
  let pointer=null,pinch=null,space=false,raf=0,latest=null;
  const local=e=>{const b=canvas.getBoundingClientRect();return pt(e.clientX-b.left,e.clientY-b.top)};
  const error=e=>{A.message(e.message||'操作未完成，请检查设置。');A.draw()};
  const tol=()=>G.clamp(9/map.scale,.035,.4);
  const coord=p=>({x:p.x,y:p.y,floor:A.v.floor,z:A.s.rx});
  const drawTools=['walls','rooms','zones','outline'];
  function cancel(){
   touches.clear();pointer=null;pinch=null;latest=null;
   if(raf)cancelAnimationFrame(raf);raf=0;tip.hidden=true;
  }
  function endHit(f,p){
   const sel=A.v.sel;
   if(sel?.kind!=='walls'||!f.walls[sel.i])return null;
   const w=f.walls[sel.i];
   for(const end of ['a','b'])if(dist(map.screen(w[end]),p)<=13)return {...sel,end};
   return null;
  }
  function hit(p){
   const f=A.f,v=A.v,q=map.real(p),h=map.hit(p);
   if(v.mode==='stack')return h;
   if(v.tool==='vertices')return h?.kind==='vertices'?h:null;
   if(h?.kind==='size')return {kind:h.parent,i:h.i,size:true};
   const point=endHit(f,p);
   if(point)return point;
   if(h&&h.kind!=='rooms')return h;
   if(v.tool==='select'||v.tool==='gaps'){
    const index=f.exterior?.findIndex(g=>G.project(q,g.a,g.b).d<tol());
    if(index>=0)return {kind:'facade',i:index};
   }
   const wall=Edit.wallAt(f,q,tol()*.76);
   if(wall)return wall;
   if(h)return h;
   for(const k of ['items','zones','rooms']){
    if(k==='items'&&!v.layers.items||k==='rooms'&&!v.layers.rooms)continue;
    for(let i=f[k].length-1;i>=0;i--)if(G.inRect(q,f[k][i]))return {kind:k,i};
   }
   return null;
  }
  function position(p,e){
   const v=A.v,f=A.f,q=map.real(p),previous=v.points.at(-1);
   if(['walls','outline','zones','rooms'].includes(v.tool)){
    if(v.tool==='outline'&&v.points.length>2&&dist(p,map.screen(v.points[0]))<=15)return v.points[0];
    return Edit.snap(f,q,tol(),previous,e.altKey);
   }
   return e.altKey?q:pt(+(Math.round(q.x*20)/20).toFixed(2),+(Math.round(q.y*20)/20).toFixed(2));
  }
  function interact(p,e,h){
   const s=A.s,f=A.f,v=A.v,k=v.tool,q=position(p,e);
   if(v.busy)return;
   if(v.mode==='stack'){
    if(h?.kind==='floors')A.go((v.results?'resultFloor:':'floor:')+h.i);
    return;
   }
   if(v.results){
    if(h?.kind==='floors')A.go('resultFloor:'+h.i);
    return;
   }
   if(k==='moveMain'){
    const ap=s.aps[0];
    if(ap.locked||ap.floor!==f.id)throw Error('请先确认主路由所在楼层和锁定状态。');
    if(!G.inside(f.outline,q))throw Error('这里在户型外，请点室内位置。外框有误可点「修改户型」。');
    const info=PlanSearch.review(s,{...ap,...q},s.aps,0,A.sitePlan(f));
    if(info.blocked)throw Error(info.blocked);
    const t=Edit.relocate(s,f.id,{kind:'aps',i:0},q.x-ap.x,q.y-ap.y,{free:true});
    A.apply(t,{strict:true,tab:'view',showHeat:true,notice:'已标出主路由。拖动蓝色图标可以继续试摆。'});
    return;
   }
   if(k==='vertices'){
    if(h?.kind==='vertices'){A.select(h,true);return}
    const edge=G.edges(f.outline).map((w,i)=>({...G.project(q,w.a,w.b),i})).sort((a,b)=>a.d-b.d)[0];
    if(edge.d>tol())throw Error('请拖动已有拐点，或点外框边线插入新拐点。');
    const t=Home.clone(s);
    const edited=Home.floorOf(t,f.id);edited.outline.splice(edge.i+1,0,pt(edge.x,edge.y));Edit.pruneExterior(edited);t.revision++;
    A.apply(t,{sel:{kind:'vertices',i:edge.i+1},tool:k,tab:'edit'});return;
   }
   if(h?.kind==='facade')return A.go('facade:'+h.i);
   if(k==='select'){
    if(!h){A.go('back');return}
    if(h.kind==='floors')A.go('floor:'+h.i);
    else if(h.kind==='suggest')A.go('useSuggest');
    else A.select(clean(h));
    return;
   }
   if(k==='pan')return;
   if(!drawTools.includes(k)&&k!=='gaps'&&!G.inside(f.outline,q,true))throw Error('请点房屋外框以内的位置。');
   if(k==='samples'){A.record(coord(q));return}
   if(k==='probe'){A.inspect(coord(q));return}
   if(k==='outline'){
    if(v.points.length>=3&&dist(q,v.points[0])<.01){finish();return}
    if(v.points.length>=80)throw Error('最多 80 个拐点。');
    if(v.points.length&&dist(q,v.points.at(-1))<.05)return;
    v.points.push(q);v.cursor=null;A.render();return;
   }
   if(drawTools.includes(k)&&!v.points.length){
    if(k==='walls'&&!G.inside(f.outline,q,true))throw Error('内墙应从轮廓内部或边界开始。');
    v.points.push(q);v.cursor=null;A.render();return;
   }
   if(k==='aps'&&h?.kind==='aps')throw Error('这里已经有一台路由器，请点另一处空地。');
   const {t,sel,facade}=Edit.place(s,v,q,v.points[0],tol()*1.6);
   if(facade!==undefined){
    if(A.apply(t,{tab:'edit',notice:'已添加外墙门窗，可点选修改。'}))A.go('facade:'+facade);
    return;
   }
   if(k==='walls'){
    if(A.apply(t,{tool:k,tab:'edit',points:[q],stay:true}))A.message('已画墙。继续点下一段，或按 Esc 结束。',1800);
   }else if(k==='sockets'){
    A.apply(t,{tool:k,tab:'edit',notice:'已标记插座，可继续放置。'});
   }else{
    A.apply(t,{sel,tab:['targets','aps'].includes(k)?'devices':'edit',notice:k==='aps'?'已添加'+UI.nextRouter(s)+'，可拖动或点「自动选址」。':k==='items'?'可拖动、旋转，或拉右下角改变大小。':''});
   }
  }
  function finish(){
   const {s,v,f}=A;
   if(v.tool!=='outline'){A.setTool('select');return}
   if(!G.polygonOK(v.points))throw Error('请画出至少三个拐点、面积超过 1 m² 且不自交的外框。');
   const t=Home.clone(s),d=Home.floorOf(t,f.id);d.outline=Home.clone(v.points);const removed=Edit.pruneExterior(d);t.revision++;
   const clipped=d.walls.filter(w=>G.wallWithin(d.outline,w.a,w.b)&&!G.duplicateWall(G.edges(d.outline),w.a,w.b));
   const inside=q=>G.inside(d.outline,q,true);
   const newItems=d.items.filter(q=>G.inBox(d.outline,q));
   const targets=t.targets.filter(q=>q.floor!==d.id||inside(q));
   const loss=removed+d.walls.length-clipped.length+d.items.length-newItems.length+d.sockets.filter(q=>!inside(q)).length+d.labels.filter(q=>!inside(q)).length+t.targets.length-targets.length;
   if(loss&&!A.ask('有 '+loss+' 个对象（墙体、门窗、设施或标记）不再适用于新外框。确认移除这些对象并完成外框吗？这次编辑可以撤销。'))return;
   d.items=newItems;d.walls=clipped;d.sockets=d.sockets.filter(inside);d.labels=d.labels.filter(inside);t.targets=targets;
   A.apply(t,{tab:'edit',fit:true,notice:'新外框已生效。可以继续调整拐点或填入隔墙。'});
  }
  function showTip(p,html){
   tip.innerHTML=html;tip.hidden=false;
   const w=tip.offsetWidth,h=tip.offsetHeight;
   tip.style.left=clamp(p.x+w+24>map.width?p.x-w-16:p.x+16,3,Math.max(3,map.width-w-3))+'px';
   tip.style.top=clamp(p.y-h-16<0?p.y+18:p.y-h-16,3,Math.max(3,map.height-h-3))+'px';
  }
  function siteTip(p,q,i){
   const {s,f}=A,info=PlanSearch.review(s,q,s.aps,i,A.sitePlan(f));
   const line=info.blocked||info.warnings[0]||info.positives[0]||'请核对供电和支撑。';
   const title=info.blocked?'请换个位置':info.warnings.length?'留意摆放条件':'可以试放';
   showTip(p,'<div class="siteTip"><b class="'+(info.blocked||info.warnings.length?'amber':'mint')+'">'+title+'</b><br>'+esc(line)+'</div>');
  }
  function hover(p,e){
   const {v,f,s}=A,q=map.real(p);
   if(v.mode==='stack'){
    tip.hidden=true;canvas.style.cursor=map.hit(p)?'pointer':'grab';return;
   }
   if(v.busy){tip.hidden=true;return}
   if(v.tool!=='select'&&!v.results&&v.tool!=='pan'){
    v.cursor=position(p,e);A.draw();canvas.style.cursor='crosshair';
   }else{
    const h=hit(p);
    canvas.style.cursor=space||v.tool==='pan'?'grab':h?.size?'nwse-resize':h&&!v.results?'pointer':map.zoom>1?'grab':'default';
   }
   if(e.pointerType!=='touch'&&(v.tool==='moveMain'||v.tool==='aps')&&G.inside(f.outline,q)){
    const i=v.tool==='aps'?s.aps.length:0;
    siteTip(p,{...v.cursor,floor:f.id,z:s.aps[i]?.z??1.3},i);return;
   }
   if(e.pointerType==='touch'||!G.inside(f.outline,q)||v.tool==='pan'||v.points.length){
    tip.hidden=true;return;
   }
   const m=A.m,aps=A.aps,d=RF.at(A.ctx,aps,m.backs,coord(q),true),a=aps[d.index];
   showTip(p,'<b>'+Blueprint.label(d.value)+' dBm</b>　'+esc(Blueprint.shorten(a.name,12))+'<br><small>'+UI.coord(q)+'　'+(d.value>=s.threshold?'已达标':'低于门槛')+'</small>');
  }
  function pinchState(){
   const [a,b]=Array.from(touches.values());return {center:G.mix(a,b,.5),length:Math.max(3,dist(a,b))};
  }
  function down(e){
   if(e.button!==0&&e.button!==1&&e.button!==2)return;
   if(A.v.busy)return;
   A.hidePopup();canvas.focus({preventScroll:true});
   const p=local(e);touches.set(e.pointerId,p);
   try{canvas.setPointerCapture(e.pointerId)}catch{}
   tip.hidden=true;
   if(touches.size>1){
    pointer=null;pinch=pinchState();A.draw();return;
   }
   const {v}=A,k=v.tool;
   const h=hit(p),pan=space||k==='pan'||e.button!==0;
   let drag=!v.results&&!pan&&!v.busy&&v.mode==='plan'&&h&&['select','vertices'].includes(k)&&!immovable.includes(h.kind);
   if(h?.kind==='aps'&&A.s.aps[h.i]?.locked)drag=false;
   pointer={id:e.pointerId,start:p,last:p,h,pan,drag,moved:false,base:A.s,alt:e.altKey,k,floor:v.floor};
  }
  function makeEdit(d,p,e){
   return Edit.relocate(d.base,d.floor,clean(d.h),(p.x-d.start.x)/map.scale,(p.y-d.start.y)/map.scale,{end:d.h.end,size:d.h.size,tol:tol(),free:e.altKey});
  }
  function move(e){
   const p=local(e),d=pointer;
   if(touches.has(e.pointerId))touches.set(e.pointerId,p);
   if(touches.size>1){
    const next=pinchState();
    if(pinch){
     map.setZoom(map.zoom*next.length/pinch.length,pinch.center);
     map.pan(next.center.x-pinch.center.x,next.center.y-pinch.center.y);
     A.draw();
    }
    pinch=next;return;
   }
   if(!d){hover(p,e);return}
   if(d.id!==e.pointerId)return;
   if(!d.moved&&dist(p,d.start)<(e.pointerType==='touch'?7:4))return;
   d.moved=true;tip.hidden=true;
   if(d.drag){
    try{
     const t=makeEdit(d,p,e),q=Edit.locate(t,Home.floorOf(t,d.floor),d.h);
     if(!q)return;
     if(d.h.kind==='vertices'&&!G.polygonOK(Home.floorOf(t,d.floor).outline))return;
     if(d.h.kind==='walls'&&dist(q.a,q.b)<.1)return;
     A.preview(t,clean(d.h));
     if(d.h.kind==='aps')siteTip(p,q,d.h.i);
    }catch{}
   }else if(d.pan||d.k==='select'||d.k==='moveMain'||A.v.mode==='stack'||A.v.results){
    map.pan(p.x-d.last.x,p.y-d.last.y);canvas.style.cursor='grabbing';A.draw();
   }else{A.v.cursor=position(p,e);A.draw()}
   d.last=p;
  }
  function up(e){
   touches.delete(e.pointerId);
   if(touches.size<2)pinch=null;
   const d=pointer;if(!d||e.pointerId!==d.id)return;
   pointer=null;latest=null;tip.hidden=true;
   const p=local(e);
   if(d.base!==A.s||A.v.floor!==d.floor){A.draw();return}
   try{
    if(d.drag&&d.moved){
     const t=makeEdit(d,p,e),sel=clean(d.h);
     A.apply(t,{sel,strict:sel.kind==='aps',tool:sel.kind==='vertices'?'vertices':'select',tab:['aps','targets'].includes(sel.kind)?'devices':'edit'});
    }else if(!d.moved&&!d.pan)interact(p,e,d.h);
    else if(d.moved&&!d.pan&&!A.v.results&&drawTools.includes(d.k)&&d.k!=='outline'&&dist(p,d.start)>12){
     const initial=A.v.points.length===0;
     if(initial){
      const first=position(d.start,e);
      if(d.k==='walls'&&!G.inside(A.f.outline,first,true))throw Error('内墙请从房屋外框以内开始。');
      A.v.points.push(first);
     }
     try{interact(p,e,null)}
     catch(ex){if(initial)A.v.points=[];throw ex}
    }else A.draw();
   }catch(ex){error(ex)}
  }
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',e=>{
   latest=e;if(!raf)raf=requestAnimationFrame(()=>{raf=0;const ev=latest;latest=null;if(ev)try{move(ev)}catch(ex){error(ex)}});
  });
  canvas.addEventListener('pointerup',e=>{if(latest&&latest.pointerId===e.pointerId){move(latest);latest=null}up(e)});
  canvas.addEventListener('pointercancel',()=>{cancel();A.draw()});
  canvas.addEventListener('pointerleave',()=>{if(!pointer){tip.hidden=true;latest=null;if(A.v.cursor){A.v.cursor=null;A.draw()}}});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{
   e.preventDefault();tip.hidden=true;map.setZoom(map.zoom*Math.exp(-Math.sign(e.deltaY)*.16),local(e));A.draw();
  },{passive:false});
  window.addEventListener('blur',()=>{space=false;cancel();A.draw()});
  document.addEventListener('keydown',e=>{
   if(document.getElementById('dialog').open||e.isComposing)return;
   const node=e.target,k=e.key,ctrl=e.ctrlKey||e.metaKey,v=A.v;
   if(k==='Escape'){
    if(!A.hidePopup()){
     if(pointer){cancel();A.draw()}
     else if(v.busy)A.go('cancel');
     else if(v.results)A.go('stopResults');
     else A.go('back');
    }
    return;
   }
   if(['INPUT','TEXTAREA','SELECT'].includes(node.tagName)||node.isContentEditable)return;
   try{
    if(ctrl&&k.toLowerCase()==='s'){e.preventDefault();A.go('save');return}
    if(v.busy)return;
    if(ctrl&&['y','z'].includes(k.toLowerCase())){e.preventDefault();A.go(k.toLowerCase()==='y'||e.shiftKey?'redo':'undo');return}
    if(ctrl||e.altKey)return;
    if(k===' '&&node.tagName!=='BUTTON'){space=true;e.preventDefault();return}
    if(k==='0'){A.go('fit');return}
    if(k==='Enter'&&v.points.length&&node.tagName!=='BUTTON'){finish();return}
    if((k==='Delete'||k==='Backspace')&&v.sel){e.preventDefault();A.go('delete');return}
    if(k==='Backspace'&&v.points.length){e.preventDefault();A.go('stepBack');return}
    if(k.toLowerCase()==='r'){
     if(v.sel?.kind==='items')A.go('rotateItem');else if(v.tool==='items')A.go('rotateTool');
     return;
    }
    const arrows={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowLeft:[-1,0]};
    if(arrows[k]&&v.sel&&!immovable.includes(v.sel.kind)){
     e.preventDefault();const d=e.shiftKey?.5:.05,[x,y]=arrows[k];
     const t=Edit.relocate(A.s,v.floor,v.sel,d*x,d*y,{free:true});
     A.apply(t,{sel:v.sel,tool:v.tool,strict:v.sel.kind==='aps',stay:true});
    }
   }catch(ex){error(ex)}
  });
  document.addEventListener('keyup',e=>{if(e.key===' ')space=false});
  return {finish,cancel};
 }
 return {attach};
})();
