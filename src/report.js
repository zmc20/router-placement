'use strict';
// The single-page comparison and the printable report share the same canvas
// renderer, statistics and legend as the application.
const Report=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const B=node?require('./view.js'):Blueprint,I=node?require('./insights.js'):Insights,H=node?require('./home.js'):Home;
 const E=node?require('./engine.js'):RF,R=node?require('./geometry.js'):G;
 const {box,text,circle,line,fmt,label,shorten}=B,{pct}=I;
 const paper='#f3f7f8',ink='#173640',teal='#087764',muted='#536d78';
 const create=(w,h)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv};
 function view(s,ctx,m,options,w,h,make,scale=1){
  const cv=make(Math.round(w*scale),Math.round(h*scale)),surface=B.makeSurface(cv,make);
  surface.resize(w,h,scale);surface.draw(s,ctx,m,{...options,paper:true});return cv;
 }
 function brand(c,x,y){
  box(c,x,y-17,34,34,10,teal);c.lineCap='round';
  for(const r of [11,6]){c.strokeStyle='white';c.lineWidth=2.2;c.beginPath();c.arc(x+17,y+6,r,-2.38,-.75);c.stroke()}
  circle(c,{x:x+17,y:y+6},2,'white');
  text(c,'路由器放哪儿？',x+47,y,16,ink,700,'left');
 }
 function key(c,x,y,w,threshold){
  const ramp=c.createLinearGradient(x,0,x+w,0);
  for(let i=0;i<=10;i++)ramp.addColorStop(i/10,B.color(-90+i*5));
  box(c,x,y-5,w,10,5,ramp);
  const k=x+w*R.clamp((threshold+90)/50,0,1);
  line(c,{x:k,y:y-8},{x:k,y:y+8},ink,2);
  text(c,'弱  −90',x-12,y,13,muted,500,'right');text(c,'−40 dBm  强',x+w+12,y,13,muted,500,'left');
 }
 function render(s,o={},make=create){
  const f=H.floorOf(s,o.floor)||s.floors[0],index=s.floors.indexOf(f);
  const ctx=o.ctx||E.setup(s),compare=!!o.compare,scale=o.scale||2;
  const base=o.base||{aps:s.aps,stats:E.stats(s,ctx)},choice=o.choice||base;
  const W=compare?1460:1110,pad=37,gap=22,col=compare?(W-2*pad-gap)/2:W-2*pad;
  const mode=compare?'plan':o.mode||'plan',mapH=mode==='stack'?Math.min(1250,520+115*s.floors.length):Math.round(R.clamp((col-84)*f.h/f.w+105,compare?380:425,compare?850:1200));
  const leads=choice.aps.map((a,i)=>({...a,i})).filter(a=>compare?(!s.aps[a.i]||I.differs([a],[s.aps[a.i]])):mode==='stack'||a.floor===f.id)
   .sort((a,b)=>mode==='stack'?a.i-b.i:(a.floor===f.id?0:1)-(b.floor===f.id?0:1));
  const lines=Math.max(1,Math.ceil(leads.length/2));
  const head=119,foot=163+lines*31,height=head+mapH+foot+84;
  const out=make(W*scale,height*scale),c=out.getContext('2d');c.scale(scale,scale);
  c.fillStyle=paper;c.fillRect(0,0,W,height);
  brand(c,pad,32);
  const info=(mode==='stack'?s.floors.length+' 层 · 叠层示意':shorten(f.name,14)+' · '+fmt(R.area(f.outline))+' m²')+'    /    '+s.band+' GHz    /    达标 ≥ '+label(s.threshold)+' dBm    /    接收高 '+fmt(s.rx,2)+' m';
  text(c,info,W-pad,33,15,muted,500,'right');
  const title=shorten(s.name,compare?20:24)+'  ·  '+(compare?'路由器摆放对比':mode==='stack'?'全屋覆盖概览':'信号覆盖图');
  text(c,title,pad,82,28,ink,700,'left');
  if(compare){
   const goal=o.goal||'area',d=I.change(I.value(base.stats,goal),I.value(choice.stats,goal),I.percent(goal));
   text(c,shorten(I.names(s,goal),18)+'   '+d,W-pad,83,19,teal,650,'right');
  }
  function tile(x,q,name,suggested){
   const m=q.stats;
   box(c,x,head,col,mapH+74,15,'#ffffff','#dae5e9',1.1);
   circle(c,{x:x+25,y:head+31},5,suggested?teal:'#738a9a');text(c,name,x+40,head+31,18,ink,650,'left');
   const floor=m.floors[index],phrase=s.floors.length>1&&mode!=='stack'?'本层 '+pct(floor.coverage)+'     ':'';
   text(c,phrase+'全屋 '+pct(m.coverage),x+col-22,head+31,18,suggested?teal:ink,650,'right');
   const layers={...o.layers,bg:!!o.layers?.bg,dim:true};
   const cv=view(s,ctx,m,{mode,floor:f.id,aps:q.aps,layers,getBg:o.getBg,dataAP:o.dataAP,rotate:o.rotate||0},col-28,mapH,make,scale);
   c.drawImage(cv,x+14,head+58,col-28,mapH);
  }
  if(compare)tile(pad,base,'原始摆放',false);
  tile(compare?pad+col+gap:pad,choice,o.name||(compare||o.choice?'建议摆放':'当前摆放'),!!o.choice);
  const bottom=head+mapH+115;
  if(o.layers?.heat===false)text(c,'已关闭热力图',pad,bottom,14,muted,500,'left');
  else key(c,pad+66,bottom,235,s.threshold);
  text(c,'全屋较弱位置 P10  '+label(choice.stats.low)+' dBm       '+(s.targets.length?'最弱常用点  '+label(choice.stats.min)+' dBm       ':'')+'评估点  '+choice.stats.count,W-pad,bottom,15,ink,600,'right');
  const sectionW=(W-2*pad)/2;
  for(const [j,a] of leads.entries()){
   const left=pad+(j%2)*sectionW,mid=bottom+43+31*Math.floor(j/2);
   const title=shorten(a.name,compare?10:7)+' · '+shorten(I.where(s,a),compare?10:6);
   const position='距左 '+fmt(a.x,2)+' m    距上 '+fmt(a.y,2)+' m    高 '+fmt(a.z,2)+' m';
   circle(c,{x:left+5,y:mid},5,B.apColors[a.i]);
   text(c,title,left+20,mid,15,ink,650,'left');
   text(c,position,left+sectionW-27,mid,14,muted,500,'right');
  }
  if(!leads.length)text(c,compare?'所有设备保留原位。':'本层没有设备，热力图来自其他楼层的信号。',pad,bottom+43,15,muted,500,'left');
  text(c,'坐标以各层画布左上角为原点，向右、向下为正。请核对安装点的供电、网线和摆放空间。',pad,bottom+45+lines*31,14,muted,500,'left');
  line(c,{x:pad,y:height-60},{x:W-pad,y:height-60},'#d7e3e6');
  const source=s.samples.some(r=>r.demo)?'含模拟读数':ctx.models.some(m=>m.use)?'含实测修正':'模型估算';
  text(c,(s.enhanced?'增强模拟  ·  ':'')+source+'  ·  达标率按面积估计，未模拟信道拥挤和实际网速，请现场复测。',pad,height-31,14,muted,500,'left');
  text(c,'离线版  1.1',W-pad,height-31,14,muted,600,'right');
  return out;
 }
 async function save(A,compare=false){
  const s=A.s,v=A.v,result=v.results;
  if(compare&&!result)throw Error('请先计算一个摆放方案。');
  const o=compare||result&&!v.original?result?.ranked[v.rindex]:null,choice=o||null;
  const name=o?(result.decision?I.strategy(o):result.extended?o.aps.at(-1).type==='wired'?'增设有线节点':'增设无线中继':'建议方案 '+(v.rindex+1)):'当前摆放';
  const cv=render(s,{ctx:A.ctx,mode:v.mode,floor:v.floor,layers:v.layers,rotate:v.rotate,getBg:A.getBg,dataAP:v.dataAP,
    choice,base:result?.base,name,compare,goal:result?.goal});
  const blob=await new Promise(resolve=>cv.toBlob(resolve,'image/png'));
  if(!blob)throw Error('图片生成失败，试试减少图层。');
  Vault.download(blob,'image/png',Vault.safeName(s.name+'-'+(compare?A.f.name+'-摆放对比':v.mode==='stack'?'全屋叠层':A.f.name+'-覆盖'))+'.png');
 }
 function print(A){
  const s=A.s,v=A.v,r=v.results,ctx=A.ctx,base=r?.base||{aps:s.aps,stats:E.stats(s,ctx)},next=r?.ranked[v.rindex],out=next||base;
  const {esc,tag,coord}=UI;
  const wrap=document.createElement('div');wrap.id='printout';
  const title=(t,i)=>'<header><b>路由器放哪儿？　/　1.1</b><span>'+esc(s.name)+'　·　'+i+'</span></header><h2>'+esc(t)+'</h2>';
  const footer='<footer>基于简化传播模型与面积采样，不能替代现场勘测。设备坐标相对每层画布左上角，向右、向下为正。</footer>';
  const info=(s.enhanced?'增强模拟　/　':'')+s.band+' GHz　/　达标门槛 '+label(s.threshold)+' dBm　/　接收高 '+fmt(s.rx,2)+' m　/　距离指数 '+fmt(s.exponent,2)+'　/　'+(s.samples.some(q=>q.demo)?'模拟读数练习':ctx.models.some(q=>q.use)?'含实测修正':'未校准估算');
  let page=0;
  const sheet=(name,html)=>{
   const p=document.createElement('article');p.innerHTML=title(name,++page)+html+footer;wrap.appendChild(p);return p;
  };
  const table=(cols,rows)=>'<table><thead><tr>'+cols.map(q=>'<th>'+esc(q)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(t=>'<tr>'+t.map(a=>'<td>'+esc(a)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const cmp=(key,fn)=>[key,...(next?[fn(base)]:[]),fn(out)];
  const headings=['覆盖指标',...(next?['当前摆放']:[]),next?'建议方案':'估算结果'];
  const stats=table(headings,[cmp('全屋达标率',q=>pct(q.stats.coverage)),...s.floors.map((f,i)=>cmp(f.name,q=>pct(q.stats.floors[i].coverage))),cmp('P10 信号',q=>label(q.stats.low)+' dBm'),...(s.targets.length?[cmp('最弱常用点',q=>label(q.stats.min)+' dBm')]:[])]);
  const aps=table(['设备','接入','楼层','左 / 上 (m)','高度','功率','回程'],out.aps.map((a,i)=>[a.name,i?a.type==='mesh'?'无线':'有线':'主路由',I.where(s,a),coord(a),fmt(a.z)+' m',fmt(a.power)+' dBm',a.type==='mesh'?label(out.stats.backs[i])+' dBm':'—']));
  const lead=next?(r.decision?I.strategy(next)+'。':'')+'选址目标为「'+esc(I.names(s,r.goal))+'」。'+I.unit(base.stats,r.goal)+' → '+I.unit(out.stats,r.goal)+'，'+I.change(I.value(base.stats,r.goal),I.value(out.stats,r.goal),I.percent(r.goal))+'。':'当前 '+s.floors.length+' 层，合计约 '+fmt(I.area(s))+' m²，按 '+out.stats.count+' 个位置复核。';
  const notes=I.tips(s,out.stats,out.aps).slice(0,2).map(t=>'<li>'+esc(t.text)+'</li>').join('');
  sheet(next?'全屋摆放对比':'家庭无线覆盖报告','<p>'+info+'</p><p>'+lead+'</p>'+stats+'<h3>'+(next?'建议设备位置':'当前设备位置')+'</h3>'+aps+'<h3>现场复查</h3><ul>'+notes+(next?'<li>'+esc(I.toleranceNote(next))+'</li>':'')+'<li>保持设备、频段和测点一致，在移动前后分别记录两次或以上信号。</li></ul>');
  for(const [i,f] of s.floors.entries()){
   const variants=next?[base,next]:[base];
   const p=sheet(f.name+' · '+fmt(R.area(f.outline))+' m²','<p>'+info+'</p><div class="printMaps"></div><p>热力图由橙红到青绿表示信号由弱到强，图上常用点为 dBm。虚线表示无线回程。</p>');
   for(const q of variants){
    const h=document.createElement('h3');
    h.textContent=(q===next?'建议':'当前')+' · 本层 '+pct(q.stats.floors[i].coverage)+' 达标';
    const box=p.querySelector('.printMaps');box.appendChild(h);
    const canvas=view(s,ctx,q.stats,{aps:q.aps,floor:f.id,getBg:A.getBg,layers:{bg:v.layers.bg}},820,next?390:720,create,1.65);box.appendChild(canvas);
   }
  }
  const rows=s.floors.flatMap((f,i)=>f.rooms.map((r,j)=>cmp(f.name+' · '+r.name,q=>pct(q.stats.floors[i].rooms[j].coverage)))).concat(s.targets.map((t,j)=>cmp(I.where(s,t)+' · '+t.name,q=>label(q.stats.targets[j])+' dBm')));
  for(let n=0;n<rows.length;n+=24)sheet('房间与常用点',table(['位置',...headings.slice(1)],rows.slice(n,n+24)));
  document.querySelector('#printout')?.remove();document.body.appendChild(wrap);
  const cleanup=()=>wrap.remove();
  window.addEventListener('afterprint',cleanup,{once:true});
  requestAnimationFrame(()=>requestAnimationFrame(()=>{try{window.print()}catch{cleanup();A.message('当前浏览器不支持打印，请改为导出 PNG。')}}));
 }
 return {render,save,print,view};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Report;
