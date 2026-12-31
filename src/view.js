'use strict';
const Blueprint=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry.js'):G, F=node?require('./engine.js'):RF;
 const M=node?require('./measure.js'):Measure;
 const Art=node?require('./fixture-art.js'):FixtureArt, {pt,dist,clamp,mix}=R;
 const font='"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif';
 const stops=[[-90,'#e77c74'],[-79,'#f5a579'],[-70,'#ffd782'],[-64,'#f2ed9f'],[-57,'#aae6b7'],[-49,'#64d9bb'],[-40,'#26b5a1']];
 const ramp='linear-gradient(to right,'+stops.map(([v,c])=>c+' '+2*(v+90)+'%').join(',')+')';
 function rgb(v){
  v=R.clamp(v,-90,-40);
  let i=1;while(stops[i][0]<v)i++;
  let a=stops[i-1],b=stops[i],t=(v-a[0])/(b[0]-a[0]);
  return [1,3,5].map(j=>Math.round(parseInt(a[1].slice(j,j+2),16)*(1-t)+parseInt(b[1].slice(j,j+2),16)*t));
 }
 const lut=Array.from({length:501},(_,i)=>rgb(i/10-90));
 const color=v=>'rgb('+rgb(v).join(',')+')';
 const marker=(v,t)=>v<t?'#bb5136':v<t+7?'#9a6c0c':'#087765';
 const label=v=>Number.isFinite(v)?String(Math.round(v)).replace('-','−'):'—';
 const fmt=(v,n=1)=>Number.isFinite(v)?String(+v.toFixed(n)):'—';
 const apColors=['#1765d8','#704bb8','#a2436f','#28497b','#4f57bb','#ce5835','#7b5334','#28599f'];
 function line(c,a,b,stroke,width=1,dash=[]){
  c.strokeStyle=stroke;c.lineWidth=width;c.setLineDash(dash);c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();c.setLineDash([]);
 }
 function text(c,str,x,y,size=13,fill='#172f39',weight=500,align='center'){
  c.font=weight+' '+size+'px '+font;c.textAlign=align;c.textBaseline='middle';c.fillStyle=fill;c.fillText(str,x,y);
 }
 function box(c,x,y,w,h,r,fill,stroke,width=1){
  c.beginPath();
  if(c.roundRect)c.roundRect(x,y,w,h,Math.min(r,w/2,h/2));else c.rect(x,y,w,h);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
 }
 function circle(c,p,r,fill,stroke,width=1){
  c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
 }
 function polygon(c,points,close=true){
  c.beginPath();
  points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));if(close)c.closePath();
 }
 function shadow(c,yes){
  c.shadowColor=yes?'#182d3c30':'transparent';c.shadowOffsetY=yes?2:0;c.shadowBlur=yes?7:0;
 }
 function thresholdContour(c,h,origin,wid,ht,cut){
  const a=h.fields,n=h.w,dx=wid/n,dy=ht/h.h;
  c.save();c.strokeStyle='#623e2c8c';c.lineWidth=1.15;c.beginPath();
  for(let j=0;j<h.h-1;j++)for(let i=0;i<n-1;i++){
   let k=j*n+i,u=a[k],v=a[k+1],w=a[k+n+1],z=a[k+n];
   if((u>=cut)===(v>=cut)&&(v>=cut)===(w>=cut)&&(w>=cut)===(z>=cut))continue;
   const x=origin.x+(i+.5)*dx,y=origin.y+(j+.5)*dy;
   let pending=false;
   function pt(ax,ay){if(!pending)c.moveTo(ax,ay);else c.lineTo(ax,ay);pending=!pending}
   if((u>=cut)!==(v>=cut))pt(x+dx*(cut-u)/(v-u),y);
   if((v>=cut)!==(w>=cut))pt(x+dx,y+dy*(cut-v)/(w-v));
   if((w>=cut)!==(z>=cut))pt(x+dx*(cut-z)/(w-z),y+dy);
   if((z>=cut)!==(u>=cut))pt(x,y+dy*(cut-u)/(z-u));
  }
  c.stroke();c.restore();
 }
 function device(c,p,i,r,selected,locked){
  c.save();c.lineCap='round';
  if(selected)circle(c,p,r+6,'#ffffff77',apColors[i],1.6);
  shadow(c,true);circle(c,p,r,apColors[i],'#fff',2.6);shadow(c,false);
  c.lineWidth=1.95;c.strokeStyle='white';
  const y=p.y+r*.32;
  for(const f of [.78,.48]){c.beginPath();c.arc(p.x,y,r*f,-2.35,-.79);c.stroke()}
  circle(c,{x:p.x,y},r*.117,'white');
  if(locked){circle(c,{x:p.x+r*.7,y:p.y-r*.7},7,'#203949','white',1.4);const x=p.x+r*.7,y=p.y-r*.7;c.strokeStyle='white';c.lineWidth=1.25;c.beginPath();c.arc(x,y-1.25,2,Math.PI,0);c.stroke();box(c,x-3.1,y-1,6.2,4.2,.8,'white')}
  c.restore();
 }

 const newCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
 const shorten=(str,max)=>{
  const s=String(str);if(s.length<=max)return s;
  const letters=Array.from(s);
  return letters.length>max?letters.slice(0,max-1).join('')+'…':s;
 };
 const defaults={heat:true,line:false,weak:false,items:true,labels:true,points:true,wires:true,sockets:false,data:false,rooms:false,dim:true,grid:false,bg:true};
 function field(s,f,ctx,aps,stats,quality,layers,create){
  const b=R.bounds(f.outline),ratio=b.w/b.h;
  const complexity=(10+s.floors.reduce((n,q)=>n+q.walls.length+.33*q.items.length,0))*aps.length;
  const pixels=quality==='drag'?clamp(95000/complexity,1350,6600):quality==='mini'?clamp(210000/complexity,3400,18000):quality==='output'?clamp(3400000/complexity,32000,175000):clamp(1400000/complexity,11000,90000);
  const w=clamp(Math.ceil(Math.sqrt(pixels*ratio)),12,960),h=clamp(Math.ceil(Math.sqrt(pixels/ratio)),12,960);
  const heat=create(w,h),c=heat.getContext('2d'),data=c.createImageData(w,h),buf=data.data,fields=new Float32Array(w*h);
  const p={x:0,y:0,floor:f.id,z:s.rx},dx=b.w/w,dy=b.h/h;
  for(let y=0;y<h;y++){
   p.y=b.y+(y+.5)*dy;
   for(let x=0;x<w;x++){
    p.x=b.x+(x+.5)*dx;
    const value=F.at(ctx,aps,stats.backs,p),i=y*w+x;
    fields[i]=value;
    const col=layers.weak&&value>=s.threshold?[225,234,234]:lut[clamp(Math.round(10*(value+90)),0,500)];
    const j=i*4;buf[j]=col[0];buf[j+1]=col[1];buf[j+2]=col[2];buf[j+3]=255;
   }
  }
  c.putImageData(data,0,0);return {heat,fields,w,h,b};
 }
 function makeSurface(canvas,create=newCanvas){
  const c=canvas.getContext('2d');
  let W=1,H=1,dpr=1,K=1,OX=0,OY=0,dx=0,dy=0,zoom=1,areas=[],planeAreas=[],mode='plan';
  const real=p=>pt((p.x-OX)/K,(p.y-OY)/K),screen=p=>pt(OX+p.x*K,OY+p.y*K);
  const fields=new Map();
  function resize(w,h,res=1){
   W=Math.max(1,w);H=Math.max(1,h);dpr=res;
   const a=Math.round(W*res),b=Math.round(H*res);
   if(canvas.width!==a||canvas.height!==b){canvas.width=a;canvas.height=b}
  }
  function setZoom(val,q=pt(W*.5,H*.5)){
   const next=clamp(val,.45,9),ratio=next/zoom;
   dx=(dx+W/2-q.x)*ratio+q.x-W/2;dy=(dy+H/2-q.y)*ratio+q.y-H/2;
   zoom=next;
  }
  function fit(){zoom=1;dx=0;dy=0}
  function pan(x,y){dx+=x;dy+=y}
  function mark(kind,i,x,y,w,h,more={}){areas.push({kind,i,x,y,w,h,...more})}
  function hit(p){
   for(let i=areas.length-1;i>=0;i--){let t=areas[i];if(R.inRect(p,t))return t}
   if(mode==='stack')for(let i=planeAreas.length-1;i>=0;i--)if(R.inside(planeAreas[i].poly,p))return {kind:'floors',i:planeAreas[i].index};
   return null;
  }
  function getField(s,f,ctx,aps,stats,opt){
   const {layers,quality}=opt;
   const key=[f.id,quality,+layers.weak,s.threshold,...aps.flatMap(a=>[a.floor,a.x,a.y,a.z,a.angle,a.beam,a.type,a.power])].join('|');
   const match=fields.get(key);
   if(match&&match.ctx===ctx)return match.field;
   const item=field(s,f,ctx,aps,stats,quality,layers,create);
   if(fields.size>=10)fields.delete(fields.keys().next().value);
   fields.set(key,{ctx,field:item});return item;
  }
  function shape(cx,s,f,ctx,m,opt,scale,origin,stack=false){
   const c=cx,K=scale,screen=p=>pt(origin.x+p.x*K,origin.y+p.y*K);
   const {aps,layers,sel}=opt,small=stack||W<560||K<33;
   const active=(kind,i,j)=>!stack&&sel?.kind===kind&&sel.i===i&&(j===undefined||j===sel.j);
   const O=screen(pt(0,0)),w=f.w*K,h=f.h*K;
   const tpoints=f.outline.map(screen),outerWidth=clamp(K*.225,stack?3:4,21);
   const bg=layers.bg&&f.bg&&opt.getBg?.(f);
   c.save();
   polygon(c,tpoints);if(!stack)shadow(c,true);c.fillStyle='white';c.fill();shadow(c,false);
   if(bg){
    c.save();c.globalAlpha=opt.rawPlan?1:f.bg.opacity;c.drawImage(bg,O.x,O.y,w,h);c.restore();
   }
   c.save();polygon(c,tpoints);c.clip();
   if(layers.heat&&ctx){
    const z=getField(s,f,ctx,aps,m,opt),a=screen(z.b),ww=z.b.w*K,hh=z.b.h*K;
    c.save();c.globalAlpha=bg?.width?.56:.94;c.imageSmoothingEnabled=true;
    if('imageSmoothingQuality'in c)c.imageSmoothingQuality='high';
    if(opt.quality!=='drag'&&'filter'in c)c.filter='blur('+clamp(K*.022*(stack?1:dpr),.65,3.8)+'px)';
    c.drawImage(z.heat,a.x,a.y,ww,hh);c.restore();
    if(layers.line)thresholdContour(c,z,a,ww,hh,s.threshold);
   }
   if(layers.grid){
    const step=K>150?.5:K>25?1:K>14?2:5;
    for(let i=step;i<f.w;i+=step)line(c,screen(pt(i,0)),screen(pt(i,f.h)),'#193c4d20',1,[2,3]);
    for(let j=step;j<f.h;j+=step)line(c,screen(pt(0,j)),screen(pt(f.w,j)),'#193c4d20',1,[2,3]);
   }
   if(layers.items)f.items.forEach((a,i)=>{
    c.save();Art.draw(c,a,screen(a),K,{selected:active('items',i),heat:layers.heat});c.restore();
   });
   f.rooms.forEach((q,i)=>{
    if(!layers.rooms&&!active('rooms',i))return;
    const p=screen(q),is=active('rooms',i);
    c.save();c.setLineDash(is?[]:[5,4]);box(c,p.x+1,p.y+1,Math.max(.4,q.w*K-2),Math.max(.4,q.h*K-2),3,is?'#1569e518':'#fff2',is?'#1569e5':'#17425973',is?2:1);c.restore();
   });
   if(opt.placement&&!stack){
    c.save();
    for(const route of opt.placement.routes){
     polygon(c,route.polygon.map(screen));c.fillStyle='#f3aa2636';c.fill();
     line(c,screen(route.a),screen(route.b),'#9a5900c0',1.5,[4,5]);
    }
    for(const region of opt.placement.doors){
     polygon(c,region.polygon.map(screen));c.fillStyle='#c3413024';c.fill();
     c.setLineDash([4,3]);c.lineWidth=1.3;c.strokeStyle='#ad3929ca';c.stroke();
    }
    c.restore();
   }
   f.zones.forEach((q,i)=>{
    const p=screen(q),is=active('zones',i),ww=q.w*K,hh=q.h*K;
    c.save();box(c,p.x,p.y,ww,hh,2,'#af354120',is?'#ba3032':'#ab413d99',1.4);c.clip();
    for(let z=0;z<hh+ww;z+=10)line(c,pt(p.x+z,p.y),pt(p.x+z-hh,p.y+hh),'#b3403459',1.1);
    if(!stack&&ww>48&&hh>22)text(c,'禁放区',p.x+ww/2,p.y+hh/2,12,'#8b3b2a',600);c.restore();
   });
   for(const a of aps)if(a.floor===f.id&&a.beam!==360){
    const p=screen(a),r=Math.PI/180;
    c.beginPath();c.moveTo(p.x,p.y);c.arc(p.x,p.y,Math.max(w,h)*1.5,(a.angle-a.beam/2)*r,(a.angle+a.beam/2)*r);c.closePath();
    c.fillStyle='#176fbb1a';c.fill();c.strokeStyle='#105fa7aa';c.lineWidth=1.35;c.setLineDash([5,5]);c.stroke();c.setLineDash([]);
   }
   c.restore();
   function paintOpening(g,l,gw,width){
    const end=l+gw;
    if(g.kind==='window'){
     box(c,l,-width*.33,gw,width*.66,0,'#d7fbff','#39758c',1.15);
     line(c,R.pt(l,0),R.pt(end,0),'#39758c',1);
    }else{
     const col=g.kind==='door'?'#624b37':'#3148579e';
     if(g.kind==='door')line(c,R.pt(l,0),R.pt(end,0),col,Math.max(width*.46,2.5));
     if(gw>1.5*K){
      line(c,R.pt(l,0),R.pt(end,0),col,1,[4,4]);
      for(const x of [l,end])line(c,R.pt(x,-width*.5),R.pt(x,width*.5),col,1.5);
      return;
     }
     line(c,R.pt(l,0),R.pt(l,gw),col,1.5);
     c.beginPath();c.arc(l,0,gw,0,Math.PI/2);c.lineWidth=1.05;c.strokeStyle=col;c.setLineDash(g.kind==='door'?[3,3]:[]);c.stroke();c.setLineDash([]);
    }
   }
   function paintWall(v,i,tentative=false){
    const a=screen(v.a),b=screen(v.b),mat=R.materials[v.mat],width=R.clamp(K*v.cm/100,Math.max(small?1.8:2.8,K*.055),26);
    const angle=Math.atan2(b.y-a.y,b.x-a.x),length=R.dist(a,b);
    c.save();c.translate(a.x,a.y);c.rotate(angle);
    if(active('walls',i))line(c,R.pt(0,0),R.pt(length,0),'#1469e5',width+5);
    const joint=point=>f.walls.some((other,index)=>index!==i&&R.project(point,other.a,other.b).d<.002);
    let last=joint(v.a)?-width*.5:0;
    for(const g of [...v.gaps].sort((a,b)=>a.t-b.t).concat([null])){
     const l=g?g.t*length-g.width*K/2:length+(joint(v.b)?width*.5:0);
     line(c,R.pt(last,0),R.pt(l,0),tentative?'#087cf0':mat.color,width,tentative?[8,3]:[]);
     if(!g)break;
     const gw=g.width*K,end=l+gw;
     if(active('gaps',i,v.gaps.indexOf(g)))box(c,l,-width/2-4,gw,width+8,3,'#116aff33','#1469e5',2);
     paintOpening(g,l,gw,width);
     last=end;
    }
    c.restore();
    if(active('walls',i)){
     for(const p of [a,b])circle(c,p,5,'#fff','#1469e5',2);
     const mid=R.mix(a,b,.5);box(c,mid.x-32,mid.y-11,64,22,6,'#1765d8');
     text(c,fmt(R.dist(v.a,v.b),2)+' m',mid.x,mid.y,11,'white',600);
    }
   }
   if(!opt.rawPlan||!bg){
   f.walls.forEach((v,i)=>paintWall(v,i));
   if(opt.proposed)for(const w of opt.proposed)paintWall(w,-1,true);
   polygon(c,tpoints);c.strokeStyle='#223742';c.lineWidth=outerWidth;c.lineJoin='miter';c.miterLimit=4;c.stroke();c.lineJoin='round';
   if(f.exterior?.length){
    const boundary=R.edges(tpoints);
    const reverse=boundary.reduce((sum,{a,b})=>sum+a.x*b.y-b.x*a.y,0)<0;
    R.exteriorGaps(f).forEach((gaps,i)=>{
     if(!gaps.length)return;
     const {a,b}=boundary[i],length=R.dist(a,b);
     c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
     if(reverse)c.scale(1,-1);
     for(const g of gaps){
      const width=K*g.width,l=g.t*length-width/2;
      c.fillStyle='white';c.fillRect(l,-outerWidth/2-.5,width,outerWidth+1);
      paintOpening(g,l,width,outerWidth);
     }
     c.restore();
    });
   }

   if(opt.inkHints)for(const g of opt.inkHints){
    line(c,screen(g.a),screen(g.b),'#fff9e3',5);
    line(c,screen(g.a),screen(g.b),'#da690e',3.2);
   }
   }
   if(sel?.kind==='items'&&!stack&&f.items[sel.i]){
    const q=f.items[sel.i],a=screen(q);box(c,a.x-2,a.y-2,q.w*K+4,q.h*K+4,3,'#338dff12','#165bc9',1.8);
   }
   if(layers.sockets)f.sockets.forEach((q,i)=>{
    const p=screen(q),sz=stack?7:9;
    box(c,p.x-sz,p.y-sz,sz*2,sz*2,4,'white',active('sockets',i)?'#0a68cf':'#173b48',1.6);
    for(const x of [-2.6,2.6])line(c,pt(p.x+x,p.y-3.3),pt(p.x+x,p.y+2),'#253e4b',1.7);
    if(!stack)mark('sockets',i,p.x-11,p.y-11,22,22);
   });
   c.restore();
  }
  function drawRule(f,compact,opt){
   const O=screen(pt(0,0)),w=f.w*K,h=f.h*K;
   const y=O.y-(compact?15:24),x=O.x-(compact?16:26);
   function rule(a,b){
    line(c,a,b,'#9aaeb9',.9);for(const p of [a,b])line(c,pt(p.x-3,p.y+3),pt(p.x+3,p.y-3),'#899faa',1.1)
   }
   function caption(x,y,str,angle=0){
    c.save();c.translate(x,y);c.rotate(angle);const wid=str.length*6.5+10;
    box(c,-wid/2,-8,wid,16,3,opt.paper?'#f5f8fa':'#f4f7f8');text(c,str,0,0,compact?10:12,'#567080',500);c.restore();
   }
   rule(pt(O.x,y),pt(O.x+w,y));rule(pt(x,O.y),pt(x,O.y+h));
   caption(O.x+w/2,y,fmt(f.w,2)+' m');caption(x,O.y+h/2,fmt(f.h,2)+' m',-Math.PI/2);
  }
  function draw(s,ctx,m,options={}){
   const opt={aps:s.aps,mode:'plan',floor:s.floors[0].id,...options,layers:{...defaults,...options.layers}};
   const {aps,sel,layers,draft,probe}=opt;
   opt.quality=opt.quality||(opt.fast?'drag':opt.mode==='stack'||opt.mini?'mini':opt.paper?'output':'normal');
   areas=[];planeAreas=[];mode=opt.mode;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
   c.lineCap='butt';c.lineJoin='round';
   if(opt.paper){c.fillStyle='#f5f8fa';c.fillRect(0,0,W,H)}
   if(opt.mode==='stack'){drawStack(s,ctx,m,opt);return}
   const index=Math.max(0,s.floors.findIndex(q=>q.id===opt.floor)),f=s.floors[index];
   const compact=W<560,edge=opt.mini?19:opt.paper?42:compact?29:51,top=opt.mini?21:opt.paper?49:compact?50:62,bottom=opt.mini?26:opt.paper?42:compact?58:72;
   K=Math.max(.001,Math.min((W-edge*2)/f.w,(H-top-bottom)/f.h)*zoom);
   const w=f.w*K,h=f.h*K;
   dx=clamp(dx,-(W+w)*.43,(W+w)*.43);dy=clamp(dy,-(H+h)*.43,(H+h)*.43);
   OX=(W-w)/2+dx+(opt.mini?0:7);OY=(H-h+top-bottom)/2+dy+(opt.mini?0:5);
   if(layers.dim)drawRule(f,compact,opt);
   shape(c,s,f,ctx,m,opt,K,pt(OX,OY));
   if(opt.ghost){
    const q=s.floors.find(t=>t.id===opt.ghost);
    if(q&&q!==f){
     const g=p=>screen(pt(p.x+q.ox-f.ox,p.y+q.oy-f.oy));c.save();c.setLineDash([7,4]);
     polygon(c,q.outline.map(g));c.lineWidth=2.3;c.strokeStyle='#7a429fc9';c.stroke();
     for(const ob of q.walls)line(c,g(ob.a),g(ob.b),'#7a429f8c',1.3,[5,4]);c.restore();
    }
   }
   const visible=p=>p.x>-15&&p.x<W+15&&p.y>-15&&p.y<H+15;
   const active=(kind,i)=>sel?.kind===kind&&sel.i===i;
   const small=compact||K<37,sz=small?11:13,rad=opt.mini?9:small?13:17;
   const occupied=[];
   const addZone=(p,w,h)=>occupied.push({x:p.x-w/2,y:p.y-h/2,w,h});
   function place(p,bw,bh,pad=8,preferDown=true,room=null){
    const X=p.x-bw/2,Y=p.y-bh/2,d=[X,p.y+pad],u=[X,p.y-bh-pad];
    const candidates=[preferDown?d:u,preferDown?u:d,[p.x+pad,Y],[p.x-pad-bw,Y]];
    for(const y of [d[1],u[1]])candidates.push([p.x-bw*.2,y],[p.x-bw*.8,y]);
    let win=null,best=Infinity;
    for(const [x,y] of candidates){
     const rect={x:clamp(x,3,Math.max(3,W-bw-3)),y:clamp(y,4,Math.max(4,H-bh-4)),w:bw,h:bh};
     const overlap=occupied.reduce((n,q)=>n+Math.max(0,Math.min(q.x+q.w,rect.x+bw)-Math.max(q.x,rect.x))*Math.max(0,Math.min(q.y+q.h,rect.y+bh)-Math.max(q.y,rect.y)),0);
     const out=(Math.max(0,OX-rect.x)+Math.max(0,rect.x+bw-OX-w)+Math.max(0,OY-rect.y)+Math.max(0,rect.y+bh-OY-h));
     const spill=room?(Math.max(0,OX+K*room.x-rect.x)+Math.max(0,rect.x+bw-OX-K*(room.x+room.w))+Math.max(0,OY+K*room.y-rect.y)+Math.max(0,rect.y+bh-OY-K*(room.y+room.h))):0;
     const value=overlap+out*5+spill*2+(Math.abs(rect.x-x)+Math.abs(rect.y-y))*20;
     if(value<best){best=value;win={...rect,overlap}}if(!value)break;
    }
    occupied.push(win);return win;
   }
   for(const a of aps)if(a.floor===f.id)addZone(screen(a),rad*2+5,rad*2+5);
   const floorTargets=layers.points&&!opt.mini?s.targets.filter(t=>t.floor===f.id):[];
   for(const t of floorTargets)addZone(screen(t),14,14);
   if(layers.dim){
    addZone(pt(OX+w/2,OY-(compact?15:24)),78,19);
    addZone(pt(OX-(compact?16:26),OY+h/2),18,74);
   }
   const targetNames=K>=13&&floorTargets.length<=(small?12:28);
   const words=(p,n,size,fill='white',ink='#29434c')=>{
    const name=shorten(n,12);c.font='600 '+size+'px '+font;const tw=c.measureText(name).width+12;
    box(c,p.x-tw/2,p.y-10,tw,20,5,fill);text(c,name,p.x,p.y,size,ink,600);
    return tw;
   };
   if(layers.labels){
    f.rooms.forEach((q,i)=>{
     let point=pt(q.x+q.w/2,q.y+q.h/2),p=screen(point);
     if(!visible(p)||!R.inside(f.outline,point))return;
     const targetInside=targetNames&&floorTargets.some(t=>R.inRect(t,q)&&(R.dist(screen(t),p)<Math.max(68,sz*q.name.length)||t.name.startsWith(q.name)));
     if(!active('rooms',i)&&targetInside&&!layers.rooms)return;
     if(layers.rooms&&targetInside)p.y=OY+q.y*K+Math.min(19,q.h*K*.25);
     if(!active('rooms',i)&&(Math.min(q.h,q.w)*K<19||occupied.some(z=>p.x+sz*1.35>z.x&&p.x-sz*1.35<z.x+z.w&&p.y+10>z.y&&p.y-10<z.y+z.h)))return;
     const rm=m?.floors?.[index]?.rooms?.[i],suffix=layers.rooms&&Number.isFinite(rm?.coverage)&&!small?' '+Math.round(rm.coverage)+'%':'';
     const tw=words(p,shorten(q.name,small?5:9)+suffix,sz,active('rooms',i)?'#136ed4':layers.rooms?'#ffffffdd':'#ffffff6b',active('rooms',i)?'white':'#26444e');
     addZone(p,tw,20);mark('rooms',i,p.x-tw/2,p.y-12,tw,24);
    });
    f.labels.forEach((q,i)=>{const p=screen(q);if(!visible(p))return;
     const tw=words(p,q.name,sz,active('labels',i)?'#ffffff':'#ffffff99');addZone(p,tw,20);mark('labels',i,p.x-tw/2,p.y-12,tw,24);
    });
   }

   function link(a,b,col,stroke=1.6){
    const seg=F.clipRay(ctx.world,a,b).find(k=>k.floor===f.id);
    if(!seg)return;
    const A=screen(seg.a),B=screen(seg.b);
    line(c,A,B,'#ffffffcc',stroke+2);line(c,A,B,col,stroke,[6,4]);
    function port(p,id){
     if(!visible(p))return;
     const i=s.floors.findIndex(q=>q.id===id);
     circle(c,p,9,col,'white',1.5);
     text(c,i>index?'↑':'↓',p.x,p.y-.5,13,'white',700);
     if(!opt.mini)mark('floors',i,p.x-9,p.y-9,18,18);
    }
    if(a.floor!==f.id)port(A,a.floor);
    if(b.floor!==f.id)port(B,b.floor);
   }
   if(layers.wires&&ctx&&m)aps.forEach((a,i)=>{
    if(i&&a.type==='mesh')link(aps[0],a,m.backs[i]<s.threshold?'#c04732':'#435482',1.9);
   });
   if(opt.moves&&!opt.original)aps.forEach((a,i)=>{
    const prev=s.aps[i];if(!prev||prev.floor!==f.id||(a.floor===prev.floor&&dist(a,prev)<.03))return;
    const x=screen(prev);
    if(a.floor===f.id)line(c,x,screen(a),'#263952',1.8,[4,5]);
    circle(c,x,8,'#ffffffcc','#26446e',1.5);text(c,'旧',x.x,x.y,9,'#26446e',600);
   });
   if(probe&&ctx&&m){
    const result=F.at(ctx,aps,m.backs,probe,true),i=opt.pathIndex??result.index,a=aps[i],d=result.links[i];
    if(a&&d){
     link(a,probe,'#7136be',2);
     for(const q of d.hits.filter(h=>h.floor===f.id)){
      const p=screen(q);circle(c,p,4.3,'#7136be','white',1.4);
     }
     const path=opt.reflect&&a.floor===probe.floor&&f.id===a.floor&&F.reflections(ctx,a,probe)[0];
     if(path){
      const p=screen(path.hit);
      line(c,screen(a),p,'#1170ba',1.8,[5,3]);line(c,p,screen(probe),'#1170ba',1.8,[5,3]);circle(c,p,5,'white','#1170ba',2);
     }
     if(probe.floor===f.id){
      const p=screen(probe);circle(c,p,10,'#763dc024','#6d2eaf',1.8);circle(c,p,3,'#682ab8','white',1.25);
      const b=place(p,69,22,16,false);
      box(c,b.x,b.y,b.w,b.h,6,'#5f299d');text(c,label(d.net)+' dBm',b.x+b.w/2,b.y+11,11,'#fff',600);
     }
    }
   }
   if(layers.data&&!opt.mini){
    s.samples.forEach((a,i)=>{
     if(a.floor!==f.id||a.ap!==aps[opt.dataAP||0]?.id||a.band!==s.band||a.revision!==s.revision)return;
     if(s.enhanced&&!opt.history&&!M.sameTx(a.tx,aps[opt.dataAP||0],1e-6))return;
     const p=screen(a),col=a.demo?'#4055a6':a.holdout?'#81499a':'#103f55';
     circle(c,p,small?9:11,col,'white',active('samples',i)?3:1.5);
     text(c,label(a.value),p.x,p.y,small?9:10,'white',700);
     mark('samples',i,p.x-10,p.y-10,20,20);addZone(p,22,22);
    });
    if(opt.suggest&&opt.suggest.floor===f.id){
     const p=screen(opt.suggest);circle(c,p,13,'#fbfbfd','#583ab2',2);text(c,'＋',p.x,p.y,15,'#583ab2',700);
     const b=place(p,62,21,15,false);box(c,b.x,b.y,b.w,b.h,4,'#583ab2');text(c,'建议测点',b.x+31,b.y+11,11,'white',500);
     mark('suggest',0,p.x-15,p.y-15,30,30);
    }
   }
   if(layers.points&&!opt.mini)s.targets.forEach((t,i)=>{
    if(t.floor!==f.id)return;
    const p=screen(t);if(!visible(p))return;
    const target=m?.targets?.[i],selected=active('targets',i),ink=marker(target,s.threshold);
    if(selected)circle(c,p,10,'#ffffffa0','#1a63d1',2);
    circle(c,p,5,ink,'white',2);
    mark('targets',i,p.x-8,p.y-8,16,16);
    if(!selected&&!targetNames)return;
    const primary=t.name.match(/^(主卧|次卧|书房|客厅|卧室\s*\d+|厨房|阳台|餐厅|卧\s*\d+)/);
    const name=small&&K<27&&primary&&floorTargets.filter(q=>q.name.startsWith(primary[0])).length===1?primary[0].replace(/\s+/g,''):shorten(t.name,small?4:8),val=label(target);
    c.font='600 '+sz+'px '+font;
    const bw=Math.ceil(c.measureText(name).width+c.measureText(val).width+23),bh=sz+12;
    const b=place(p,bw,bh,9,false,f.rooms.find(r=>R.inRect(t,r)));
    if(!selected&&b.overlap>bw*bh*.075){
     occupied.pop();const tiny=place(p,34,19,8,false);
     if(tiny.overlap>20){occupied.pop();return}
     box(c,tiny.x,tiny.y,34,19,5,'#fff');text(c,val,tiny.x+17,tiny.y+9.5,11,ink,700);
     mark('targets',i,tiny.x,tiny.y,34,19);return;
    }
    shadow(c,true);box(c,b.x,b.y,bw,bh,7,'#fffffff5',selected?'#156de0':'#203d4b22',selected?2:1);shadow(c,false);
    text(c,name,b.x+8,b.y+bh/2+.2,sz,'#263e49',600,'left');text(c,val,b.x+bw-7,b.y+bh/2+.2,sz,ink,700,'right');
    mark('targets',i,b.x,b.y,bw,bh);
   });
   aps.forEach((a,i)=>{
    if(a.floor!==f.id)return;
    const p=screen(a);if(!visible(p))return;
    if(opt.firstPin&&i===0){
     c.save();c.setLineDash([4,3]);circle(c,p,rad,'#e2f2ffec','#1863ba',2);c.restore();
     text(c,'临时',p.x,p.y,10,'#1258a5',600);
     return;
    }
    device(c,p,i,rad,active('aps',i),a.locked);
    mark('aps',i,p.x-rad-3,p.y-rad-3,rad*2+6,rad*2+6);
    if(opt.mini||K<14&&!active('aps',i))return;
    const name=shorten(a.name,small?5:10);
    c.font='600 '+sz+'px '+font;
    const bw=c.measureText(name).width+15,bh=sz+9,b=place(p,bw,bh,rad+4);
    if(b.overlap>bw*bh*.12&&!active('aps',i)){
     occupied.pop();circle(c,pt(p.x+rad*.66,p.y+rad*.65),7,apColors[i],'white',1.1);text(c,String(i+1),p.x+rad*.66,p.y+rad*.65,10,'white',650);return;
    }
    box(c,b.x,b.y,bw,bh,6,apColors[i],'white',1.2);
    text(c,name,b.x+bw/2,b.y+bh/2,sz,'white',600);
    mark('aps',i,b.x,b.y,b.w,b.h);
   });
   if(opt.vertices){
    f.outline.forEach((point,i)=>{const p=screen(point);circle(c,p,6,'white','#1569cf',2);mark('vertices',i,p.x-11,p.y-11,22,22)});
   }
   if(sel&&['items','zones','rooms'].includes(sel.kind)){
    const a=f[sel.kind][sel.i];if(a){
     const p=screen(pt(a.x+a.w,a.y+a.h));box(c,p.x-6,p.y-6,12,12,3,'#1569cf','white',2);mark('size',sel.i,p.x-12,p.y-12,24,24,{parent:sel.kind});
    }
   }
   if(draft){
    const pts=draft.points.map(screen),last=pts.at(-1),p=draft.cursor&&screen(draft.cursor),ink='#126bd1';
    if(pts.length){
     c.save();polygon(c,pts,false);c.lineWidth=2.6;c.strokeStyle=ink;c.stroke();c.restore();
     for(const b of pts)circle(c,b,5,ink,'white',1.6);
     if(p){
      let name=fmt(dist(last,p)/K,2)+' m';
      if(['zones','rooms'].includes(draft.tool)){
       const w=Math.abs(p.x-last.x),h=Math.abs(p.y-last.y);
       box(c,Math.min(last.x,p.x),Math.min(last.y,p.y),w,h,1,'#126bd11d',ink,1.6);
       name=fmt(w/K,2)+' × '+fmt(h/K,2)+' m';
      }else{line(c,last,p,ink,2.2,[6,4]);if(draft.tool==='outline')line(c,pts[0],p,ink,1.4,[4,4])}
      const b=mix(last,p,.5),w=name.length*7.5+12;
      box(c,b.x-w/2,b.y-24,w,21,5,ink);text(c,name,b.x,b.y-14,12,'white',600);
     }
    }
    if(p){circle(c,p,5,'white',ink,2);line(c,pt(p.x-9,p.y),pt(p.x+9,p.y),ink);line(c,pt(p.x,p.y-9),pt(p.x,p.y+9),ink)}
    if(draft.item){c.save();c.globalAlpha=.64;Art.draw(c,draft.item,screen(draft.item),K,{selected:true,heat:layers.heat});c.restore()}
   }
  }
  function drawStack(s,ctx,m,opt){
   const {aps,layers}=opt,N=s.floors.length,compact=W<610;
   const a=(opt.rotate||0)*Math.PI/180+.58,u=Math.cos(a),v=Math.sin(a);
   const base=(q,f)=>pt(u*(q.x+f.ox)-v*(q.y+f.oy),.455*(v*(q.x+f.ox)+u*(q.y+f.oy)));
   const B=R.bounds(s.floors.flatMap(f=>f.outline.map(q=>base(q,f))));
   const margin=compact?24:54,legend=compact?59:108,top=opt.paper?25:48,bottom=opt.paper?25:57;
   const ah=Math.max(80,H-top-bottom),width=Math.max(90,W-legend-2*margin);
   const unit=Math.max(.001,Math.min(width/B.w,ah/(B.h*(N>3?N*.87:N))))*zoom;
   const pitch=N===1?0:Math.min((ah*zoom-B.h*unit)/(N-1),Math.max(66*zoom,B.h*unit+45*zoom));
   const h=pitch*(N-1)+B.h*unit;
   dx=clamp(dx,-.45*(W+B.w*unit),.45*(W+B.w*unit));dy=clamp(dy,-.45*(H+h),.45*(H+h));
   const x0=(W+legend-B.w*unit)/2+dx,y0=(ah-h)/2+top+dy;
   const project=(q,f,i)=>{const p=base(q,f);return pt(x0+unit*(p.x-B.x),y0+(N-1-i)*pitch+unit*(p.y-B.y))};
   const shaft=s.floors[0].outline.slice(0,12);
   if(N>1)for(const q of shaft){
    const A=project(q,s.floors[0],0),Z=pt(A.x,A.y-(N-1)*pitch);
    line(c,A,Z,'#839fa977',1,[4,6]);
   }
   const badge=[],nodes=[];
   s.floors.forEach((f,i)=>{
    const coords=q=>project(q,f,i),poly=f.outline.map(coords);
    planeAreas.push({poly,index:i});
    const r=R.bounds(poly),thick=clamp(unit*.22,4,11);
    for(let j=thick;j>=1;j--){polygon(c,poly.map(q=>pt(q.x,q.y+j)));c.fillStyle=j>thick*.66?'#425f70':'#63848f';c.fill()}
    const res=Math.max(.5,Math.min(128,1900/Math.max(f.w,f.h),Math.max(10,unit*dpr*1.15)));
    const pad=19,canvas=create(Math.ceil(f.w*res+2*pad),Math.ceil(f.h*res+2*pad)),plane=canvas.getContext('2d');
    shape(plane,s,f,ctx,m,{...opt,sel:null,proposed:null,layers:{...layers,bg:false}},res,pt(pad,pad),true);
    const O=coords(pt(0,0)),k=unit/res;
    c.save();c.translate(O.x,O.y);c.transform(k*u,k*v*.455,-k*v,k*u*.455,0,0);
    c.drawImage(canvas,-pad,-pad);c.restore();
    if(f.id===opt.floor&&!opt.paper){polygon(c,poly);c.lineWidth=1.8;c.strokeStyle='#057c7a';c.stroke()}
    if(layers.points)for(const t of s.targets)if(t.floor===f.id)circle(c,coords(t),3.6,'#204e61','white',1.3);
    aps.forEach((q,j)=>{if(q.floor===f.id)nodes[j]=coords(q)});
    const bW=compact?62:104,bH=compact?41:50;
    const mid=y0+(N-1-i)*pitch+B.h*unit/2;
    const left=Math.max(5,Math.min(x0-bW-(compact?9:21),W-bW-8));
    line(c,pt(left+bW,mid),pt(Math.max(left+bW,r.x-6),mid),'#a6b8c3',1,[4,4]);
    badge.push({i,f,x:left,y:mid-bH/2,w:bW,h:bH});
   });
   if(layers.wires&&m)aps.forEach((q,i)=>{
    if(q.type!=='mesh'||!nodes[i])return;
    line(c,nodes[0],nodes[i],'#ffffffbb',4.5);line(c,nodes[0],nodes[i],m.backs[i]<s.threshold?'#b63f36':'#364e87',2.1,[6,5]);
   });
   nodes.forEach((p,i)=>{
    const a=aps[i],id=s.floors.findIndex(f=>f.id===a.floor),r=N>4||compact?11:14;
    line(c,p,pt(p.x,p.y-r-3),'#425478',1.8);
    circle(c,p,3.5,apColors[i],'white',1.3);
    const q=pt(p.x,p.y-r-6);device(c,q,i,r,false,a.locked);
    mark('floors',id,q.x-r-2,q.y-r-2,r*2+4,r*2+4);
    if(!compact&&N<5&&aps.length<6){
     const name=shorten(a.name,6),w=12*Array.from(name).length+12;
     const left=q.x+r+3+w<=W-5?q.x+r+3:q.x-r-3-w;
     box(c,left,q.y-10,w,20,5,'#fffffff3');
     text(c,name,left+w/2,q.y,12,apColors[i],600);
    }
   });
   badge.forEach(({i,f,x,y,w,h})=>{
    const cur=opt.floor===f.id&&!opt.paper,val=m?.floors[i]?.coverage;
    shadow(c,true);box(c,x,y,w,h,9,cur?'#154f55':'#ffffff',cur?'#154f55':'#caced4');shadow(c,false);
    text(c,shorten(f.name,compact?4:7),x+w/2,y+h*.32,compact?11:13,cur?'#fff':'#193844',600);
    text(c,Number.isFinite(val)?fmt(val)+'%':'—',x+w/2,y+h*.71,compact?11:14,cur?'#a9f4dd':val<80?'#a05432':'#00796b',650);
    mark('floors',i,x,y,w,h);
   });
  }
  return {draw,resize,fit,screen,real,setZoom,pan,hit,get width(){return W},get height(){return H},get scale(){return K},get zoom(){return zoom}};
 }
 return {makeSurface,defaults,ramp,rgb,color,label,marker,fmt,apColors,font,box,circle,line,text,polygon,device,shorten};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Blueprint;
