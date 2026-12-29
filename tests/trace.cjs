'use strict';
// Synthetic raster benchmark. Draw *known* walls and unrelated ink separately.
// No image files, OCR, canvas implementation, or network access is required.
const test=require('node:test'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const G=require('../src/geometry'),H=require('../src/home'),T=require('../src/trace');
const dark=[26,32,38,255],white=[255,255,255,255];
const line=(axis,q,l,r)=>({axis,q,l,r});
function sheet(name,W,Hpx,w,h,draw,{cut=128,manual=false,clear=false}={}){
 const f=H.floor(w,h,name,'floor'),rgba=new Uint8ClampedArray(W*Hpx*4),truth=[];
 if(!clear)rgba.fill(255);
 const X=x=>Math.max(0,Math.min(W,Math.round(x*W/w)));
 const Y=y=>Math.max(0,Math.min(Hpx,Math.round(y*Hpx/h)));
 function paint(x,y,u,v,color=dark){
  const x0=X(x),x1=X(u),y0=Y(y),y1=Y(v);
  for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++)rgba.set(color,(j*W+i)*4);
 }
 function ink(axis,q,l,r,cm=18,color=dark){
  const a=cm/200;
  if(axis==='V')paint(q-a,l,q+a,r,color);else paint(l,q-a,r,q+a,color);
 }
 function expect(axis,q,l,r){truth.push(line(axis,q,l,r))}
 function wall(axis,q,l,r,cm,color){expect(axis,q,l,r);ink(axis,q,l,r,cm,color)}
 function box(x,y,u,v,cm=4,color=dark,pen=ink){
  pen('H',y,x,u,cm,color);pen('H',v,x,u,cm,color);
  pen('V',x,y,v,cm,color);pen('V',u,y,v,cm,color);
 }
 function speckles(n,seed=971){
  const dice=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
  for(let i=0;i<n;i++)rgba.set(dice()<.5?white:dark,4*Math.floor(dice()*W*Hpx));
 }
 draw({f,wall,expect,ink,box,paint,speckles});
 return {name,W,Hpx,rgba,f,truth,cut,manual};
}
const plan=[['V',3.7,0,8],['H',3.2,0,6.2],['V',6.2,0,3.2],['H',5.9,3.7,8.6],['V',8.6,5.9,8],['V',9.3,0,4.8],['H',4.8,9.3,12]];
function base(d,cm=18,color=dark){for(const s of plan)d.wall(...s,cm,color)}
function furnished(d,cm){
 d.box(.45,.37,2.59,2.61,cm);d.box(7.02,.66,8.58,2.55,cm);
 d.box(4.24,4.32,6.42,5.14,cm);
 for(let j=0;j<6;j++)d.ink('H',6.2+j*.18,1.5,2.42,cm);
}
function scenes(){
 return [
  sheet('clean',720,480,12,8,d=>base(d)),
  sheet('white-margins',850,600,17,12,d=>{
   d.box(2,1.5,14,9.5,22,dark,d.wall);
   for(const [a,q,l,r] of plan)d.wall(a,q+(a==='V'?2:1.5),l+(a==='V'?1.5:2),r+(a==='V'?1.5:2));
  }),
  sheet('outer-stroke',600,400,12,8,d=>{base(d);d.box(.055,.055,11.945,7.945,11)}),
  sheet('portrait',360,900,6,15,d=>{
   d.wall('H',4.15,0,6);d.wall('H',9.3,0,6);d.wall('V',3.1,0,4.15);
   d.wall('V',2.3,9.3,15);d.wall('V',4.2,4.15,9.3);
  }),
  sheet('panorama',1600,320,25,5,d=>{
   for(let x=3;x<24;x+=4)d.wall('V',x,0,3.8,14);
   d.wall('H',3.8,0,25,15);
  }),
  sheet('square-alpha',640,640,10,10,d=>{
   d.ink('V',2,0,10,10,[0,0,0,48]);d.ink('H',8,0,10,18,[0,0,0,0]);
   d.wall('H',3,0,10,20,[0,0,0,214]);d.wall('V',6,0,10,16,[21,66,88,250]);
  },{clear:true}),
  sheet('large-scan',2048,1365,12,8,d=>{base(d);d.speckles(12000)}),
  sheet('nonuniform-scale',997,431,12,8,d=>base(d,14,[21,79,153,255])),
  sheet('fine-furniture',720,480,12,8,d=>{base(d);furnished(d,2)}),
  sheet('furniture-and-rulers',900,600,12,8,d=>{
   base(d,20);furnished(d,4);
   d.ink('H',7.6,.75,10.8,4);d.ink('V',11.42,.55,7.2,4);
  }),
  sheet('scanner-breaks',960,640,12,8,d=>{
   base(d);
   for(const x of [1.35,4.7])d.paint(x,3,x+.075,3.4,white);
   for(const y of [1.28,4.81,6.69])d.paint(3.5,y,3.9,y+.075,white);
  }),
  sheet('doorways',760,475,16,10,d=>{
   for(const [l,r] of [[0,2.52],[3.4,7.8],[8.6,13.6],[14.3,16]])d.wall('H',4.65,l,r,20);
   d.wall('V',6,0,4.65);d.wall('V',11,4.65,10);
  }),
  sheet('thin-partitions',840,560,12,8,d=>{
   d.wall('H',3.7,0,12,6);d.wall('V',4.3,0,8,7);d.wall('V',8.1,3.7,8,7);
  }),
  sheet('mixed-partitions',800,600,12,9,d=>{
   d.wall('H',4.5,0,12,21);d.wall('V',4,0,9,24);
   d.wall('V',7,0,4.5,8);d.wall('V',9,4.5,9,7);
  }),
  sheet('custom-threshold',600,400,12,8,d=>base(d,18,[161,161,161,255]),{cut:183}),
  sheet('existing-walls',740,510,12,8,d=>{
   for(const [i,u] of plan.entries())if(i<2)d.ink(...u);else d.wall(...u);
   d.f.walls.push(H.wall(G.pt(3.71,0),G.pt(3.71,8)),H.wall(G.pt(0,3.22),G.pt(6.2,3.22)));
  }),
  sheet('notched-floor',690,460,12,8,d=>{
   d.f.outline=[[0,0],[12,0],[12,4.4],[7.2,4.4],[7.2,8],[0,8]].map(([x,y])=>G.pt(x,y));
   d.wall('H',2.3,0,12);d.wall('V',4.5,0,8);d.wall('V',9.5,0,4.4);
   d.ink('V',10,5,7.8);d.ink('H',6,8,11.5);
  }),
  sheet('speckled-empty',540,360,12,8,d=>{
   d.speckles(2800);d.box(1,1,3.5,3.4,1.2);d.paint(5,3,7,4.5);
  }),
  sheet('narrow-openings',780,520,12,8,d=>{
   d.wall('V',8,0,3.8,18);d.wall('V',8,4.08,8,18);
   d.wall('H',2,0,4.61,14);d.wall('H',2,4.92,8,14);
  }),
  sheet('dashed-annotation',720,480,12,8,d=>{
   for(let x=1;x<10;x+=.23)d.ink('H',4.7,x,x+.16,10);
  }),
  sheet('single-guide-pair',720,480,12,8,d=>{
   d.ink('V',1.5,1,7,1.7);d.ink('V',1.69,1,7,1.7);
  }),
  sheet('parallel-rulers',720,480,12,8,d=>{
   for(const x of [1.5,1.67,9,9.17])d.ink('V',x,.5,7.6,2.3);
  }),
  sheet('connected-glass',1200,800,12,8,d=>{
   d.wall('V',3.6,0,8,20);d.wall('V',9.1,0,8,22);
   d.wall('H',2.24,3.6,9.1,5);d.wall('H',4.66,3.6,7.1,5);
  }),
  sheet('blueprint-portrait',630,1260,7,14,d=>{
   for(const [a,q,l,r] of [['H',4,0,7],['H',9,1.7,7],['V',1.7,4,14],['V',5.4,0,4]]){
    d.expect(a,q,l,r);
    for(const off of [-.103,.103])d.ink(a,q+off,l,r,2.6,[50,78,132,255]);
   }
  }),
  sheet('broken-ink',810,540,12,8,d=>{
   d.wall('V',3.54,0,8,14);d.wall('H',4.76,0,12,23);d.wall('V',8,0,4.76,19);
   for(const y of [.6,2.3,6.5])d.paint(3.39,y,3.73,y+.043,white);
   for(const x of [2.1,5.4,9.8])d.paint(x,4.53,x+.068,4.99,white);
   d.speckles(3800);
  }),
  sheet('colored-ink',768,512,12,8,d=>{
   base(d,16,[156,33,64,255]);d.box(.5,.4,3,2.7,10,[151,199,235,255]);d.speckles(1700);
  }),
  sheet('small-thumbnail',117,78,12,8,d=>base(d,14),{manual:true}),
  sheet('dark-furniture',840,560,12,8,d=>{base(d);furnished(d,11)},{manual:true}),
  sheet('double-line',720,480,12,8,d=>{
   for(const [a,q,l,r] of plan){d.expect(a,q,l,r);for(const offset of [-.082,.082])d.ink(a,q+offset,l,r,2.2)}
  },{manual:true}),
  sheet('pale-walls',600,400,12,8,d=>base(d,18,[161,161,161,255]),{manual:true}),
  sheet('interrupted-label',740,490,12,8,d=>{base(d);d.paint(3.34,4.1,4.08,4.64,white)},{manual:true}),
  sheet('oblique-only',600,400,12,8,d=>{
   for(let i=0;i<=400;i++)d.paint(1+i*.02,1+i*.014,1.15+i*.02,1.15+i*.014);
  },{manual:true})
 ];
}
function infer(q,detector=T){
 return detector.propose(q.f,q.rgba,q.W,q.Hpx,q.cut);
}
function segment({a,b}){
 return a.x===b.x?line('V',a.x,Math.min(a.y,b.y),Math.max(a.y,b.y)):line('H',a.y,Math.min(a.x,b.x),Math.max(a.x,b.x));
}
// One-to-one scoring: center offset <= 12 cm, both endpoints within 25 cm,
// and at least 78% 1-D intersection over union. Fragments cannot earn a hit
// just by lying somewhere on a wall; duplicate proposals count as false hits.
function score(q,walls){
 const got=walls.map(segment),targets=q.truth,unmatched=new Set(targets.keys());
 const falseHits=[];
 for(const a of got){
  let best=-1,cost=Infinity;
  for(const j of unmatched){
   const b=targets[j],overlap=Math.min(a.r,b.r)-Math.max(a.l,b.l),span=Math.max(a.r,b.r)-Math.min(a.l,b.l);
   const offset=Math.abs(a.q-b.q),ends=Math.max(Math.abs(a.l-b.l),Math.abs(a.r-b.r));
   if(a.axis!==b.axis||offset>.12||ends>.25||overlap<.78*span)continue;
   if(offset+ends<cost){best=j;cost=offset+ends}
  }
  if(best>=0)unmatched.delete(best);else falseHits.push(a);
 }
 return {tp:targets.length-unmatched.size,fp:falseHits.length,fn:unmatched.size,falseHits,misses:[...unmatched].map(i=>targets[i])};
}

