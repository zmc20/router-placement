'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../src/geometry'),H=require('../src/home'),C=require('../src/catalog');
const L=require('../src/layout'),A=require('../src/fixture-art'),S=require('../src/search'),E=require('../src/engine');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' differs from '+b);
const overlap=(a,b)=>a.x+a.w>b.x+1e-7&&b.x+b.w>a.x+1e-7&&a.y+a.h>b.y+1e-7&&b.y+b.h>a.y+1e-7;
// Independent swing envelope for the generated axis-aligned walls.
function swing(w,g){
 const d=G.dist(w.a,w.b),q=G.mix(w.a,w.b,g.t);
 const ux=(w.b.x-w.a.x)/d,uy=(w.b.y-w.a.y)/d,r=g.width/2;
 return {x:q.x-r*Math.abs(ux)-g.width*Math.max(0,uy),y:q.y-r*Math.abs(uy)+g.width*Math.min(0,ux),w:g.width,h:g.width};
}
function verify(s,variable=false){
 assert.equal(s.aps[0].type,'wired');
 assert.equal(s.samples.length,0);
 for(const [j,a] of s.aps.entries()){
  assert.ok(S.allowed(s,a,s.aps,j),'An initial device must also be valid for the optimizer.');
  assert.ok(H.floorOf(s,a.floor).sockets.some(p=>G.dist(p,a)<1e-6));
 }
 let firstStair=null;
 for(const f of s.floors){
  const doors=f.walls.flatMap(w=>w.gaps.map(g=>swing(w,g)));
  const targets=s.targets.filter(t=>t.floor===f.id);
  assert.ok(targets.length&&f.sockets.length&&f.rooms.length);
  for(const q of [...f.sockets,...targets]){
   assert.ok(G.freePosition(f,q,.2),'clear of walls');
   assert.ok(!doors.some(b=>G.inRect(q,b)),'clear of door swings');
   assert.ok(!f.items.some(b=>(q.z?b.height>=q.z:b.block)&&G.inRect(q,b)),'clear of obstacles');
  }
  for(const list of [f.items,f.rooms])for(const [j,r] of list.entries()){
   assert.ok(G.inBox(f.outline,r),'complete rectangle inside outline');
   assert.ok(!list.slice(j+1).some(v=>overlap(v,r)),'disjoint rectangles');
  }
  for(const r of f.items){
   assert.ok(!doors.some(d=>overlap(d,r)),'door opens without crossing furniture');
   const vertices=G.rectPoly(r);
   assert.ok(!f.walls.some(w=>vertices.some((p,i)=>G.intersects(w.a,w.b,p,vertices[(i+1)%4]))),'wall crosses fixture');
  }
  const stairs=f.items.filter(q=>q.kind==='stairs');
  assert.equal(stairs.length,Number(s.floors.length>1));
  if(stairs.length){
   const {x,y,w,h,angle}=stairs[0];
   if(firstStair&&!variable)assert.deepEqual({x,y,w,h,angle},firstStair);
   else firstStair={x,y,w,h,angle};
  }
 }
}
test('catalog dimensions, rotations, materials and independent placement masks',()=>{
 const kinds=Object.keys(C.items);
 assert.ok(kinds.length>=38);
 assert.deepEqual(Array.from(new Set(Object.values(C.items).map(v=>v.group))),C.groups);
 for(const kind of kinds){
  const info=C.items[kind];
  assert.equal(info.loss.length,3);
  assert.ok(info.w>0&&info.h>0&&info.height>0);
  for(const angle of [0,90,180,270]){
   const a=C.make(kind,3,4,{angle});
   assert.equal(a.w,angle%180?info.h:info.w);assert.equal(a.h,angle%180?info.w:info.h);
   assert.equal(a.kind,kind);assert.equal(a.angle,angle);assert.equal(a.block,info.block);
   assert.deepEqual(G.bands.map(b=>C.loss(a,b)),info.loss);
   assert.ok(info.loss.every(n=>Number.isFinite(n)&&n>=0));
  }
 }
 const metal=C.make('metal',2,1,{angle:90,w:.4,h:.9,loss:0,block:false});
 assert.equal(metal.w,.4);assert.equal(metal.h,.9);assert.equal(C.loss(metal,6),0);assert.equal(metal.block,false);
 assert.ok(C.items.metal.block&&C.items.metal.loss[1]>0);
 assert.equal(C.loss(C.make('stairs',0,0,{loss:20}),5),0);
 assert.ok(C.items.bed.block&&!C.items.desk.block);
 assert.equal(C.loss(C.make('bed',0,0),5),0);
 for(const kind of ['fridge','microwave','mirror','aquarium','metal','tank','appliance','pillar','car'])assert.ok(C.items[kind].loss[1]>0);
 assert.throws(()=>C.make('__proto__',0,0));
});
test('all catalog vector symbols respect center rotation and restore drawing state',()=>{
 for(const kind of Object.keys(C.items))for(const angle of [0,90,180,270])for(const k of [.5,24,142]){
  const item=C.make(kind,0,0,{angle}),p=G.pt(8,12);
  const calls=[];
  const c=new Proxy({},{get(target,key){
   if(key in target)return target[key];
   if(key==='roundRect'&&k===24)return undefined;
   return (...args)=>{
    assert.ok(args.every(Number.isFinite),String(key));
    calls.push([key,...args]);
   };
  }});
  A.draw(c,item,p,k,{selected:k===24,heat:k===142});
  assert.deepEqual(calls[0],['save']);assert.deepEqual(calls.at(-1),['restore']);
  assert.deepEqual(calls[1],['translate',p.x+item.w*k/2,p.y+item.h*k/2]);
  if(angle)near(calls.find(q=>q[0]==='rotate')[1],angle*Math.PI/180);
  assert.ok(calls.some(q=>q[0]==='stroke'));
 }
});
test('text wizard interprets counts as building totals and distinguishes total/per-floor area',()=>{
 const examples=[
  ['自建房三层每层120平，6室2厅3卫',{floors:3,area:120,areaMode:'each',bedrooms:6,halls:2,baths:3}],
  ['两层复式，总面积168平方米',{floors:2,area:168,areaMode:'total',bedrooms:4}],
  ['160平带地下一层',{floors:2,basement:true,area:160,areaMode:'total'}],
  ['地上两层，另带一层地下室，单层面积九十平',{floors:3,basement:true,area:90,areaMode:'each'}],
  ['三层别墅，总面积360平方米，每层120平',{floors:3,area:120,areaMode:'each'}],
  ['一百二十五点五平，三室两厅一卫，无家具',{area:125.5,halls:2,furnished:false}],
  ['三层，每层十二米乘八米，6房2厅3卫，三台路由器',{floors:3,w:12,h:8,area:96,apCount:3}],
  ['120㎡，卧室4间，厅2间，卫生间2间，承重墙',{bedrooms:4,halls:2,baths:2,wall:'concrete'}],
  ['横向七米，进深十二点五，三室一厅',{w:7,h:12.5,area:87.5}],
  ['12 × 8 3室2厅1卫',{w:12,h:8,area:96,bedrooms:3,halls:2,baths:1}],
  ['十二乘八 三室二厅',{w:12,h:8,area:96,bedrooms:3,halls:2}],
  ['宽12米，长8.5米，两层，木楼板，层高三点二米',{w:12,h:8.5,rise:3.2,slab:'light',area:204}],
  ['单身公寓32m²，轻隔墙，没有地下室',{shape:'studio',area:32,wall:'light',basement:false}],
  ['四人宿舍，24平方米',{shape:'dorm',halls:0,bedrooms:1,area:24}],
  ['L型三房两厅，90平米，毛坯',{shape:'ell',area:90,furnished:false}],
  ['两层，长条形，15m×5m，2个AP',{shape:'long',w:15,h:5,apCount:2,area:150}]
 ];
 for(const [text,expected] of examples){
  const p=L.read(text);
  for(const [key,value] of Object.entries(expected))assert.equal(p[key],value,text+' · '+key);
  const s=L.make(p);verify(s);
  near(s.floors.reduce((n,f)=>n+G.area(f.outline),0),p.area*(p.areaMode==='each'?p.floors:1));
 }
});
test('invalid or contradictory entries cannot silently create another plan',()=>{
 for(const input of ['','随便','7层','0平','-28平米','八百室','只给宽10米','地下二层，地上三层','2.5室1.5厅','六层，总面积300平，每层30平'])assert.throws(()=>L.read(input),Error,input);
 for(const input of [{floors:0},{floors:7},{floors:2.5},{basement:true},{rise:1.99},{rise:8.01},{bedrooms:13},{halls:7},{baths:-1},{apCount:9},{area:0},{area:NaN},{w:9},{w:101,h:12},{areaMode:'x'},{shape:'__proto__'},{wall:'none'},{slab:'rock'},{area:80000},{area:10,bedrooms:12}])assert.throws(()=>L.make(input));
 assert.throws(()=>L.preset('missing'));
});
test('every preset is independent, physically valid, and produces a usable radio map',()=>{
 assert.ok(L.presets.length>=9);
 for(const {key,name,description} of L.presets){
  const s=L.preset(key);
  assert.ok(name&&description);verify(s);
  assert.deepEqual(H.validate(JSON.parse(JSON.stringify(s))),s);
  assert.ok(s.floors.some(f=>f.walls.some(w=>w.gaps.length)));
  assert.ok(s.targets.length>=2);
  const ctx=E.setup(s),stats=E.stats(s,ctx,s.aps,E.gridFor(s,420));
  assert.equal(stats.floors.length,s.floors.length);
  assert.ok(stats.floors.every(f=>f.count>0&&Number.isFinite(f.avg)));
  assert.ok(stats.targets.every(Number.isFinite));
  assert.ok(stats.floors.every((q,i)=>q.rooms.length===s.floors[i].rooms.length));
  s.aps[0].name='edited';
  assert.notEqual(L.preset(key).aps[0].name,'edited');
 }
 assert.deepEqual(L.preset(),L.preset('flat'));
 assert.equal(L.preset('dorm').floors[0].items.filter(v=>v.kind==='bunk').length,2);
 assert.ok(L.preset('basement').floors[0].items.some(v=>v.kind==='car'));
 assert.ok(L.preset('ell').floors[0].outline.length>4);
 assert.ok(L.preset('duplex').aps.some(a=>a.type==='mesh'));
});
test('fractional portrait plans preserve dimensions and keep their stair openings aligned',()=>{
 for(const shape of ['ell','rect','long'])for(const furnished of [false,true]){
  const p={shape,w:7.125,h:13.375,area:1,floors:5,basement:true,bedrooms:8,halls:3,baths:5,rise:2.75,wall:'wood',slab:'light',apCount:8,furnished};
  const s=L.make(p);verify(s);
  assert.deepEqual(L.make(p),s);
  assert.equal(s.floors[0].name,'地下一层');assert.equal(s.floors[1].name,'一层');
  assert.equal(s.aps[0].floor,s.floors[1].id);
  for(const f of s.floors){
   assert.equal(f.w,p.w);assert.equal(f.h,p.h);assert.equal(f.slab,p.slab);assert.equal(f.rise,p.rise);
   assert.ok(f.walls.every(v=>v.mat===p.wall));
   if(!furnished)assert.ok(f.items.every(q=>q.kind==='stairs'));
   if(shape!=='ell')near(G.area(f.outline),f.w*f.h);
   else assert.ok(G.area(f.outline)<f.w*f.h);
  }
 }
});
test('small multi-storey homes reserve a legal socket and keep furnishings below the ceiling',()=>{
 const p={floors:6,bedrooms:8,halls:0,baths:8,shape:'auto',basement:true,wall:'metal',areaMode:'each',area:23.424,rise:2};
 const s=L.make(p);verify(s);
 for(const f of s.floors)assert.ok(f.items.every(i=>i.height<=f.rise));
});
test('matrix of 432 homes spanning 1–6 storeys, six shapes, wall materials, areas and basement options',()=>{
 let seed=413,homes=0;
 const dice=n=>Math.floor(n*((seed=(seed*1664525+1013904223)>>>0)/2**32));
 for(let floors=1;floors<=6;floors++)for(const shape of Object.keys(L.shapes))for(let i=0;i<12;i++){
  const basement=floors>1&&i%2===1,live=floors-Number(basement);
  const p={floors,shape,basement,area:58+dice(1600)/10,areaMode:'each',apCount:1+dice(8),bedrooms:dice(Math.min(13,live*3+2)),
   halls:dice(Math.min(7,live+2)),baths:dice(Math.min(9,live+2)),furnished:i%3!==0,wall:Object.keys(G.materials)[i%6]};
  const s=L.make(p);verify(s);
  assert.equal(s.floors.length,floors);assert.equal(s.aps.length,p.apCount);
  for(const f of s.floors)near(G.area(f.outline),p.area);
  const names=s.floors.flatMap(f=>f.rooms.map(r=>r.name));
  assert.equal(names.filter(n=>/主卧|次卧|卧室|寝室|起居区/.test(n)).length,p.bedrooms);
  assert.equal(names.filter(n=>/客厅|餐厅|起居厅/.test(n)).length,p.halls);
  assert.equal(names.filter(n=>/卫浴/.test(n)).length,p.baths);
  homes++;
 }
 assert.equal(homes,432);
});

