'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const H=require('../src/home.js');
const M=require('../src/measure.js');
const RF=require('../src/engine.js');
const K=require('../src/catalog.js');
const G=require('../src/geometry.js');

const {test:check}=require('node:test');
const approx=(actual,expected,e=1e-9)=>assert.ok(Math.abs(actual-expected)<=e,actual+' ≠ '+expected);
function *order(values){
 if(!values.length){yield [];return}
 for(let i=0;i<values.length;i++){
  for(const rest of order(values.slice(0,i).concat(values.slice(i+1))))yield [values[i],...rest];
 }
}
const link=(_a,p)=>({raw:-60,wall:p.y>4?9:0,l:p.x/10});
const fit=(s,fn=link)=>M.fit(s,s.aps[0],fn);
const row=(s,x,y,value,extras={})=>H.reading(s,0,{x,y},value,extras);
function training(){
 const s=H.blank(10,8);
 s.samples=[[1,1],[4,1],[6,1],[9,1],[1,7],[4,7],[6,7],[9,7]].map(([x,y])=>row(s,x,y,-52));
 return s;
}
function building(){
 const s=H.blank(10,8);
 s.floors.push(H.floor(8,6,'二层','f2'));
 s.aps.push(H.ap('f2',4,3,'书房','wired','abc'));
 return s;
}
check('Worker can evaluate without UI, require, geometry or storage',()=>{
 const js=fs.readFileSync(require.resolve('../src/measure.js'),'utf8');
 const model=vm.runInNewContext(js+'\nMeasure.fit(s,s.aps[0],link)',{s:training(),link});
 assert.equal(model.m,8);
 assert.equal(model.use,true);
});
check('No readings, no error figure, no hidden adjustment',()=>{
 const s=H.blank();
 const model=fit(s);
 assert.equal(model.count,0);
 assert.equal(model.before,null);
 assert.equal(model.holdoutAfter,null);
 assert.deepEqual(model.beta,[0,0,0]);
 assert.equal(model.use,false);
 assert.equal(M.correction({},null),0);
 assert.equal(M.correction({wall:100,l:2},[100,0,0]),15);
 assert.equal(M.correction({wall:100,l:2},[0,0,-10]),-15);
 assert.equal(M.correction({wall:100,l:2},[0,0,2]),6);
});
check('Regression A, chain of 25 cm neighbours across all 120 orders',()=>{
 const s=H.blank(10,8);
 const rows=[[1,1,-56],[1.2,1,-56],[1.4,1,-56],[6,1,-49],[8,3,-48]].map(q=>row(s,...q));
 let reference=null,n=0;
 for(const xs of order(rows)){
  const m=fit({...s,samples:xs});
  assert.equal(m.m,3);
  assert.equal(m.count,5);
  assert.equal(m.wide,1);
  approx(m.maxSpan,.4);
  assert.equal(m.eligible,false);
  assert.equal(m.use,false);
  if(!reference)reference=m;
  else assert.deepEqual(m,reference);
  n++;
 }
 assert.equal(n,120);
});
check('25 cm is exclusive, including diagonal and floating-point boundaries',()=>{
 const s=H.blank(),a=row(s,1.1,1.1,-50);
 const cluster=(d,y=0)=>M.groups([a,{...a,x:a.x+d,y:a.y+y}]).length;
 assert.equal(cluster(.249),1);
 assert.equal(cluster(.25),2);
 assert.equal(cluster(.251),2);
 assert.equal(cluster(.15,.2),2);
 assert.equal(cluster(.149,.2),1);
 assert.equal(cluster(-.249),1);
});
check('Isolation by floor, device, band, revision and real/demo',()=>{
 const s=building(),r=row(s,1,1,-56);
 const rows=[r,{...r,floor:'f2'},{...r,ap:'abc'},{...r,band:6},{...r,revision:0},{...r,demo:true}];
 assert.equal(M.groups(rows).length,6);
 const one=fit({...s,samples:rows.slice(0,-1)});
 assert.equal(one.count,3);
 assert.equal(one.stale,1);
 assert.equal(one.m,2);
 assert.equal(fit({...s,samples:rows}).wrongMix,true);
});
check('Stable site labels and vertical overlap prevent split-fold leakage',()=>{
 const s=training();
 s.samples[0].site='A';
 s.samples.push(row(s,2.5,2.5,-60,{site:'A',batch:'二轮',holdout:true}));
 s.samples.push(row(s,4.1,1,-53,{z:2.3,holdout:true}));
 const m=fit(s);
 assert.equal(m.m,6);
 assert.equal(m.wide,1);
 assert.equal(m.holdoutCount,2);
 assert.equal(m.isolated,2);
 assert.equal(m.trainingCount,6);
 assert.equal(m.validation[0].n,1);
 assert.equal(m.validation[0].truth,-60);
 assert.equal(m.validation[0].x,2.5);
});
check('Leave-one-site-out error equals independent refits even with uneven repeats and different conditions',()=>{
 const s=training();
 s.samples.push(row(s,1,1,-67),row(s,1,1,-58));
 s.samples.push(row(s,1,1,-54,{batch:'B'}));
 s.samples.push(row(s,1,1,-60,{batch:'B',z:1.7}));
 const result=fit(s),groups=M.groups(s.samples);
 assert.equal(result.m,8);
 assert.equal(result.trainingCount,12);
 for(const [j,g] of groups.entries()){
  const other=fit({...s,samples:s.samples.filter(r=>!g.records.includes(r))});
  const prediction=link(null,g).raw+M.correction(link(null,g),other.beta);
  approx(result.held[j].pred,prediction);
 }
 const first=result.held[0];
 approx(first.truth,((-52-67-58)/3-54-60)/3);
 approx(first.before,(Math.abs((-52-67-58)/3+60)+6+0)/3);
});
check('A hundred exact repeats do not outweigh neighbouring sites',()=>{
 const s=training();
 s.samples[0].value=-82;
 const first=fit(s);
 s.samples.push(...Array.from({length:100},()=>({...s.samples[0]})));
 const repeated=fit(s);
 assert.equal(repeated.m,8);
 assert.deepEqual(repeated.beta,first.beta);
 approx(first.before,repeated.before);
 approx(first.after,repeated.after);
});
check('Only train data chooses coefficients and eligibility, unseen readings report the error',()=>{
 const s=training();
 const control=fit(s);
 assert.equal(control.eligible,true);
 assert.equal(control.use,true);
 assert.ok(control.after<1);
 const blind=row(s,1,4,-52,{batch:'新批',holdout:true});
 s.samples.push(blind);
 const held=fit(s);
 assert.deepEqual(held.beta,control.beta);
 assert.equal(held.before,8);
 assert.equal(held.holdoutCount,1);
 assert.equal(held.holdoutBefore,8);
 assert.ok(held.holdoutAfter<1);
 assert.equal(held.holdoutApplied,held.holdoutAfter);
 blind.value=-110;
 const bad=fit(s);
 assert.deepEqual(bad.beta,control.beta);
 assert.equal(bad.use,true);
 assert.ok(bad.holdoutAfter>bad.holdoutBefore);
 s.learn=false;
 const disabled=fit(s);
 assert.equal(disabled.eligible,true);
 assert.equal(disabled.use,false);
 assert.equal(disabled.holdoutApplied,disabled.holdoutBefore);
});
check('Training at a reserved point is isolated completely, even if changed and moved to another batch',()=>{
 const s=training();
 const first=s.samples[0];
 const other=fit({...s,samples:s.samples.slice(1)});
 const blind=row(s,1.1,1,-46,{batch:'独立',holdout:true});
 s.samples.push(blind);
 first.value=-120;
 first.batch='早期';
 const actual=fit(s);
 assert.equal(actual.isolated,1);
 assert.equal(actual.holdoutCount,1);
 assert.equal(actual.m,7);
 assert.equal(actual.holdoutBefore,14);
 assert.deepEqual(actual.held,other.held);
 assert.deepEqual(actual.beta,other.beta);
});
check('Calibration gate, too few locations, unchanged model and deliberately noisy samples',()=>{
 const s=training();
 s.samples.splice(3);
 s.samples.push(row(s,8,2,-70,{holdout:true}));
 let r=fit(s);
 assert.equal(r.eligible,false);
 assert.equal(r.holdoutAfter,null);
 assert.equal(r.holdoutApplied,10);
 assert.equal(r.validation[0].pred,-60);
 const good=training();
 good.samples.forEach(r=>{r.value=-60});
 r=fit(good);
 assert.equal(r.eligible,false);
 assert.equal(r.before,0);
 assert.equal(r.after,0);
 good.samples.forEach((r,i)=>{r.value=i%2?-45:-75});
 assert.equal(fit(good).eligible,false);
});
check('Independent AP and band fits, original transmitter state survives moves and undo',()=>{
 const s=building();
 s.samples=training().samples;
 const base=RF.setup(s).models[0];
 s.aps[0].x=2;
 s.aps[0].z=2.1;
 s.aps[0].power=22;
 s.samples.push(H.reading(s,1,{x:1,y:1},-20),row(s,3,4,-80,{band:2.4}));
 let ctx=RF.setup(s),m=ctx.models[0];
 assert.equal(m.m,8);
 assert.equal(ctx.models[1].m,1);
 assert.equal(m.shifted,true);
 assert.deepEqual(base.beta,m.beta);
 assert.equal(RF.setup({...s,band:2.4}).models[0].m,1);
 s.revision++;
 m=RF.setup(s).models[0];
 assert.equal(m.m,0);
 assert.equal(m.stale,8);
 assert.equal(m.use,false);
 assert.deepEqual(M.batches(s,0),[]);
 s.revision--;
 assert.deepEqual(RF.setup(s).models[0].beta,base.beta);
});
check('Actual RF engine with known offset in two storeys, training and separate verification',()=>{
 const s=building();
 s.floors[0].walls.push(H.wall({x:3,y:0},{x:3,y:8}));
 const ctx=RF.setup(s);
 const observed=[['floor-1',1,1],['floor-1',4,1],['floor-1',8,1],['floor-1',2,6],
  ['f2',1,1],['f2',2,3],['f2',7,3],['f2',5,5],['f2',6,2],['floor-1',9,4]];
 for(const [i,[floor,x,y]] of observed.entries()){
  const p={floor,x,y,z:1.3};
  const raw=RF.power(ctx,s.aps[0],0,p);
  s.samples.push(H.reading(s,0,p,raw+6,{holdout:i>=8}));
 }
 const fitted=RF.setup(H.validate(s)),m=fitted.models[0];
 assert.ok(m.use);
 approx(m.holdoutBefore,6);
 assert.ok(m.holdoutAfter<1);
 assert.equal(m.holdoutCount,2);
 const p=s.samples.at(-1);
 const detail=RF.power(fitted,s.aps[0],0,p,true);
 assert.ok(detail.adjust>4&&detail.adjust<8);
 approx(detail.raw+detail.adjust,detail.value);
});