// Additional generated variants use the same nominal plan and a fixed seed.
// Resolution, axis scales, line widths, furniture, erase defects and dust vary.
function* variants(count=64){
 let seed=6257;
 const next=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
 for(let i=0;i<count;i++){
  const W=280+Math.floor(840*next()),Hpx=Math.round(W*(.5+.36*next()));
  const cm=13+12*next(),pen=1.8+3.5*next();
  yield sheet('variant-'+i,W,Hpx,12,8,d=>{
   base(d,cm);
   if(i%4!==0)furnished(d,pen);
   if(i%3!==0){
    const gap=.03+.055*next();
    for(const y of [1.92,5.08])d.paint(3.5,y,3.9,y+gap,white);
    d.paint(2.23,3,2.23+gap,3.4,white);
   }
   d.speckles(Math.floor(W*Hpx*next()*.009),i+3481);
  });
 }
}
// A second family changes the building dimensions, wall junctions, opening
// positions and stroke weights. These cases need not be visually unambiguous.
function* apartments(count=32){
 let seed=214103;
 const next=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
 for(let i=0;i<count;i++){
  const w=10+next()*9,h=7+next()*4.5,scale=22+next()*55;
  const W=Math.round(w*scale),Hpx=Math.round(h*scale),cm=12+13*next();
  const x=w*(.30+next()*.08),y=h*(.44+next()*.13),gap=.65+next()*.40;
  yield sheet('apartment-'+i,W,Hpx,w,h,d=>{
   d.wall('H',y,0,w*.50-gap/2,cm);
   d.wall('H',y,w*.50+gap/2,w,cm);
   d.wall('V',x,0,h,cm);
   d.wall('V',w*(.68+next()*.14),0,y,cm*.68);
   d.wall('V',w*(.66+next()*.21),y,h,cm*.8);
   d.box(.48,.46,2.52,2.66,2+next()*6);
   d.paint(x-.21,h*.3,x+.21,h*.3+.02+next()*.07,white);
   d.speckles(Math.floor(next()*W*Hpx*.007),i+187);
  });
 }
}
function validateProposals(q,got){
 const f=H.clone(q.f);
 assert.ok(got.length<=Math.min(100,H.limits.walls-f.walls.length),q.name);
 for(const w of got){
  assert.ok(w.a.x===w.b.x||w.a.y===w.b.y,q.name);
  assert.equal(w.mat,'brick');assert.equal(w.loss,null);assert.deepEqual(w.gaps,[]);
  assert.ok(w.cm>=6&&w.cm<=40);
  assert.ok(G.canWall(f,w.a,w.b),q.name+' produced a duplicate or exterior wall');
  f.walls.push(w);
 }
 assert.doesNotThrow(()=>H.cleanFloor(f));
}
function blank(){return {n:0,tp:0,fp:0,fn:0}}
function add(total,{tp,fp,fn}){
 total.n++;total.tp+=tp;total.fp+=fp;total.fn+=fn;
}
function report(row){
 const precision=100*row.tp/(row.tp+row.fp),recall=100*row.tp/(row.tp+row.fn);
 return row.n+' 张合成图，参考 '+(row.tp+row.fn)+' 段，匹配 '+row.tp+
  '，漏检 '+row.fn+'，误提 '+row.fp+'，精确率 '+precision.toFixed(1)+'%，召回率 '+recall.toFixed(1)+'%';
}
test('128 reproducible RGBA plans · geometric validity, strict line-level score and timing',t=>{
 const all=blank(),normal=blank(),manual=blank(),varied=blank(),holdout=blank();
 const times=[];
 function check(q,group){
  const original=H.clone(q.f),pixels=Buffer.from(q.rgba);
  const trials=[];let got=null;
  for(let round=0;round<3;round++){
   const start=performance.now(),walls=infer(q);
   trials.push(performance.now()-start);
   if(got)assert.deepEqual(walls,got,q.name+' must be reproducible');
   else got=walls;
  }
  times.push(trials.sort((a,b)=>a-b)[1]);
  assert.deepEqual(q.f,original,q.name+' mutated the source floor');
  assert.ok(pixels.equals(Buffer.from(q.rgba.buffer)),q.name+' mutated the input pixels');
  validateProposals(q,got);
  const result=score(q,got);add(all,result);add(group,result);
  if(group===normal)assert.deepEqual([result.fp,result.fn],[0,0],q.name+' '+JSON.stringify(result));
  if(q.name==='double-line'||q.name==='blueprint-portrait'){
   assert.equal(result.tp,q.truth.length);
   assert.ok(got.every(w=>w.cm>=12&&w.cm<=30));
  }
  if(q.name==='outer-stroke')assert.deepEqual(T.propose(q.f,q.rgba,q.W,q.Hpx),got);
  if(q.name==='oblique-only')assert.equal(got.length,0);
  if(q.name==='pale-walls'){
   assert.equal(got.length,0);
   assert.equal(score(q,infer({...q,cut:183})).tp,q.truth.length);
  }
  if(q.name==='interrupted-label'){
   // Large cutouts are treated like possible openings; do not auto-seal them.
   assert.ok(!got.some(w=>G.project(G.pt(3.7,4.36),w.a,w.b).d<.16));
  }
  if(q.name==='doorways')for(const x of [2.9,8.2,13.97]){
   assert.ok(!got.some(w=>G.project(G.pt(x,4.65),w.a,w.b).d<.25));
  }
  if(q.manual&&(result.fp||result.fn))t.diagnostic(q.name+' · 漏检 '+result.fn+'，误提 '+result.fp);
 }
 for(const q of scenes())check(q,q.manual?manual:normal);
 for(const q of variants())check(q,varied);
 for(const q of apartments())check(q,holdout);
 assert.equal(all.n,128);assert.equal(all.tp+all.fn,767);
 assert.ok(manual.fn<=13&&manual.fp<=12);
 assert.ok(varied.fn<=6&&varied.fp<=12);
 assert.ok(holdout.fn<=6&&holdout.fp<=35);
 times.sort((a,b)=>a-b);
 const median=times[Math.floor(times.length/2)],p95=times[Math.ceil(times.length*.95)-1];
 t.diagnostic('标准图 · '+report(normal));
 t.diagnostic('困难图 · '+report(manual));
 t.diagnostic('分辨率和墨迹变化 · '+report(varied));
 t.diagnostic('另一组户型 · '+report(holdout));
 t.diagnostic('合计 · '+report(all));
 t.diagnostic('仅测 propose，每张取 3 次中位数，单张中位 '+median.toFixed(2)+' ms，P95 '+p95.toFixed(2)+' ms，最大 '+times.at(-1).toFixed(2)+' ms。合成测试不能代表实际照片。');
});
test('proposal cap, remaining wall capacity and existing walls always take precedence',()=>{
 const q=sheet('dense',1600,160,100,10,d=>{
  for(let i=0;i<120;i++)d.wall('V',.6+i*.8,1,8,20);
 });
 const list=infer(q);
 assert.equal(list.length,100);validateProposals(q,list);
 for(let i=0;i<H.limits.walls-1;i++)q.f.walls.push(H.wall(G.pt(.5+i*.5,8.9),G.pt(.5+i*.5,9.8)));
 const last=infer(q);
 assert.equal(last.length,1);validateProposals(q,last);
 q.f.walls.push(last[0]);assert.deepEqual(infer(q),[]);
});
test('one-to-one scoring rejects duplicate, shifted and fragmented lines',()=>{
 const q={truth:[line('H',3,0,8)]};
 const wall=(l,r,y=3)=>H.wall(G.pt(l,y),G.pt(r,y));
 const a=score(q,[wall(0,8),wall(0,8),wall(0,8,3.22)]);
 assert.deepEqual([a.tp,a.fp,a.fn],[1,2,0]);
 const b=score(q,[wall(0,3),wall(3,8)]);
 assert.deepEqual([b.tp,b.fp,b.fn],[0,2,1]);
});


test('相邻门洞之间的短墙需要两侧墙线、交接墙和实际墨迹，保留通道',()=>{
 for(const axis of ['H','V'])for(const cross of [true,false])for(const stub of [true,false]){
  const q=sheet('twin doors',600,600,12,12,d=>{
   d.wall(axis,3.7,.2,2.7,12);d.wall(axis,3.7,5.2,9.8,12);
   if(stub)d.ink(axis,3.7,3.55,4.35,12);
   if(cross)d.wall(axis==='H'?'V':'H',4,.15,4.6,12);
  });
  const walls=infer(q),at=x=>walls.some(w=>G.project(axis==='H'?G.pt(x,3.7):G.pt(3.7,x),w.a,w.b).d<.08);
  assert.equal(at(3.75),cross&&stub);assert.ok(!at(3.1)&&!at(4.8));validateProposals(q,walls);
 }
});
