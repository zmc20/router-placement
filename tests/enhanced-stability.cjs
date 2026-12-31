'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const H=require('../src/home'),RF=require('../src/engine'),S=require('../src/search'),K=require('../src/catalog');
const I=require('../src/insights'),G=require('../src/geometry');

function room(){
 const s=H.blank(12,8),f=s.floors[0];
 s.threshold=-53;s.aps[0].x=2;
 f.items.push(K.make('clutter',5,3,{w:1.5,h:2,height:2.1,loss:18}));
 return H.validate({...s,enhanced:true});
}
const sites=(s,coords)=>coords.map(([x,y])=>({x,y,floor:s.floors[0].id}));
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);

test('A small nominal reduction can improve the eight-direction minimum without distorting coverage',()=>{
 const s=room(),opt={sites:sites(s,[[6.5,2],[11,1]])};
 const before=H.clone(s);
 const basic=S.run({...s,enhanced:false},opt),r=S.run(s,opt);
 const [winner,rawLeader]=r.ranked,standard=basic.ranked[0];
 assert.equal(standard.stability,undefined);
 assert.equal(standard.aps[0].x,6.5);
 assert.equal(winner.aps[0].x,11);
 assert.equal(winner.stability.txCount,8);
 assert.equal(winner.stability.rxCount,0);
 assert.ok(winner.score[0]<standard.score[0]&&winner.preference>rawLeader.preference);
 assert.ok(winner.sensitivity.low>standard.sensitivity.low+2);
 assert.match(I.stabilitySummary(r,0),/方案 2/);
 assert.deepEqual(rawLeader.aps,standard.aps);
 assert.deepEqual(rawLeader.score,standard.score);
 approx(winner.score[0],RF.stats(s,RF.setup(s),winner.aps).coverage);
 assert.deepEqual(S.run(s,opt),r);
 assert.deepEqual(before,s);
});

test('Short moves around a receiver behind a screen can change point, mean and weakest-point rankings',()=>{
 const s=room(),f=s.floors[0];
 Object.assign(f.items[0],{x:8.3,y:3.9,w:.4,h:1.15});
 s.targets=[H.target(f.id,9.5,4)];
 for(const goal of ['point:0','target','mean']){
  const opt={goal,sites:sites(s,[[7,3.375],[7,2.125]]),placement:'signal'};
  const basic=S.run({...s,enhanced:false},opt),r=S.run(s,opt);
  const [winner,risky]=r.ranked;
  assert.equal(basic.ranked[0].aps[0].y,3.375);
  assert.equal(winner.aps[0].y,2.125);
  assert.equal(winner.stability.rxCount,8);
  assert.ok(risky.stability.rxLoss>8&&risky.stability.txLoss<1);
  assert.equal(risky.stability.loss,3);
  assert.ok(winner.stability.rxLoss<1);
  assert.match(I.stabilitySummary(r,0),/常用点/);
 }
});

test('Receiver neighbours preserve floor and height and do not leak into a room across a wall',()=>{
 const s=room(),f=s.floors[0],p=H.target(f.id,3.9,4,'桌子',1,1.65);
 f.walls=[H.wall({x:4,y:0},{x:4,y:8})];
 const around=S.neighbours(f,p);
 assert.ok(around.length>0&&around.length<8);
 for(const q of around){
  assert.ok(q.x<4&&q.floor===f.id&&q.z===p.z);
  approx(G.dist(q,p),.25);
 }
});

test('A constrained location does not get a free stability guarantee when trial moves are blocked',()=>{
 const s=room(),f=s.floors[0];
 for(const q of S.neighbours(f,s.aps[0]))f.zones.push({x:q.x-.06,y:q.y-.06,w:.12,h:.12,name:'预留'});
 const r=S.run(s,{sites:sites(s,[[2,4]])}),c=r.ranked[0];
 assert.equal(c.stability.txCount,0);
 assert.equal(c.stability.txTotal,8);
 assert.ok(c.stability.loss>0);
 assert.match(I.stabilitySummary(r,0),/没有/);
 assert.equal(c.stability.loss,r.base.stability.loss);
});

test('A narrow TV cabinet tests shorter steps only where the device still fits',()=>{
 const s=room(),f=s.floors[0];
 f.items=[{...K.make('tv',2,2,{w:1.7,h:.4,block:false}),screenRatio:.74}];
 Object.assign(s.aps[0],{x:2.111,y:2.2});
 assert.ok(S.review(s,s.aps[0]).support);
 assert.ok(S.review(s,{...s.aps[0],x:2.11}).support);
 assert.ok(!S.review(s,{...s.aps[0],x:2.1111}).support);
 const r=S.run(s,{sites:sites(s,[[2.111,2.2]])}),q=r.ranked[0];
 assert.equal(q.stability.txCount,2);
 assert.equal(q.sensitivity.maxStep,.025);
 assert.equal(q.sensitivity.minStep,.025);
 assert.match(I.stabilitySummary(r,0),/2.5 厘米/);
 assert.doesNotMatch(I.toleranceNote(q),/25 cm/);
 assert.ok(q.stability.loss>0);
});

test('Locked devices, outlet restrictions, retained original and added nodes use consistent costs',()=>{
 const s=room(),f=s.floors[0];
 s.aps.push(H.ap(f.id,9,5,'固定设备','wired','fixed'));
 s.aps[1].locked=true;
 f.sockets=sites(s,[[2,4],[5,1],[11,1],[1,6],[5.5,4]]).map((p,i)=>({...p,name:'插座'+i}));
 const before=H.clone(s);
 for(const fn of [S.run,S.extend,S.decide]){
  const r=fn(s,{sockets:true});
  for(const q of r.ranked){
   const j=q.aps.length>2?2:0;
   assert.deepEqual(q.aps[1],s.aps[1]);
   assert.ok(S.allowed(s,q.aps[j],q.aps,j));
   assert.ok(f.sockets.some(p=>G.dist(q.aps[j],p)<1e-7));
   assert.equal(q.stability.txTotal,8);
   approx(q.preference,q.score[0]-q.penalty*3-q.stability.loss);
   approx(q.score[0],RF.stats(s,RF.setup(s),q.aps).coverage);
  }
 }
 assert.deepEqual(before,s);
});