check('Regression B, explicitly selected baselines survive all six import orders',()=>{
 const s=H.blank(10,8);
 const rows=[[2,-70,'A'],[7,-55,'B'],[8,-61,'C']].map(([x,value,batch])=>{
  s.aps[0].x=x;
  return row(s,1,2,value,{batch});
 });
 let n=0;
 for(const records of order(rows)){
  s.samples=records;
  assert.deepEqual(M.batches(s,0),['A','B','C']);
  assert.equal(M.paired(s,0,'A','C').delta,9);
  assert.equal(M.paired(s,0,'B','C').delta,-6);
  assert.equal(M.paired(s,0,'C','A').delta,-9);
  assert.equal(M.paired(s,0,'C','C').delta,null);
  assert.equal(M.paired(s,0,undefined,'C').delta,null);
  assert.equal(M.paired(s,0,'A','C').uncertain,true);
  n++;
 }
 assert.equal(n,6);
});
check('Pairing pools repeat measurements using equal site weights, accounts for spread and missed sites',()=>{
 const s=H.blank();
 for(const [x,batch,values] of [[2,'A',[-72,-68]],[2,'B',[-63,-61]],[6,'A',[-66,-66,-66]],
   [6,'B',[-64,-64,-64,-64,-64]],[8,'B',[-90]]]){
  for(const value of values)s.samples.push(row(s,x,3,value,{batch}));
 }
 const p=M.paired(s,0,'A','B');
 assert.equal(p.pairs.length,2);
 assert.equal(p.missing,1);
 assert.equal(p.delta,5);
 assert.equal(p.spread,1.5);
 assert.equal(p.uncertain,false);
 assert.equal(p.pairs[0].spread,3);
 assert.equal(p.pairs[0].nBefore,2);
 assert.equal(p.pairs[1].nAfter,5);
 assert.equal(p.passBefore,1);
 assert.equal(p.passAfter,2);
 assert.equal(p.weakestBefore,-70);
 assert.equal(p.weakestAfter,-64);
 assert.deepEqual(M.paired({...s,samples:s.samples.slice().reverse()},0,'A','B'),p);
 s.samples=[row(s,1,1,-68,{batch:'A'}),row(s,1,1,-72,{batch:'A'}),
  row(s,1,1,-65,{batch:'B'}),row(s,1,1,-73,{batch:'B'})];
 const noisy=M.paired(s,0,'A','B');
 assert.equal(noisy.delta,1);
 assert.equal(noisy.spread,6);
 assert.equal(noisy.uncertain,true);
});
check('Pairing rejects mixed transmitter settings, ambiguous locations, historical, demo or unmatched records',()=>{
 const s=building();
 const a=row(s,1,2,-72,{batch:'A',site:'书桌'});
 const b=row(s,1,2,-60,{batch:'B',site:'书桌'});
 const compare=(...xs)=>M.paired({...s,samples:xs},0,'A','B');
 assert.equal(compare(a,b).delta,12);
 for(const change of [{floor:'f2'},{ap:'abc'},{band:2.4},{revision:0},{demo:true},{x:1.25},
   {x:1.249,z:1.3},{z:1.35},{site:'窗台'},{x:5}]){
  assert.equal(compare(a,{...b,...change}).delta,null,JSON.stringify(change));
 }
 assert.equal(compare(a,b,{...b,tx:{...b.tx,x:2}}).delta,null);
 assert.equal(compare(a,b,{...b,tx:{...b.tx,power:22}}).delta,null);
 assert.equal(compare(a,b,{...b,tx:{...b.tx,angle:180}}).delta,12);
 assert.equal(compare(a,b,{...b,x:1.3}).ambiguous,1);
 assert.equal(compare(a,{...b,x:1.1,z:1.2}).delta,12);
});
check('Regression C, discard nine demos before counting imported real rows',()=>{
 const s=H.blank();
 const demos=Array.from({length:9},()=>row(s,1,1,-70,{demo:true}));
 s.samples=demos;
 for(const size of [172,180,500]){
  const file=M.template()+'1,2,-60,5,1\r\n'.repeat(size);
  const p=M.importCSV(s,file);
  assert.equal(p.samples.length,size);
  assert.equal(p.added,size);
  assert.equal(p.removed,9);
  assert.equal(p.kept,0);
  assert.equal(p.records.length,size);
  assert.ok(p.warnings.some(w=>w.includes('9')));
  assert.equal(p.samples.some(x=>x.demo),false);
  assert.equal(s.samples,demos);
 }
 assert.throws(()=>M.importCSV(s,'1,2,-60\n'.repeat(501)),/500/);
 assert.equal(s.samples.length,9);
 s.samples=demos.map(r=>({...r,demo:false}));
 assert.equal(M.importCSV(s,'1,2,-60\n'.repeat(491)).samples.length,500);
 assert.throws(()=>M.importCSV(s,'1,2,-60\n'.repeat(492)),/500/);
 assert.throws(()=>M.merge(s,demos),/真实/);
 assert.throws(()=>M.merge(s,[demos[0],s.samples[0]]),/混合/);
 assert.equal(s.samples.length,9);
});
check('A full project of 500 readings still yields finite error and one prediction per location',()=>{
 const s=H.blank(20,15);
 for(let n=0;n<500;n++)s.samples.push(row(s,.5+n%25*.75,.5+Math.floor(n/25)*.65,-52));
 const r=fit(s);
 assert.equal(r.m,500);
 assert.equal(r.held.length,500);
 assert.equal(r.use,true);
 assert.ok(Number.isFinite(r.after));
 const p=M.importCSV({...s,samples:[]},M.csv(s));
 assert.deepEqual(p.records,s.samples);
});
check('CSV old short forms, selected floor and AP, default and specified bands',()=>{
 const s=building();
 const opt={index:1,floor:'floor-1',batch:'手测',holdout:true};
 const rows=M.parse(s,'\uFEFFx_m,y_m,rssi_dbm\r\n"0.9"，2，-65\n\n2；3；-66'.replaceAll('；',';'),opt);
 assert.equal(rows.length,2);
 assert.equal(rows[0].ap,'abc');
 assert.equal(rows[0].floor,'floor-1');
 assert.equal(rows[0].tx.floor,'f2');
 assert.equal(rows[0].batch,'手测');
 assert.equal(rows[0].holdout,true);
 assert.equal(rows[0].band,5);
 assert.equal(M.parse(s,'1\t2\t-65\t6',1)[0].band,6);
 assert.equal(M.parse(s,'1,2,-65,5,2')[0].ap,'abc');
 const planned=M.importCSV(s,'x,y,rssi,band,ap\n1,2,-65,2.4,2');
 assert.ok(planned.warnings.some(w=>w.includes('其他频段')));
 assert.equal(planned.records[0].band,2.4);
 assert.equal(M.parse(s,'1,2,-60\n1,2,-60')[0].value,-60);
 assert.equal(M.parse(s,'1,2,-60\n1,2,-60').length,2);
});
check('CSV old 11-column settings, demo flag, explicit legacy trust',()=>{
 const s=building();
 const old=M.header.split(',').slice(0,11).join(',')+'\n1,2,-62,5,1,3.5,4,21,-60,90,1';
 const plan=M.importCSV(s,old,{floor:'f2'});
 const [r]=plan.records;
 assert.equal(r.revision,0);
 assert.equal(r.batch,'旧版记录');
 assert.equal(r.floor,'f2');
 assert.equal(r.tx.floor,'f2');
 assert.equal(r.tx.x,3.5);
 assert.equal(r.tx.power,21);
 assert.equal(r.tx.angle,-60);
 assert.equal(r.tx.beam,90);
 assert.equal(r.demo,true);
 assert.equal(fit({...s,samples:[r]}).stale,1);
 const p=M.importCSV(s,old,{floor:'f2',trustLegacy:true});
 assert.equal(p.records[0].revision,1);
 assert.equal(fit({...s,samples:p.records}).simulated,true);
 assert.deepEqual(M.batches({...s,samples:p.samples},0),[]);
 assert.equal(M.parse(s,'1,2,-62,5,1,3.5,4,21,-60,90,0')[0].demo,false);
});
check('Full CSV preserves Unicode, internal quotes, punctuation, safe formulas and stable IDs across AP reorder',()=>{
 const s=building();
 s.floors[1].id='@楼层，二';
 s.aps[1].floor=s.floors[1].id;
 s.aps[1].id='=书房,"机"';
 s.aps.push(H.ap('floor-1',2,6,'阳台','wired','001'));
 const sites=["'名称",'=1+1','－2','＠测试','+测试','-测试','@foo','＝1','＋号',"''",'a,b','a;b','a，b','a"b',''];
 for(const [i,site] of sites.entries()){
  const r=H.reading(s,1,{x:1.5,y:2,z:1.26},-72+i,{site,batch:'=测,试"批"；a;b，丙',holdout:!!(i%2)});
  s.samples.push(r);
 }
 s.samples.push(H.reading(s,2,{x:2,y:2,z:1.23,floor:s.floors[1].id},-58.4,{batch:'第二批',band:6,revision:0}));
 const valid=H.validate(s),file=M.csv(valid);
 assert.ok(file.startsWith('\uFEFF'+M.header));
 assert.ok(file.includes('"\'=书房,""机"""'));
 assert.ok(file.includes('"\'@楼层，二"'));
 assert.ok(file.includes('"\'=1+1"'));
 assert.ok(!file.includes('"=1+1"'));
 const target={...valid,samples:[],aps:[valid.aps[0],valid.aps[2],valid.aps[1]]};
 const result=M.importCSV(target,file,{batch:'忽略',holdout:true,index:0,floor:'floor-1'});
 assert.deepEqual(result.samples,valid.samples);
 assert.ok(result.warnings.some(w=>w.includes('顺序')));
 const restored=H.validate({...target,samples:result.samples});
 assert.deepEqual(M.parse({...valid,samples:[]},M.csv(restored)),s.samples);
 assert.throws(()=>M.importCSV({...target,aps:[target.aps[0]]},file),/找不到原设备/);
});
check('CSV layout stamp ignores AP moves and annotations but detects geometry, obstacles and future revisions',()=>{
 const s=training();
 const file=M.csv(s),target=H.clone(s);
 target.samples=[];
 target.aps[0].x=6;
 target.floors[0].name='楼层更名';
 target.floors[0].rooms.push({x:1,y:1,w:3,h:2,name:'书房',weight:3});
 assert.deepEqual(M.parse(target,file),s.samples);
 const altered=H.clone(target);
 altered.floors[0].walls.push(H.wall({x:3,y:0},{x:3,y:8}));
 const plan=M.importCSV(altered,file);
 assert.equal(plan.records.every(q=>q.revision===0),true);
 assert.ok(plan.warnings.some(t=>t.includes('历史')));
 assert.equal(fit({...altered,samples:plan.records}).stale,8);
 const items=H.clone(target);
 items.floors[0].items.push(K.make(Object.keys(K.items)[0],1,2,{w:1,h:1}));
 assert.notEqual(M.layoutKey(items),M.layoutKey(target));
 assert.equal(M.parse(items,file)[0].revision,0);
 target.revision=2;
 assert.equal(M.parse(target,file)[0].revision,1);
 const future=M.csv({...s,revision:3,samples:s.samples.map(r=>({...r,revision:3}))});
 assert.equal(M.parse(target,future)[0].revision,0);
});