test('splitting building totals reproduces the original floor plans exactly',()=>{
 for(const floors of [1,2,3,4,5,6])for(const shape of Object.keys(L.shapes))for(const basement of [false,true]){
  if(basement&&floors===1)continue;
  const base={floors,shape,basement,area:95.25,areaMode:'each',bedrooms:floors*2,halls:floors,baths:floors,apCount:floors,
   rise:3.45,wall:'wood',slab:'light',...(floors%2?{w:8.32,h:13.44}:{})};
  const before=H.clone(base),rows=L.split(base),initial=H.clone(rows);
  assert.equal(rows.length,floors);
  for(const k of ['bedrooms','halls','baths'])assert.equal(rows.reduce((n,r)=>n+r[k],0),base[k]);
  assert.deepEqual(L.makeFloors(base,rows),L.make(base));
  assert.deepEqual(base,before);assert.deepEqual(rows,initial);
 }
 // An existing uniform project may concentrate its bedrooms above a basement.
 const compact={floors:2,shape:'long',basement:true,area:14,areaMode:'each',bedrooms:2,halls:2,baths:2};
 assert.deepEqual(L.makeFloors(compact,L.split(compact)),L.make(compact));
});
function verifyStairCenters(s){
 const ctx=E.setup(s);
 const centers=s.floors.map(f=>{
  const st=f.items.find(i=>i.kind==='stairs');
  assert.ok(st&&G.inBox(f.outline,st));
  return {x:st.x+st.w/2,y:st.y+st.h/2,z:1.3,floor:f.id,power:18,beam:360,angle:0};
 });
 for(let i=1;i<s.floors.length;i++){
  const a=centers[i-1],b=centers[i],f=s.floors[i-1],g=s.floors[i];
  near(a.x+f.ox,b.x+g.ox);near(a.y+f.oy,b.y+g.oy);
  const hits=[],ray=E.direct(ctx.world,a,b,hits);
  near(ray.d,f.rise);near(ray.slab,0);
  assert.ok(hits.some(q=>q.kind==='stairs'&&q.floor===g.id));
 }
}
function countRooms(f){
 const n=exp=>f.rooms.filter(r=>exp.test(r.name)).length;
 return [n(/主卧|次卧|卧室|寝室|起居区/),n(/客厅|餐厅|起居厅/),n(/卫浴/)];
}
test('floor-by-floor text preserves explicit areas, counts, basement order and an open roof terrace',()=>{
 const examples=[
  ['底层90平两室一厅，二层65平三室，三层35平露台',[[90,2,1,0],[65,3,0,0],[35,0,0,0]]],
  ['一楼90平两室一厅一卫，二楼65平三室一卫',[[90,2,1,1],[65,3,0,1]]],
  ['地下一层50平，一层100平两室一厅，二层80平三室',[[50,0,0,0],[100,2,1,0],[80,3,0,0]]],
  ['每层80平，一层两室一厅，二层三室一卫',[[80,2,1,0],[80,3,0,1]]],
  ['共3层，地下一层，一层两室一厅，二层三室一卫，单层80平',[[80,0,0,0],[80,2,1,0],[80,3,0,1]]],
  ['二楼65平三室一卫，一楼八十点五平方两室一厅',[[80.5,2,1,0],[65,3,0,1]]],
  ['B1 50㎡；1F 80㎡ 二房；2F 70㎡ 三间卧室',[[50,0,0,0],[80,2,0,0],[70,3,0,0]]],
  ['共两层，总面积150平，一楼10×9米一室一厅，二楼6×10米二室一卫',[[90,1,1,0],[60,2,0,1]]],
  ['自建房三层：首层90平两室一厅，二层65平三室，顶层35平天台',[[90,2,1,0],[65,3,0,0],[35,0,0,0]]]
 ];
 for(const [text,expected] of examples){
  const {base,specs}=L.readFloors(text);
  assert.equal(base.floors,expected.length);
  assert.equal(base.area,expected.reduce((n,q)=>n+q[0],0));
  assert.equal(base.areaMode,'total');
  const s=L.makeFloors(base,specs);
  verify(s,true);verifyStairCenters(s);
  for(const [i,f] of s.floors.entries()){
   near(G.area(f.outline),expected[i][0]);assert.deepEqual(countRooms(f),expected[i].slice(1));
  }
  if(/地下|B1/.test(text)){
   assert.ok(base.basement);assert.equal(s.floors[0].name,'地下一层');
   assert.equal(s.aps[0].floor,s.floors[1].id);
  }
  if(/露台|天台/.test(text)){
   const top=s.floors.at(-1);assert.match(top.name,/露台/);
   assert.deepEqual(top.rooms.map(r=>r.name),['露台']);
   assert.equal(top.outer,'glass');assert.ok(!top.items.some(r=>['bed','fridge','toilet'].includes(r.kind)));
  }
 }
});
test('row dimensions take precedence, row settings override global defaults, and stair alignment survives mixed orientation',()=>{
 const p={name:'小楼',w:10,h:8,basement:true,wall:'concrete',slab:'heavy',rise:3.3,apCount:5,furnished:false};
 const rows=[
  {name:'地库',area:55,bedrooms:0,halls:0,baths:1},
  {name:'入口层',w:7,h:13,bedrooms:2,halls:1,baths:1,rise:3.6,wall:'wood'},
  {name:'阁楼',shape:'ell',area:79.25,bedrooms:2,halls:0,baths:1,slab:'light'},
  {name:'小露台',w:6,h:4,area:1}
 ];
 const copy=H.clone(rows),s=L.makeFloors(p,rows);
 verify(s,true);verifyStairCenters(s);
 assert.deepEqual(rows,copy);assert.equal(s.name,p.name);assert.equal(s.aps.length,5);
 assert.equal(s.floors[1].ox,0);assert.equal(s.floors[1].oy,0);
 for(const [i,f] of s.floors.entries()){
  near(G.area(f.outline),[55,91,79.25,24][i]);
  assert.equal(f.name,rows[i].name);assert.equal(f.rise,rows[i].rise??p.rise);
  assert.ok(f.walls.every(w=>w.mat===(rows[i].wall??p.wall)));
  assert.equal(f.slab,rows[i].slab??p.slab);assert.ok(f.items.every(q=>q.kind==='stairs'));
 }
 assert.equal(s.floors[1].w,7);assert.equal(s.floors[1].h,13);
 assert.equal(s.floors[2].outline.length,6);
 const a=L.readFloors('一层12×8米三室一厅，二层狭长60平两室，木楼板，轻隔墙，每层高3.4米，全屋3台路由器，无家具');
 assert.equal(a.base.apCount,3);assert.equal(a.base.furnished,false);
 assert.equal(a.specs[1].shape,'long');assert.equal(a.specs[1].slab,'light');assert.equal(a.specs[1].wall,'light');
 assert.ok(a.specs.every(q=>q.rise===3.4));
});
test('ambiguous rows fail visibly; a single uniform description stays with the legacy wizard',()=>{
 for(const q of ['自建房三层每层120平，6室2厅3卫','两层复式，总面积168平方米','160平带地下一层',
  '三层别墅带地下一层，总面积360平，6室2厅3卫','地上两层，另带一层地下室，单层面积九十平','三层，每一层120平',
  '地上两层，地下一层，单层面积80平','三层别墅总面积360平，每层120平','宿舍','12×8 米，3室1厅']){
  assert.equal(L.readFloors(q),null);assert.doesNotThrow(()=>L.make(L.read(q)));
 }
 for(const q of ['一层90平，三层65平','一楼80平，一层70平','一楼两室，二楼70平','共3层，一层80平，二层90平',
  '总面积190平，一层90平，二层65平','一层90平，二层65平80平','一层90平，二层65平两个电梯',
  '地上两层每层100平，地下室50平','每层80平，第一层90平，第二层70平',
  '一楼90平，二楼35平露台1室','一层90平，二层12×8米120平','地下一层45平，地下二层55平，一层80平',
  '一楼90平，二楼35平13间卧室','一楼西侧，二楼100平','一楼90平，二楼60平，合计4室',
  '一层90平，二层65平，3层30平，4层40平，5层60平，6层85平，7层35平'])assert.throws(()=>L.readFloors(q),Error,q);
 for(const rows of [[],Array(7).fill({}),[null],[{area:25},{area:13}],[{w:6}],[{area:90},{area:26,bedrooms:8}],[{area:80,rise:1.9}],[{name:''}]]){
  assert.throws(()=>L.makeFloors({},rows));
 }
});
test('mixed floor matrix covers 144 homes including per-row counts above the uniform wizard total',()=>{
 for(let i=0;i<144;i++){
  const floors=2+i%5,p={basement:i%3===0,furnished:i%4!==0,apCount:i%8+1};
  const rows=Array.from({length:floors},(_,j)=>({
   name:'楼层 '+j,bedrooms:1+(i+j)%4,halls:(i+j+1)%3,baths:1+(i+j)%2,
   rise:2.2+.15*((i*3+j)%8),shape:Object.keys(L.shapes)[(i+j)%6],wall:Object.keys(G.materials)[(i+j)%6],
   ...((i+j)%2?{w:7.7+j*.4,h:10.2+j*.7}:{area:68+(i+7*j)%68})
  }));
  const s=L.makeFloors(p,rows);verify(s,true);verifyStairCenters(s);
  for(const [j,f] of s.floors.entries())assert.deepEqual(countRooms(f),[rows[j].bedrooms,rows[j].halls,rows[j].baths]);
 }
 const q=L.readFloors('一楼150平6室3厅3卫，二楼160平7室4厅3卫，三楼120平4室1厅3卫');
 assert.equal(q.base.bedrooms,17);assert.equal(q.base.halls,8);assert.equal(q.base.baths,9);
 verify(L.makeFloors(q.base,q.specs),true);
});
