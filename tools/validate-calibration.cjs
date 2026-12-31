'use strict';
// Paired synthetic controls for a guided measurement walk. The same noise,
// including the first reading, is reused across all conditions in a trial.
const assert=require('node:assert/strict');
const H=require('../src/home.js'),M=require('../src/measure.js');
const repeats=400,seed=715;
let state=seed;
function draw(){
 state=(Math.imul(1664525,state)+1013904223)>>>0;
 return state/4294967296;
}
const noise=()=>Math.round((draw()+draw()+draw()+draw()-2)*3.5);
const s={...H.blank(12,8),enhanced:true};
const direct=()=>({d:4,l:Math.log10(4),wall:0,raw:-60});
const cases=[];
for(const bias of [0,-5])for(const sites of [4,9])for(const readings of [1,3]){
 cases.push({bias,sites,readings,used:0,worse:0,before:0,after:0});
}
for(let trial=0;trial<repeats;trial++){
 const draws=Array.from({length:11},()=>Array.from({length:3},noise));
 for(const row of cases){
  const {bias,sites,readings}=row;
  s.samples=[];
  for(let i=0;i<draws.length;i++){
   // The final two positions are independent in every condition.
   if(i>=sites&&i<9)continue;
   for(const fluctuation of draws[i].slice(0,readings)){
    const db=direct().raw+bias+fluctuation;
    s.samples.push(H.reading(s,0,{x:i+1,y:2},db,{holdout:i>=9}));
   }
  }
  const m=M.fit(s,0,direct);
  assert.equal(m.m,sites);
  assert.equal(m.holdoutCount,2);
  assert.ok(Number.isFinite(m.holdoutBefore)&&Number.isFinite(m.holdoutApplied));
  row.used+=Number(m.use);
  row.worse+=Number(m.holdoutApplied>m.holdoutBefore+.25);
  row.before+=m.holdoutBefore;
  row.after+=m.holdoutApplied;
 }
}
for(const row of cases)for(const key of ['before','after']){
 row[key]=+(row[key]/repeats).toFixed(3);
}
console.log(JSON.stringify({seed,repeats,cases},null,2));
