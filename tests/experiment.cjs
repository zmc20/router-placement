'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../src/home'),G=require('../src/geometry'),C=require('../src/catalog');
const E=require('../src/engine'),S=require('../src/search'),X=require('../src/experiment');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
function freeze(o){
 if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);Object.values(o).forEach(freeze)}
 return o;
}

// Reproducible examples in 模型说明.md. No measurements or fitted correction.
function longPlan(){
 const s=H.blank(18,10),f=s.floors[0];s.threshold=-61;Object.assign(s.aps[0],{x:1,y:1.5});
 for(const x of [6,12])f.walls.push(H.wall(G.pt(x,0),G.pt(x,10),'concrete',[{t:.5,width:1.2,kind:'open'}]));
 f.sockets=[G.pt(1,1.5),G.pt(9,5),G.pt(6.8,5)];return H.validate(s)
}
function doorPlan(){
 const s=H.blank(12,10),f=s.floors[0];Object.assign(s.aps[0],{x:7,y:4});
 f.walls.push(H.wall(G.pt(4.5,0),G.pt(4.5,10),'brick',[{t:.4,width:1.2,kind:'open'}]));
 f.sockets=[G.pt(7,4),G.pt(6,5.5),G.pt(3.7,4)];
 s.targets=[H.target(f.id,5.2,4)];return H.validate(s)
}

test('Area comparison uses percentage points. A tie is not a reversal',()=>{
 const s=longPlan(),result=S.run(s,{sockets:true});
 const {center,rows,reversals,centerReason}=X.compare(freeze(s),freeze(result));
 assert.equal(centerReason,'');assert.equal(reversals,0);
 assert.deepEqual([center[0].x,center[0].y],[9,5]);
 assert.equal(result.ranked[0].aps[0].x,6.8);
 close(rows[0].base,39.63963963963964);close(rows[0].center,55.11875511875511);
 close(rows[0].choice,65.68386568386569);close(rows[0].delta,26.04422604422605);
 close(rows[1].choice,100);close(rows[1].center,100);
 assert.deepEqual(rows.map(r=>r.name),['当前设置','改为 2.4 GHz','改为 6 GHz','木门全开','木门全关','每道内墙 +3 dB']);
});

test('Closing the door reverses both comparisons once. The recommended site is held fixed',()=>{
 const s=doorPlan(),result=S.run(s,{sockets:true,goal:'target'}),v=X.compare(s,result);
 const open=v.rows[0],closed=v.rows.find(r=>r.name==='木门全关');
 assert.equal(v.reversals,1);
 close(open.choice,-32.90595814148807);close(open.center,-34.13682772865162);close(open.base,-34.70039929726367);
 close(closed.choice,open.choice-3);close(closed.base,open.base);close(closed.center,open.center);
 close(closed.delta,-1.2055588442243987);
 const changed=H.clone(s);changed.floors[0].walls[0].gaps[0].kind='door';
 const rerun=S.run(changed,{sockets:true,goal:'target'});
 assert.ok(rerun.ranked[0].score[0]>closed.choice);
 assert.notEqual(rerun.ranked[0].aps[0].x,result.ranked[0].aps[0].x);
 assert.equal(s.floors[0].walls[0].gaps[0].kind,'open');
});

test('Measurements cannot influence any comparison row, even the first one',()=>{
 const s=doorPlan(),raw=E.setup(s),f=s.floors[0];
 for(let i=0;i<7;i++){
  const p=H.target(f.id,2+i,3);
  s.samples.push(H.reading(s,0,p,E.power(raw,s.aps[0],0,p)+6,{demo:true}));
 }
 assert.equal(E.setup(s).models[0].use,true);
 const result=S.run(s,{goal:'target',sockets:true});
 const a=X.compare(s,result),b=X.compare({...s,learn:false,samples:[]},result);
 assert.deepEqual(a,b);
 assert.ok(result.base.score[0]-a.rows[0].base>2);
 assert.deepEqual(X.scenarios(s),X.scenarios({...s,samples:[],learn:false}));
});

