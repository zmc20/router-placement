'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/layout'),P=require('../src/placement');

test('小户型补位时初始设备和插座也让出门前通道',()=>{
 for(const options of [
  {area:18.4,apCount:5,bedrooms:0,halls:2,baths:0},
  {area:11.7,apCount:4,bedrooms:1,halls:1,baths:2}
 ]){
  const s=L.make({...options,wall:'concrete'});
  assert.equal(s.aps.length,options.apCount);
  const f=s.floors[0],check=P.prepare(f);
  for(const p of [...f.sockets,...s.aps])assert.equal(check(p).blocked,'');
 }
});
