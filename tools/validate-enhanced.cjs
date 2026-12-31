'use strict';
// Offline sensitivity check with perturbations distinct from the eight used by
// the optimiser. Evaluate both sets of coordinates on the *same* radio model.
const assert=require('node:assert/strict');
const H=require('../src/home'),L=require('../src/layout'),S=require('../src/search');
const RF=require('../src/engine'),G=require('../src/geometry');

function compare(key,band){
 const s=H.validate({...L.preset(key),band,enhanced:true});
 const classic=S.run({...s,enhanced:false}),enhanced=S.run(s);
 const ctx=RF.setup(s),score=RF.scorer(s,ctx,RF.gridFor(s),96);
 const plans=[classic,enhanced].map(r=>{
  const aps=r.ranked[0].aps,original=score(aps).coverage;
  const support=aps.map((a,i)=>S.review(s,a,aps,i).support);
  for(const i of r.indices)assert.ok(S.allowed(s,aps[i],aps,i));
  assert.ok(Number.isFinite(original));
  return {aps,support,original,low:original,values:[]};
 });
 assert.deepEqual(classic.indices,enhanced.indices);
 for(const i of enhanced.indices)for(const radius of [.15,.30])for(let k=0;k<16;k++){
  const angle=(k+.5)*Math.PI/8;
  const trials=plans.map(({aps,support})=>{
   const a=aps[i],q={...a,x:a.x+radius*Math.cos(angle),y:a.y+radius*Math.sin(angle)};
   const info=S.review(s,q,aps,i);
   if(info.blocked||support[i]&&!info.support)return null;
   const moved=aps.slice();moved[i]=q;
   return moved;
  });
  // Compare only directions both positions can physically accommodate.
  if(trials.some(q=>!q))continue;
  plans.forEach((p,j)=>{
   const value=score(trials[j]).coverage;
   assert.ok(Number.isFinite(value));
   p.values.push(value);
   p.low=Math.min(p.low,value);
  });
 }
 const [a,b]=plans,round=x=>+x.toFixed(3);
 const changed=a.aps.some((q,i)=>q.floor!==b.aps[i].floor||G.dist(q,b.aps[i])>.001);
 return {key,band,changed,count:a.values.length,classic:round(a.original),enhanced:round(b.original),
  classicMin:round(a.low),enhancedMin:round(b.low),difference:a.values.length?round(b.low-a.low):null};
}
const rows=L.presets.flatMap(p=>G.bands.map(b=>compare(p.key,b)));
const tested=rows.filter(r=>r.count>0);
const improved=tested.filter(r=>r.difference>.05).length,declined=tested.filter(r=>r.difference<-.05).length;
console.log(JSON.stringify({cases:rows.length,comparable:tested.length,improved,declined,
 tied:tested.length-improved-declined,changed:tested.filter(r=>r.changed).length,rows},null,2));