function duplex(){
 const s=H.blank(10,8),f=s.floors[0],t=H.floor(10,8,'楼上');
 t.ox=1;t.slabLoss=16;
 s.floors.push(t);
 f.walls=[H.wall(G.pt(5,0),G.pt(5,8),'brick',[{kind:'open',t:.25,width:1.3},{kind:'window',t:.75,width:1}])];
 f.sockets=[G.pt(2,2),G.pt(4.4,5),G.pt(7,3)];
 t.sockets=[G.pt(2.5,4),G.pt(5,4),G.pt(8,3)];
 f.rooms=[{x:0,y:0,w:10,h:8,weight:1,name:'客厅'}];
 t.rooms=[{x:0,y:0,w:10,h:8,weight:3,name:'卧室'}];
 s.aps=[H.ap(f.id,2,2),H.ap(t.id,8,3,'节点','mesh')];
 s.targets=[H.target(f.id,8,2,'书桌',1),H.target(f.id,8,6,'窗边',2),H.target(t.id,2.5,4,'床头',5)];
 return H.validate(s);
}

// Construct the expected worlds separately. Keep the glass window unchanged.
function expected(s,aps){
 const cases=[];
 function row(name,kind,apply=()=>{}){
  const t=H.clone({...s,aps,learn:false,samples:[]});
  apply(t);
  cases.push({name,kind,m:E.stats(t,E.setup(t),t.aps,E.gridFor(s))});
 }
 row('当前设置','base');
 row('改为 2.4 GHz','band',t=>t.band=2.4);
 row('改为 6 GHz','band',t=>t.band=6);
 row('木门全开','doors');
 row('木门全关','doors',t=>t.floors[0].walls[0].gaps[0].kind='door');
 row('全部接网线','wired',t=>t.aps[1].type='wired');
 row('每层楼板 −4 dB','slab',t=>t.floors[1].slabLoss=12);
 row('每层楼板 +4 dB','slab',t=>t.floors[1].slabLoss=20);
 row('每道内墙 +3 dB','walls',t=>t.floors[0].walls[0].loss=12);
 return cases;
}

test('All nine assumptions independently match the raw physical model in the single and triple views',()=>{
 const s=duplex(),result=S.run(s,{goal:'area',sockets:true,crossFloors:true,index:1});
 const a=X.compare(s,result,1);
 assert.deepEqual(X.scenarios(s),expected(s,s.aps));
 for(const [key,aps] of [['base',s.aps],['center',a.center],['choice',result.ranked[1].aps]]){
  expected(s,aps).forEach(({name,m},i)=>{
   assert.equal(a.rows[i].name,name);close(a.rows[i][key],m.coverage);
  });
 }
 assert.throws(()=>X.compare(s,result,99),/方案/);
});

test('Every selected objective is scored without rounding, including a non-leading candidate',()=>{
 const s=duplex(),ctx=E.setup(s);
 for(const goal of ['area','floor','rooms','target','mean','point:2']){
  const result=S.run(s,{goal,sockets:true,index:0,crossFloors:true});
  const v=X.compare(s,result,1),current=v.rows[0];
  const primary=aps=>S.metric(E.stats(s,ctx,aps),goal)[0];
  close(current.base,primary(result.base.aps));close(current.choice,primary(result.ranked[1].aps));
  close(current.center,primary(v.center));close(current.delta,current.choice-current.base);
  assert.equal(v.center[0].floor,result.ranked[1].aps[0].floor);
  assert.deepEqual(v.center[1],s.aps[1]);
 }
});

test('The center assignment can backtrack when the nearest outlet prevents the second placement',()=>{
 const s=H.blank(10,8),f=s.floors[0];
 f.sockets=[G.pt(5,4),G.pt(4.5,4),G.pt(5.5,4)];
 s.aps=[H.ap(f.id,4.5,4),H.ap(f.id,5.5,4)];
 const r=S.run(s,{sockets:true}),v=X.compare(s,r);
 assert.deepEqual(v.center.map(a=>a.x),[4.5,5.5]);
 assert.match(v.centerReason,/重合/);
 v.center.forEach((a,i)=>assert.ok(S.allowed(s,a,v.center,i)));
});