check('Warn before accidentally duplicating a file or mixing AP settings in a batch',()=>{
 const s=training(),csv=M.csv(s);
 const copy=M.importCSV(s,csv);
 assert.ok(copy.warnings.some(w=>w.includes('再次追加')));
 assert.equal(copy.samples.length,2*s.samples.length);
 const twice=M.importCSV(s,'1,1,-52\n1,1,-52');
 assert.equal(twice.warnings.some(w=>w.includes('再次追加')),false);
 s.aps[0].x=1;
 const current=row(s,3,3,-60);
 const mixed=M.merge(s,[current]);
 assert.ok(mixed.warnings.some(w=>w.includes('拆分批次')));
 const separate=M.merge(s,[{...current,batch:'第二批'}]);
 assert.deepEqual(separate.warnings,[]);
});
check('CSV errors point to the physical line and never partially commit',()=>{
 const s=training(),untouched=H.clone(s);
 for(const input of ['1,,2','1,2,-3','1,2,-121','2,2,-Infinity','1,2,-1e999','1,2,=3-70','0x1,1,-56','1,2,-67,4','1,2,-60,5,0','1,2,-60,5,1.5','12,2,-60','1,"2,-60','1,"2"o,-60',
  '1,1,-56,5,1,2,2,18,60,80,0','1,1,-56,5,1,2,2,18,60,90,2','1,1,-56,5,1,2,2,18,60,90,','1,1,-56,5,1,2,2,18,60,90,0,3']){
  assert.throws(()=>M.importCSV(s,'\n1,2,-56\n\n'+input+'\n1,2,-55'),/第 4 行/,input);
 }
 assert.throws(()=>M.importCSV(s,'x_m,y_m,rssi_dbm\n1,2,-56,5'),/列数/);
 assert.throws(()=>M.importCSV(s,'x_m,rssi_dbm,y_m\n1,2,-56'),/列名/);
 assert.throws(()=>M.importCSV(s,'1,2,-67',{floor:'missing'}),/楼层不存在/);
 assert.throws(()=>M.importCSV(s,M.template()),/没有/);
 assert.throws(()=>M.importCSV(s,' '.repeat(1048577)),/1 MB/);
 assert.deepEqual(s,untouched);
});
check('Next-point recommendations avoid walls, occupied positions and known readings, and respect chosen floor',()=>{
 const s=building(),f=s.floors[0];
 f.walls.push(H.wall({x:2,y:0},{x:2,y:8}));
 f.items.push(K.make(Object.keys(K.items)[0],3,1,{w:1,h:1,height:2,block:true}));
 f.rooms.push({x:6,y:1,w:3,h:3,name:'优先区',weight:5});
 s.samples.push(row(s,1,1,-72));
 const points=[[1,1],[1.2,1],[2,3],[3.5,1.5],[5,4],[.1,7.8],[15,1]].map(([x,y])=>({x,y,floor:f.id}));
 assert.equal(M.suggest(s,0,points,()=>-67),null);
 const opts=points.concat([{x:8,y:2,floor:f.id},{x:8,y:6,floor:f.id},{x:1,y:3,floor:'f2'}]);
 const score=q=>q.y===6?-30:-67;
 const chosen=M.suggest(s,0,opts,score,f.id);
 assert.equal(chosen.x,8);
 assert.equal(chosen.y,2);
 assert.equal(chosen.z,s.rx);
 assert.equal(chosen.db,-67);
 assert.equal(M.suggest(s,0,opts,score,'f2').floor,'f2');
 s.samples[0].value=-23;
 assert.deepEqual(M.suggest(s,0,opts.reverse(),score,f.id),chosen);
 const ctx=RF.setup(s),grid=RF.gridFor(s,900);
 const point=M.suggest(s,0,grid,p=>RF.power(ctx,s.aps[0],0,p),f.id);
 assert.ok(point&&G.freePosition(f,point,.3));
 assert.ok(point.db<0);
});
check('Deterministic practice data across every preset, device and band',()=>{
 const L=require('../src/layout.js');
 for(const {key} of L.presets){
  const model=L.preset(key);
  for(const band of [2.4,5,6]){
   const s={...model,band},ctx=RF.setup(s),grid=RF.gridFor(s,900);
   for(const [i,ap] of s.aps.entries()){
    const fn=p=>RF.power(ctx,ap,i,p);
    const rows=M.practice(s,i,grid,fn);
    assert.equal(rows.length,12,key);
    assert.deepEqual(M.practice(s,i,grid.slice().reverse(),fn),rows);
    assert.equal(new Set(rows.map(r=>r.floor)).size,s.floors.length);
    assert.ok(rows.every(r=>r.demo&&r.ap===ap.id&&r.band===band));
    const plan=M.merge(s,rows);
    const demo={...s,samples:plan.samples},m=RF.setup(demo).models[i];
    assert.equal(m.simulated,true);
    assert.equal(m.m,9);
    assert.equal(m.holdoutCount,3);
    assert.ok(m.holdoutAfter<m.holdoutBefore);
    assert.ok(m.use);
    assert.equal(s.samples.length,0);
    assert.deepEqual(M.batches(demo,i),[]);
    assert.deepEqual(M.parse(s,M.csv(demo)),demo.samples);
   }
  }
 }
});
check('Practice data cannot affect or overwrite real readings, insufficient locations refuse cleanly',()=>{
 const s=training(),atStart=H.clone(s);
 assert.throws(()=>M.practice(s,0,[],()=>-60),/真实/);
 assert.deepEqual(s,atStart);
 const blank=H.blank();
 assert.throws(()=>M.practice(blank,0,[],()=>-60),/不足/);
 const points=[{x:1,y:1},{x:2,y:2},{x:3,y:1},{x:4,y:2}];
 const rows=M.practice(blank,0,points,()=>-60);
 assert.equal(rows.length,4);
 assert.ok(rows.every(r=>r.demo&&!r.holdout));
 assert.throws(()=>M.importCSV(blank,'1,2,-70\n1,2,-70,5,1,2,3,18,0,90,1'),/第 2 行.*混合/);
});