test('A blocked geometric center does not move a fixed device or ignore a forbidden footprint',()=>{
 const s=H.blank(10,8),f=s.floors[0];
 f.zones=[{x:4.6,y:3.5,w:1,h:1}];
 f.items=[C.make('bed',4,4.5,{w:2,h:1})];
 f.walls=[H.wall(G.pt(5,0),G.pt(5,8),'brick')];
 s.aps=[H.ap(f.id,4,4),H.ap(f.id,8,2)];
 s.aps[0].locked=true;s.aps[1].z=2.3;
 const r=S.run(s,{quick:true}),v=X.compare(s,r);
 assert.deepEqual(v.center[0],s.aps[0]);assert.equal(v.center[1].z,2.3);
 assert.ok(S.allowed(s,v.center[1],v.center,1));
 assert.ok(G.dist(v.center[1],G.centroid(f.outline))<1);
 assert.ok(!G.inRect(v.center[1],f.zones[0])&&!G.inRect(v.center[1],f.items[0]));
});

test('A concave outline can have an exterior centroid. Keep its comparison inside',()=>{
 const s=H.blank(10,10),f=s.floors[0];
 f.outline=[[0,0],[10,0],[10,2],[2,2],[2,10],[0,10]].map(([x,y])=>G.pt(x,y));
 s.aps[0].x=1;s.aps[0].y=1;
 assert.ok(!G.inside(f.outline,G.centroid(f.outline)));
 const r=S.run(s,{quick:true}),v=X.compare(s,r);
 assert.ok(S.allowed(s,v.center[0],v.center,0));
 assert.ok(G.dist(v.center[0],G.centroid(f.outline))<2);
});

test('Missing center positions remain explicitly unavailable, while the other comparisons still run',()=>{
 const s=doorPlan(),result=S.run(s,{sockets:true,goal:'target'});
 // Emulate stale placement restrictions without changing the RF environment.
 s.floors[0].sockets=[];
 const v=X.compare(s,result);
 assert.equal(v.center,null);assert.match(v.centerReason,/插座/);
 assert.ok(v.rows.every(r=>r.center===null&&Number.isFinite(r.delta)));
 assert.equal(v.reversals,1);
});

test('Adding an AP keeps all original positions, topology, selected type and assigned storey',()=>{
 const s=duplex();s.aps.length=1;s.aps[0].locked=true;
 const upper=s.floors[1];
 const r=S.extend(s,{floor:upper.id,sockets:true,goal:'target'});
 for(const [i,c] of r.ranked.entries()){
  const v=X.compare(s,r,i),extra=v.center[1];
  assert.equal(v.center.length,2);assert.deepEqual(v.center[0],s.aps[0]);
  assert.equal(extra.type,c.aps[1].type);assert.equal(extra.floor,upper.id);
  assert.equal(extra.x,5);assert.equal(extra.y,4);
  assert.equal(v.rows.some(q=>q.name==='全部接网线'),extra.type==='mesh');
  close(v.rows[0].base,r.base.score[0]);close(v.rows[0].choice,c.score[0]);
 }
});

test('The experiment module runs with browser globals and no DOM',()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const code=['geometry','catalog','home','measure','engine','placement','search','experiment']
  .map(key=>fs.readFileSync(path.join(__dirname,'..','src',key+'.js'),'utf8')).join('\n;\n');
 const count=vm.runInNewContext(code+`
  const s=Home.blank();
  s.floors[0].sockets=[{x:2,y:2}];
  const result=PlanSearch.run(s,{sockets:true});
  Experiment.compare(s,result).rows.length;
 `,{});
 assert.equal(count,3);
});
