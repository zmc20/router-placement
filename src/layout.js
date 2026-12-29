'use strict';
// Household wizard. All counts are whole-building totals. floors includes the
// basement. areaMode is "total" or "each". Explicit w,h override area. Angles
// follow the editor's clockwise convention. Profiles produce editable concepts.
const Layout=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const R=node?require('./geometry.js'):G,H=node?require('./home.js'):Home,C=node?require('./catalog.js'):Catalog;
 const P=node?require('./placement.js'):Placement;
 const {pt,clamp,dist}=R;
 const spec=Object.freeze({name:'我的家',floors:1,bedrooms:3,halls:1,baths:1,area:100,areaMode:'total',
  shape:'auto',w:null,h:null,basement:false,wall:'brick',slab:'concrete',rise:3,furnished:true,apCount:1});
 const shapes=Object.freeze({auto:'自动',rect:'常规矩形',long:'狭长户型',ell:'L 形转角',studio:'小公寓',dorm:'宿舍'});
 const digits='零一二三四五六七八九',cn=n=>n<10?digits[n]:n<20?'十'+(n>10?digits[n-10]:''):String(n);
 function chineseNumber(t){
  const [integer,fraction]=t.split('点');
  let total=0,n=0;
  for(const ch of integer){
   const multiple={千:1000,百:100,十:10}[ch];
   if(multiple){total+=(n||1)*multiple;n=0}
   else n=n*10+digits.indexOf(ch);
  }
  return String(total+n)+(fraction?'.'+[...fraction].map(ch=>digits.indexOf(ch)).join(''):'');
 }
 function read(text){
  const raw=String(text??'').trim();
  if(!raw||raw.length>500)throw Error('请简要输入户型，例如“三室两厅，100 平米”。');
  const norm=raw.normalize('NFKC').toLowerCase()
   // Preserve the boundary between a bare dimension and a room count.
   .replace(/([0-9零〇一二两三四五六七八九十百千m])\s+(?=[0-9零〇一二两三四五六七八九十百千])/g,'$1,')
   .replace(/\s+/g,'')
   .replace(/两/g,'二').replace(/[〇○]/g,'零')
   .replace(/[零一二三四五六七八九十百千]+(?:点[零一二三四五六七八九]+)?/g,chineseNumber)
   .replace(/平方米|平方公尺|平米|平方|m\^?2/g,'平').replace(/[×*✕乘]/g,'x');
  if(norm.length>250)throw Error('描述过长，请只保留主要的户型信息。');
  if(/[-−]\d+(?:\.\d+)?(?:平|方|米|m|x|室|房|卧|厅|卫|层|楼|台)/.test(norm))throw Error('房间数量及户型尺寸不能为负数。');
  if(/\d+\.\d+(?:间|个)?(?:室|房|卧|厅|卫|客厅|层|楼|台)/.test(norm))throw Error('楼层、设备和房间数量需要为整数。');
  const get=(re,v)=>{const m=norm.match(re);return m?+m[1]:v};
  const basement=/地下|负1层|负1楼|b1(?!\d)/.test(norm)&&!/(?:无|没有|未设|不含|不带|不要|不需要)地下/.test(norm);
  if(/(?:地下|负)(?:[2-9]|\d\d+)(?:层|楼)|(?:[2-9]|\d\d+)层地下室/.test(norm)&&basement)throw Error('文字草图可包含地下一层，更多地下楼层可在生成后命名。');
  const noBase=norm.replace(/(?:地下|负)\d+(?:层|楼)?|1层地下室|b1/g,'');
  const above=get(/地上(?:共|有)?(\d+)(?:层|楼)/,null);
  const namedFloors=norm.match(/(?:共|合计|总共|总层数)(\d+)(?:层|楼)/);
  const floorHint=noBase.match(/(\d+)(?:层|楼)(?!高)/);
  let floors=namedFloors?+namedFloors[1]:above!=null?(above+Number(basement)):Number(floorHint?.[1]||0);
  if(!namedFloors&&above==null&&floors&&basement&&(floors===1||/(?:另加|另带|\+|外加)(?:1层)?地下/.test(norm)))floors++;
  if(!floors&&(floorHint||namedFloors))throw Error('楼层数应为 1～6。');
  if(!floors)floors=basement||/复式|跃层|别墅|双层|loft/.test(norm)?2:1;
  const dorm=/宿舍|寝室/.test(norm),studio=/单间|开间(?!宽)|公寓单人|单身公寓/.test(norm);
  const shape=dorm?'dorm':/l[型形]|转角|拐角/.test(norm)?'ell':/狭长|长条|长廊/.test(norm)?'long':studio?'studio':'auto';
  const eachArea=get(/(?:每1?[层楼]|各层|单层)(?!高)(?:建筑面积|面积)?(?:约为|约|为|有|是|:)?(\d+(?:\.\d+)?)(?:平|方)/,null);
  const totalArea=get(/(?:总面积|总建筑面积|总计|合计|共计|共)(?:约为|约|为|有|是|:)?(\d+(?:\.\d+)?)(?:平|方)/,null);
  if(totalArea!=null&&eachArea!=null&&Math.abs(totalArea-eachArea*floors)>Math.max(.5,totalArea*.02))throw Error('总面积与每层面积不一致，请确认总层数包含地下一层。');
  const each=eachArea!=null||totalArea==null&&/(?:每1?[层楼]|各层|单层)(?!高)/.test(norm);
  const areaMode=each?'each':'total';
  const dims=norm.match(/(\d+(?:\.\d+)?)(?:米|m)?x(\d+(?:\.\d+)?)(?:米|m)?/);
  const w=dims?+dims[1]:get(/(?:宽度?|横向|面宽|开间宽)(?:约为|约|为|是|:)?(\d+(?:\.\d+)?)/,null);
  const h=dims?+dims[2]:get(/(?:长度?|进深|纵向|深度)(?:约为|约|为|是|:)?(\d+(?:\.\d+)?)/,null);
  const explicitArea=eachArea??totalArea??get(/(\d+(?:\.\d+)?)(?:平|方)(?!向)/,get(/面积(?:约为|约|为|是|:)?(\d+(?:\.\d+)?)/,null));
  if((w==null)!==(h==null))throw Error('请同时写出横向宽度和纵向进深，或只填写面积。');
  if(w===0||h===0||explicitArea===0)throw Error('面积和长宽需大于 0。');
  const gross=w==null?null:w*h*(shape==='ell'?ellFraction:1);
  const perFloor=gross??(explicitArea!=null?explicitArea/(each?1:floors):dorm?28:studio?40:96);
  const area=perFloor*(each?1:floors);
  const live=Math.max(1,floors-Number(basement));
  const numericRooms=get(/(\d+)(?:个|间)?(?:室|居|房|卧)/,get(/(?:卧室|卧房|房间)(?:数|有|:)?(\d+)(?:间|个|[,，。]|$)/,null));
  if(numericRooms==null&&w==null&&explicitArea==null&&!dorm&&!studio&&!floorHint&&!/(?:复式|别墅|跃层|自建|loft|地下|寝室|双层)/.test(norm))throw Error('可输入“三室一厅，100 平米”或“2 层，每层 12×8 米”。');
  const bedrooms=numericRooms??(dorm||studio?1:clamp(Math.round(perFloor*live/(live>1?42:35)),1,12));
  const baths=/(?:没有|无|不要)卫/.test(norm)?0:get(/(\d+)(?:个|间)?卫/,get(/(?:卫生间|卫浴)(?:数|有|:)?(\d+)(?:间|个|[,，。]|$)/,dorm?0:live));
  const halls=/(?:没有|无|不要)(?:客|起居)?厅/.test(norm)?0:get(/(\d+)(?:个|间)?(?:客|起居)?厅/,get(/(?:客|起居)?厅(?:数|有|:)?(\d+)(?:间|个|[,，。]|$)/,dorm||studio||perFloor<22?0:perFloor>=106||live>1?2:1));
  const rise=get(/层高(?:约为|约|为|:)?(\d+(?:\.\d+)?)/,3);
  const apCount=get(/(\d+)(?:台|个)(?:设备|路由|ap)/,get(/(?:路由器|ap)(?:共|:)?(\d+)台/,1));
  const wall=/混凝土墙|承重墙|混凝土自建/.test(norm)?'concrete':/轻隔墙|轻质/.test(norm)?'light':/木墙|木隔/.test(norm)?'wood':/玻璃隔断|玻璃墙/.test(norm)?'glass':'brick';
  const slab=/木楼板|轻楼板/.test(norm)?'light':/厚楼板|加厚楼板/.test(norm)?'heavy':'concrete';
  const name=dorm?'宿舍':studio?'单间公寓':(floors>1?cn(floors)+'层 · ':'')+cn(bedrooms)+'室'+(halls?cn(halls)+'厅':'')+(baths?cn(baths)+'卫':'');
  const result={...spec,name,floors,bedrooms,halls,baths,area,areaMode,shape,w,h,basement,wall,slab,rise,apCount,furnished:!/(?:不要|无|不含)家具|毛坯|空屋/.test(norm)};
  validateSpec(result);
  return result;
 }
 const ellWidth=.59,ellDepth=.595,ellFraction=1-(1-ellWidth)*(1-ellDepth);
 function validateSpec(p){
  for(const [key,title,min,max] of [['floors','楼层数',1,6],['bedrooms','卧室数',0,12],['halls','厅数',0,6],['baths','卫浴数',0,8],['apCount','路由器数量',1,8]]){
   if(!Number.isInteger(p[key])||p[key]<min||p[key]>max)throw Error(title+'应为 '+min+'～'+max+' 的整数。');
  }
  if(typeof p.basement!=='boolean'||typeof p.furnished!=='boolean')throw Error('请确认地下室和家具选项。');
  if(p.basement&&p.floors<2)throw Error('包含地下一层时，请将总楼层数设为 2 层或更多。');
  if(!['total','each'].includes(p.areaMode))throw Error('请选择总面积或每层面积。');
  if(!Object.hasOwn(shapes,p.shape)||!Object.hasOwn(R.materials,p.wall)||!['light','concrete','heavy'].includes(p.slab))throw Error('请检查户型形状、墙体或楼板材质。');
  if(!(Number.isFinite(p.rise)&&p.rise>=2&&p.rise<=8))throw Error('层高应为 2～8 米。');
  if(p.w!=null||p.h!=null){
   if(!(Number.isFinite(p.w)&&Number.isFinite(p.h)&&p.w>=2&&p.h>=2&&p.w<=100&&p.h<=100))throw Error('请同时填写 2～100 米的宽度与进深。');
  }else if(!(p.area>0&&Number.isFinite(p.area)))throw Error('请填写正数面积。');
 }
 const requiredArea=(p,n=p.floors)=>3.7*p.bedrooms+3.2*p.halls+1.45*p.baths+(p.floors>1?3.2*n:0);
 function dimensions(p){
  const frac=p.shape==='ell'?ellFraction:1;
  const ratio=p.shape==='long'?2.95:p.shape==='ell'?1.5:p.shape==='dorm'?1.26:p.shape==='studio'?1.24:1.41;
  const a=p.area/(p.areaMode==='each'?1:p.floors);
  const full=a/frac;
  if(p.w==null&&full>10000)throw Error('单层长宽均须在 100 米内，请缩小面积。');
  const w=p.w??Math.min(100,Math.sqrt(full*ratio)),h=p.h??(full/w);
  const area=w*h*frac;
  const min=p.floors>1?14:8;
  if(w<2||h<2||area<min-1e-7)throw Error('快速布局建议每层至少 '+min+' m²，更小空间可使用空白画布。');
  if(p.shape==='ell'&&Math.min(w,h)<3.4)throw Error('L 形转角的短边需至少 3.4 米，或使用手绘轮廓。');
  if(area*p.floors<requiredArea(p))throw Error('请减少房间数量或增加面积，以便留出通道。');
  return {w,h,area};
 }
 const zone=(type,name,weight=1,size=1)=>({type,name,weight,size});
 const minima={bed:1.94,living:2.3,dining:1.84,kitchen:1.66,bath:1.22,dorm:3.1,office:1.9,storage:1.7,laundry:1.45,media:2.3,garage:2.45,studio:2.85,terrace:1.8};
 const isOpen=t=>['living','dining','studio','media','terrace'].includes(t);
 function occupants(p,a){
  const plans=Array.from({length:p.floors},()=>[]);
  const g=p.basement?1:0;
  const indices=plans.map((_,i)=>i).slice(g);
  const load=index=>plans[index].reduce((s,r)=>s+r.size,0);
  if(p.basement){
   const b=plans[0];
   if(a>=48)b.push(zone('garage','车库',1,1.55));
   b.push(zone(a>=32?'media':'storage',a>=32?'影音室':'储物间',2,1.3));
   if(a>=38)b.push(zone('laundry','洗衣区',1,.65));
   if(a>=60)b.push(zone('storage','设备间',1,.8));
  }
  for(let j=0;j<p.halls;j++){
   const i=j===0?g:j===1&&a>=42?g:indices[(j-1)%indices.length];
   plans[i].push(j===0?zone('living','客厅',2,1.5):j===1?zone('dining','餐厅',1,.95):zone('media',j===2?'起居厅':'起居厅 '+j,1,1.14));
  }
  if(a>=26&&p.shape!=='dorm')plans[g].push(zone('kitchen','厨房',1,.77));
  for(let j=0;j<p.baths;j++){
   const i=indices[j%indices.length];
   plans[i].push(zone('bath',p.baths>1?'卫浴 '+(j+1):'卫浴',1,.55));
  }
  for(let j=0;j<p.bedrooms;j++){
   const i=indices.slice().sort((a,b)=>load(a)-load(b)||b-a)[0];
   const dorm=p.shape==='dorm',open=p.shape==='studio'&&p.halls===0&&p.bedrooms===1;
   const type=dorm?'dorm':open?'studio':'bed';
   const name=dorm?'寝室'+(p.bedrooms>1?' '+(j+1):''):open?'起居区':j===0?'主卧':j===1?'次卧':'卧室 '+(j+1);
   plans[i].push(zone(type,name,j===0?2:1,j===0?1.2:1));
  }
  indices.forEach(i=>{
   const r=plans[i];
   if(!r.some(q=>!['kitchen','bath'].includes(q.type)))r.push(zone('office','多功能区',2,1.25));
   if(a>=64&&load(i)<2.1&&p.shape!=='dorm')r.push(zone('office','书房',2,1));
   if(a>110&&load(i)<3&&p.shape!=='dorm')r.push(zone('media','休闲区',1,1.22));
  });
  return plans;
 }

 // Partition a buildable strip with a target minimum width for each activity.
 // If the strip is narrower than requested, all widths shrink proportionally.
 function divide(list,length){
  const minimum=list.reduce((n,r)=>n+minima[r.type],0),load=list.reduce((n,r)=>n+r.size,0);
  return list.map(r=>minima[r.type]*Math.min(1,length/minimum)+Math.max(0,length-minimum)*r.size/load);
 }
 function strips(list,top,bottom){
  // Evaluate compatible groups together instead of assigning equal-area cells.
  // For larger plans try each cyclic split, bounding the number of candidates.
  const order=['dorm','bed','office','storage','laundry','bath','kitchen','dining','living','media','studio','garage'];
  const rooms=list.slice().sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type));
  const totalArea=top.w*top.h+bottom.w*bottom.h,totalWeight=rooms.reduce((s,r)=>s+r.size,0);
  const goal=totalArea/totalWeight;
  let best=null,cost=Infinity;
  function consider(a,b){
   let penalty=0;
   for(const [row,rect] of [[a,top],[b,bottom]]){
    const widths=divide(row,rect.w);
    row.forEach((r,i)=>{
     const w=widths[i],h=rect.h;
     penalty+=Math.log(w*h/(goal*r.size))**2+4*Math.max(0,1-w/minima[r.type])**2;
     penalty+=.09*Math.log(w/h)**2;
    });
   }
   const together=(t,u)=>rooms.some(v=>v.type===t)&&rooms.some(v=>v.type===u)&&a.some(v=>v.type===t)!==a.some(v=>v.type===u);
   if(together('living','dining'))penalty+=.8;
   if(together('dining','kitchen'))penalty+=.13;
   if(together('living','kitchen'))penalty+=.08;
   if(a.some(v=>v.type==='living'))penalty+=.015;
   if(penalty<cost){cost=penalty;best=[a,b]}
  }
  const n=rooms.length;
  if(n<=10){
   for(let bits=1;bits<(1<<n)-1;bits++){
    const a=[],b=[];
    for(let i=0;i<n;i++)(bits>>i&1?a:b).push(rooms[i]);
    consider(a,b);
   }
  }else{
   for(let i=0;i<n;i++)for(let k=1;k<n;k++){
    const a=[],b=[];
    rooms.forEach((v,j)=>((j+n-i)%n<k?a:b).push(v));
    consider(a,b);
   }
  }
  return best;
 }
 function gap(span,open=false){
  const width=Math.min(open?1.06:.86,.62*span);
  const t=Math.min(.5,(width/2+.19)/span);
  return [{kind:open?'open':'door',width,t}];
 }
 const overlap=(a,b,g=.045)=>a.x+a.w+g>b.x&&b.x+b.w+g>a.x&&a.y+a.h+g>b.y&&b.y+b.h+g>a.y;
 // The plan renderer swings a door toward the left normal of its wall.
 // Reserve the full swing on one side and a clear approach on the other.
 function entries(f){
  return f.walls.flatMap(w=>w.gaps.map(g=>{
   const m=R.mix(w.a,w.b,g.t),d=dist(w.a,w.b);
   const dx=(w.b.x-w.a.x)/d,dy=(w.b.y-w.a.y)/d;
   const clear=Math.min(.46,g.width*.65),half=g.width/2;
   const corners=[];
   for(const u of [-half,half])for(const v of [-clear,g.width])corners.push(pt(m.x+u*dx-v*dy,m.y+u*dy+v*dx));
   return R.bounds(corners);
  }));
 }
 // Work with a local rectangle facing its doorway. Rotate the whole grouping
 // when the door is on the opposite side. Furnishings preserve proportions.
 function furnish(f,r,doors){
  const vertical=r.angle%180===90,W=vertical?r.h:r.w,D=vertical?r.w:r.h;
  const inset=Math.min(.16,W*.09,D*.09),w=W-2*inset,h=D-2*inset;
  const nearDoors=doors.filter(d=>overlap(d,r));
  const used=[];
  function place(kind,ax,ay,fw,fh,angle=0){
   const info=C.items[kind],swap=angle%180===90;
   const baseW=swap?info.h:info.w,baseH=swap?info.w:info.h;
   const scale=Math.min(1,w*fw/baseW,h*fh/baseH);
   if(scale<.60)return false;
   const bw=baseW*scale,bh=baseH*scale;
   const b={x:inset+(w-bw)*ax,y:inset+(h-bh)*ay,w:bw,h:bh};
   if(used.some(u=>overlap(u,b)))return false;
   const x=[b.x,D-b.y-b.h,W-b.x-b.w,b.y][r.angle/90];
   const y=[b.y,b.x,D-b.y-b.h,W-b.x-b.w][r.angle/90];
   const obj=C.make(kind,r.x+x,r.y+y,{angle:(r.angle+angle)%360,w:vertical?b.h:b.w,h:vertical?b.w:b.h,height:Math.min(f.rise-.05,info.height)});
   if(nearDoors.some(d=>overlap(d,obj)))return false;
   used.push(b);f.items.push(obj);
   return true;
  }
  switch(r.type){
   case 'bed':
   case 'studio':
    if(W>D*1.55&&D<2.85){
     // Place the bed crosswise in a narrow wing. Keep its full length.
     if(r.name==='次卧'||!place('bed',0,.18,.6,1,270))place('single',0,.18,.72,1,270);
     place('closet',1,0,.41,.51);
     if(!place('desk',.59,1,.39,.56,180))place('desk',.61,0,.38,.53);
    }else if(r.name==='次卧'){
     place('single',.05,0,.58,.86);
     place('desk',1,.1,.57,.42);
     if(!place('closet',0,1,.67,.33,180))place('bookshelf',.93,0,.27,.6,90);
    }else{
     if(!place('bed',.12,0,.7,.84))place('single',.04,0,.84,1);
     place('closet',1,0,.29,.58,90);
     if(!place('desk',0,1,.62,.34,180)&&!place('desk',.53,1,.52,.32,180))place('desk',1,1,.42,.35,180);
    }
    if(r.type==='bed'&&W*D>18){
     place('chair',.52,.82,.25,.28);
     place('bookshelf',1,.79,.21,.37,90);
    }
    if(r.type==='studio'){
     place('sofa',1,.76,.32,.57,90);
     place('plant',.32,.87,.21,.22);
    }
    break;
   case 'dorm':
    place('bunk',0,0,.35,.67);
    place('bunk',1,0,.35,.67);
    if(!place('desk',0,1,.47,.31,180))place('desk',.42,1,.42,.31,180);
    place('desk',1,1,.47,.31,180);
    place('metal',.5,0,.27,.32);
    break;
   case 'media':
   case 'living':
    place('sofa',.44,0,.78,.35);
    place('tv',.47,1,.66,.23,180);
    place('table',.47,.55,.41,.29);
    if(!place(r.type==='media'?'piano':'aquarium',1,.66,.22,.53,90))place('plant',1,0,.25,.27);
    place('plant',0,1,.22,.22);
    break;
   case 'terrace':
    place('plant',0,0,.28,.3);
    place('dining',.5,.45,.65,.64,W<D?90:0);
    place('plant',1,1,.28,.3);
    break;
   case 'dining':
    place('dining',.5,.47,.78,.82,W<D?90:0);
    place('plant',0,1,.26,.28);
    break;
   case 'kitchen':
    place('fridge',0,0,.41,.47);
    place('counter',1,0,.57,.45);
    place('oven',0,.83,.36,.44,270);
    if(W*D>9)place('microwave',0,.45,.3,.26,270);
    break;
   case 'bath':
    place('shower',0,0,.68,.65);
    if(!place('toilet',0,1,.41,.38,180)&&!place('toilet',.5,0,.49,.52))place('toilet',0,0,.49,.52);
    if(!place('sink',1,0,.44,.46,90))place('sink',.37,1,.54,.41,180);
    if(W*D>6.5)place('washer',0,.57,.36,.37,270);
    if(W*D>8)place('mirror',1,.5,.22,.39,90);
    break;
   case 'office':
    place('desk',.3,0,.64,.56);
    place('bookshelf',1,.1,.25,.7,90);
    place('chair',.38,.5,.34,.38);
    place('plant',0,1,.28,.26);
    break;
   case 'laundry':
    place('washer',0,0,.47,.48);
    place('tank',1,0,.44,.55);
    place('shelf',0,.78,.43,.51,270);
    break;
   case 'garage':
    place('car',.29,.45,.8,.97,W>D?90:0);
    place('workbench',1,0,.24,.72,90);
    break;
   case 'storage':
    place('rack',0,0,.4,.48);
    place('metal',1,0,.57,.42);
    place('shelf',0,.9,.35,.54,270);
    break;
  }
 }
 function floorplan(p,plan,w,h,index){
  const f=H.floor(w,h,p.basement&&index===0?'地下一层':cn(index+(p.basement?0:1))+'层','floor-'+(index+1));
  f.slab=p.slab;f.rise=p.rise;
  const ell=p.shape==='ell',stacked=p.floors>1;
  const rail=clamp(.145*h,.82,1.54),seam=ell?ellDepth*h:(h+rail)/2;
  const hasBottom=ell||h>=4.8&&(plan.length>2||stacked&&plan.length>1);
  const topH=hasBottom?seam-rail:plan.length>1?h-rail:h;
  const stairW=stacked?clamp(.16*w,1.25,1.88):0;
  const rooms=[];
  const wall=(x,y,X,Y,gaps=[])=>f.walls.push(H.wall(pt(x,y),pt(X,Y),p.wall,gaps));
  function room(z,x,y,w,h,angle=0){
   rooms.push({...z,x,y,w,h,angle});
   f.rooms.push({x,y,w,h,name:z.name,weight:z.weight});
  }
  if(ell){
   f.outline=[pt(0,0),pt(w,0),pt(w,seam),pt(w*ellWidth,seam),pt(w*ellWidth,h),pt(0,h)];
   if(plan.length===1)plan.push(plan[0].type==='terrace'?zone('terrace','休息区',1,.75):zone('office','工作区',2,.75));
  }
  if(stacked){
   const stairH=Math.min(2.88,(h>=4.8||ell?seam-rail:h-rail)-.22);
   f.items.push(C.make('stairs',.11,.11,{w:stairW-.22,h:stairH,name:index?'楼梯开口':'楼梯起点'}));
   wall(stairW,0,stairW,topH);
  }
  if(plan.length===1){
   room(plan[0],stairW,0,w-stairW,h);
   // For a single-room upper floor the stairs connect through an open landing.
   if(stacked)f.walls[0].b.y=Math.max(.3,h-Math.min(1,h*.35));
  }else if(!stacked&&!ell&&plan.length<=3){
   const [main,b,c]=plan.slice().sort((u,v)=>v.size-u.size);
   const cut=w*(c ? .58 : clamp(main.size/(main.size+b.size),.5,.71));
   room(main,0,0,cut,h,270);
   const mid=c?h*clamp(b.size/(b.size+c.size),.42,.58):h;
   room(b,cut,0,w-cut,mid,90);
   wall(cut,mid,cut,0,gap(mid,b.type!=='bath'));
   if(c){
    room(c,cut,mid,w-cut,h-mid,90);
    wall(cut,h,cut,mid,gap(h-mid,c.type!=='bath'));
    wall(cut,mid,w,mid);
   }
  }else{
   const top={x:stairW,y:0,w:w-stairW,h:topH},bottom={x:0,y:seam,w:ell?w*ellWidth:w,h:h-seam};
   const bands=hasBottom?strips(plan,top,bottom):[plan];
   bands.forEach((list,side)=>{
    const b=side?bottom:top,widths=divide(list,b.w);
    let x=b.x;
    list.forEach((z,i)=>{
     const end=i===list.length-1?b.x+b.w:x+widths[i],width=end-x;
     if(width<.48)throw Error('房间较多，无法预留门洞。请减少房间数量、调整长宽或增加楼层。');
     if(i&&!(isOpen(z.type)&&isOpen(list[i-1].type)))wall(x,b.y,x,b.y+b.h);
     const closed=!isOpen(z.type);
     if(closed){
      const spans=gap(width,['kitchen','office','garage','laundry'].includes(z.type));
      if(side)wall(x,b.y,end,b.y,spans);
      else wall(end,topH,x,topH,spans);
     }
     room(z,x,b.y,width,b.h,side?180:0);
     x=end;
    });
   });
  }
  if(p.furnished){const doors=entries(f);rooms.forEach(r=>furnish(f,r,doors))}
  return {f,rooms};
 }
 // Generated walls are axis aligned. Reserve both door approaches for devices
 // in addition to the swing, including when a small plan needs a fallback site.
 function socketZones(f,swings=entries(f)){
  return swings.concat(P.prepare(f).doors.map(d=>R.bounds(d.polygon)));
 }
 // Put sockets near wall faces. Prefer clear surfaces and keep the boxes
 // outside door swings and tall equipment. Receivers may sit on a low bed.
 function points(s,f,rooms){
  const rank={office:1,living:2,media:3,terrace:3,bed:4,studio:4,dorm:4,dining:5,kitchen:6,garage:7,storage:8,laundry:9,bath:10};
  const priority=rooms.slice().sort((a,b)=>rank[a.type]-rank[b.type]);
  const dry=priority.filter(z=>z.type!=='bath');
  const doors=entries(f),reserved=socketZones(f,doors);
  const legal=(q,isSocket)=>R.freePosition(f,q,.24)&&!(isSocket?reserved:doors).some(d=>R.inRect(q,d))&&!f.items.some(i=>(isSocket?i.block:i.height>=1.1)&&R.inRect(q,i));
  const buffer=(q,r)=>Math.hypot(Math.max(0,r.x-q.x,q.x-r.x-r.w),Math.max(0,r.y-q.y,q.y-r.y-r.h));
  const usable=q=>legal(q,true)&&f.sockets.every(a=>dist(q,a)>.85)&&
   !f.items.some(r=>(r.block||r.height>=1.3)&&buffer(q,r)<.12)&&!doors.some(r=>buffer(q,r)<.09);
  function add(q){if(usable(q)){f.sockets.push(q);return true}return false}
  for(const r of dry){
   const dx=Math.min(.48,r.w*.26),dy=Math.min(.48,r.h*.26);
   const X=r.x+r.w,Y=r.y+r.h;
   const corners=[pt(X-dx,Y-dy),pt(r.x+dx,r.y+dy),pt(r.x+dx,Y-dy),pt(X-dx,r.y+dy)];
   const positions=corners.slice();
   for(const t of [.5,.25,.75]){
    positions.push(pt(X-dx,r.y+t*r.h),pt(r.x+dx,r.y+t*r.h),pt(r.x+t*r.w,Y-dy),pt(r.x+t*r.w,r.y+dy));
   }
   const goal=rank[r.type]<=5&&r.w*r.h>6?2:1;
   let first=null;
   for(const q of positions){
    if(first&&dist(first,q)<.55*Math.max(r.w,r.h))continue;
    if(add(q)){
     if(first||goal===1)break;
     first=q;
    }
   }
  }
  if(f.sockets.length<2){
   const mid=pt(f.w*.82,f.h*.24);
   const q=H.nearest(s,{...f,zones:reserved},mid,-1,.24);
   if(q&&!add(q)&&!f.sockets.length&&legal(q,true))f.sockets.push(q);
  }
  const selected=dry.filter(r=>rank[r.type]<=5);
  if(!selected.length)selected.push(...dry.slice(0,1));
  if(!selected.length)selected.push(priority[0]);
  for(const r of selected.slice(0,9)){
   const wanted=r.type==='bed'&&r.name==='主卧'?['bed','desk','single']:['desk','sofa','bed','single','dining','workbench'];
   const nearby=f.items.filter(i=>R.inRect(pt(i.x+i.w*.5,i.y+i.h*.5),r)&&wanted.includes(i.kind));
   const focus=nearby.sort((a,b)=>wanted.indexOf(a.kind)-wanted.indexOf(b.kind))[0];
   const desired=focus?pt(focus.x+focus.w*.5,focus.y+focus.h*.5):pt(r.x+r.w*.36,r.y+r.h*.58);
   const candidates=[desired];
   for(const x of [.28,.68,.5,.16,.84])for(const y of [.33,.64,.5,.2,.8])candidates.push(pt(r.x+r.w*x,r.y+r.h*y));
   const q=focus&&legal(desired,false)?desired:candidates.find(v=>legal(v,false)&&f.sockets.every(a=>dist(a,v)>.48))||candidates.find(v=>legal(v,false));
   if(q){
    const single=selected.length===1&&['dorm','studio'].includes(r.type);
    const title=single&&focus?.kind==='desk'?'学习桌':r.name;
    s.targets.push(H.target(f.id,q.x,q.y,title,r.weight));
    if(single){
     const bed=nearby.find(v=>v.kind==='bed'||v.kind==='single');
     const other=bed&&bed!==focus?pt(bed.x+bed.w*.5,bed.y+bed.h*.5):candidates.filter(v=>legal(v,false)).sort((a,b)=>dist(q,b)-dist(q,a))[0];
     if(other&&dist(q,other)>1.5)s.targets.push(H.target(f.id,other.x,other.y,r.type==='dorm'?'床边':'休息区'));
    }
   }
  }
  if(!s.targets.some(t=>t.floor===f.id)){
   const q=H.nearest(s,{...f,zones:doors},R.centroid(f.outline));
   if(q)s.targets.push(H.target(f.id,q.x,q.y,'常用点',1));
  }
 }
 function turn(f,targets){
  const rotate=q=>{[q.x,q.y]=[Math.max(0,f.h-q.y),q.x]};
  for(const r of [...f.rooms,...f.items]){
   rotate(r);
   r.x=Math.max(0,r.x-r.h);[r.w,r.h]=[r.h,r.w];
   if(r.kind)r.angle=(r.angle+90)%360;
  }
  for(const wall of f.walls){rotate(wall.a);rotate(wall.b)}
  for(const p of [...f.outline,...f.sockets,...targets])rotate(p);
  [f.w,f.h]=[f.h,f.w];
 }
 function install(s,p){
  const order=p.basement?[...s.floors.slice(1),s.floors[0]]:s.floors;
  for(let i=0;i<p.apCount;i++){
   const f=order[i%order.length];
   const same=s.aps.filter(a=>a.floor===f.id);
   const dry=f.rooms.filter(r=>!/厨房|卫浴|洗衣|车库/.test(r.name));
   const ref=dry.find(r=>/客厅|起居|书房|寝室|影音/.test(r.name))||dry[0]||f.rooms[0];
   const near=pt(ref.x+.84*ref.w,ref.y+.84*ref.h);
   const far=q=>same.length?Math.min(...same.map(a=>dist(q,a))):-dist(q,near);
   const possible=f.sockets.filter(q=>same.every(a=>dist(q,a)>=.8)&&R.freePosition(f,q,.24));
   const choices=possible.filter(q=>dry.some(r=>R.inRect(q,r)));
   const usable=choices.length?choices:possible;
   const apart=usable.filter(q=>!s.targets.some(t=>t.floor===f.id&&dist(t,q)<.70));
   const pool=apart.length?apart:usable;
   const mainRoom=same.length?[]:pool.filter(q=>R.inRect(q,ref));
   let q=(mainRoom.length?mainRoom:pool).sort((a,b)=>far(b)-far(a))[0];
   if(!q){
    q=H.nearest(s,{...f,zones:socketZones(f)},near,-1,.24);
    if(!q)throw Error('空间不足，未能选到空闲设备位置。请减少设备或家具数量。');
    f.sockets.push(q);
   }
   const name=!i?'主路由':'节点 '+(i+1),type=!i||s.floors.length>2?'wired':'mesh';
   s.aps.push(H.ap(f.id,q.x,q.y,name,type,!i?'main':'node-'+(i+1)));
  }
 }
 function make(input={}){
  const p={...spec,...input};
  validateSpec(p);
  const {w,h,area}=dimensions(p);
  const s=H.blank(w,h,p.name);
  s.floors=[];s.aps=[];
  const plans=occupants(p,area);
  plans.forEach((plan,index)=>{
   const {f,rooms}=floorplan(p,plan,Math.max(w,h),Math.min(w,h),index);
   s.floors.push(f);
   points(s,f,rooms);
   if(w<h)turn(f,s.targets.filter(t=>t.floor===f.id));
  });
  install(s,p);
  return H.validate(s);
 }

 // Per-floor mode uses the same wall, fixture and point generators as make().
 // Rows go from the lowest floor up. Only the first row can be a basement.
 // Each row's room counts and area are local, not cumulative.
 const counts=['bedrooms','halls','baths'];
 const levelName=(index,basement)=>basement&&index===0?'地下一层':cn(index+(basement?0:1))+'层';
 function defaultsFor(p,a){
  const plans=occupants(p,a);
  const rows=plans.map((list,i)=>({
   name:levelName(i,p.basement),area:a,
   bedrooms:list.filter(q=>['bed','studio','dorm'].includes(q.type)).length,
   halls:list.filter(q=>['living','dining'].includes(q.type)||q.name.startsWith('起居厅')).length,
   baths:list.filter(q=>q.type==='bath').length,
   shape:p.shape,wall:p.wall,slab:p.slab,rise:p.rise,w:p.w,h:p.h
  }));
  return {plans,rows};
 }
 function split(input={}){
  const p={...spec,...input};
  validateSpec(p);
  const a=dimensions(p).area;
  return defaultsFor(p,p.w==null?p.area/(p.areaMode==='each'?1:p.floors):a).rows;
 }
 function localPlan(p,a,i){
  const basement=p.basement&&i===0;
  if(/露台|天台/.test(p.name)&&!counts.some(k=>p[k]))return [zone('terrace','露台',2,1)];
  if(basement&&!p.bedrooms&&!p.halls){
   const plan=occupants({...p,floors:2,bedrooms:0,halls:0,baths:0},a)[0];
   for(let j=0;j<p.baths;j++)plan.push(zone('bath',p.baths>1?'卫浴 '+(j+1):'卫浴',1,.55));
   return plan;
  }
  const first=p.basement?1:0;
  return occupants({...p,basement:false,floors:1},a)[0].filter(q=>q.type!=='kitchen'||i===first);
 }
 // After a portrait rotation the stair is on the right. Reflect mismatched
 // levels to the reference side, reversing each wall so its door still opens
 // into the same room. World offsets then align every stair center exactly.
 function mirror(f,targets){
  for(const q of [...f.sockets,...targets])q.x=f.w-q.x;
  for(const p of f.outline)p.x=f.w-p.x;
  f.outline.reverse();
  for(const b of [...f.items,...f.rooms]){
   b.x=Math.max(0,f.w-b.x-b.w);
   if(b.kind)b.angle=(360-b.angle)%360;
  }
  for(const w of f.walls){
   [w.a,w.b]=[pt(f.w-w.b.x,w.b.y),pt(f.w-w.a.x,w.a.y)];
   for(const g of w.gaps)g.t=1-g.t;
  }
 }
 function checkLocalArea(q,a){
  if(a+1e-7<requiredArea(q,1))throw Error('本层面积不足以放下这些房间，请减少房间数或增加面积。');
 }
 function makeFloors(base={},specs){
  if(!Array.isArray(specs)||!specs.length||specs.length>6)throw Error('请按从低到高的顺序提供 1～6 行楼层参数。');
  if(Array.from(specs).some(q=>!q||typeof q!=='object'||Array.isArray(q)))throw Error('每层需要单独的一行参数。');
  const p={...spec,...base,floors:specs.length},d={...p};
  // A filled table may exceed the *whole-building* quick wizard limits.
  // Ignore a superseded total without weakening the limit on any single row.
  for(const [k,max] of [['bedrooms',12],['halls',6],['baths',8]]){
   if(specs.every(r=>r[k]!=null)&&(!Number.isInteger(d[k])||d[k]<0||d[k]>max))d[k]=0;
  }
  if(specs.every(r=>r.area!=null||r.w!=null||r.h!=null)&&!(d.area>0&&Number.isFinite(d.area)))d.area=100;
  validateSpec(d);
  const a=d.w!=null?d.w*d.h*(d.shape==='ell'?ellFraction:1):d.area/(d.areaMode==='each'?1:d.floors);
  const {rows,plans}=defaultsFor(d,a);
  const levels=specs.map((raw,i)=>{
   try{
    const row={...rows[i]};
    for(const k of Object.keys(row))if(raw[k]!==undefined)row[k]=raw[k];
    if(raw.area!=null&&raw.w==null&&raw.h==null)row.w=row.h=null;
    if((raw.w!=null)!==(raw.h!=null))throw Error('请同时给出宽度和进深。');
    if(typeof row.name!=='string'||!row.name.trim()||row.name.length>24)throw Error('名称应为 1～24 个字符。');
    if(/露台|天台/.test(row.name)&&!counts.some(k=>raw[k]))counts.forEach(k=>row[k]=0);
    const q={...p,...row,areaMode:'each'};
    validateSpec(q);
    const size=dimensions(q);
    const same=counts.every(k=>q[k]===rows[i][k])&&q.shape===d.shape&&Math.abs(size.area-a)<1e-6&&!/露台|天台/.test(q.name);
    // A split of an existing, valid uniform building preserves its allocation,
    // even when an empty basement leaves more rooms on its occupied floors.
    if(!same||a*d.floors<requiredArea(d))checkLocalArea(q,size.area);
    const plan=same?plans[i]:localPlan(q,size.area,i);
    return {...size,q,plan};
   }catch(e){throw Error('第 '+(i+1)+' 行 · '+e.message)}
  });
  const root=p.basement?1:0,ref=levels[root],portrait=ref.w<ref.h;
  const s=H.blank(ref.w,ref.h,p.name);s.floors=[];s.aps=[];
  levels.forEach(({w,h,q,plan},i)=>{
   try{
    const {f,rooms}=floorplan(q,plan,Math.max(w,h),Math.min(w,h),i);
    f.name=q.name;
    if(plan[0].type==='terrace')f.outer='glass';
    s.floors.push(f);
    points(s,f,rooms);
    const targets=s.targets.filter(t=>t.floor===f.id);
    if(w<h)turn(f,targets);
    if((w<h)!==portrait)mirror(f,targets);
   }catch(e){throw Error('第 '+(i+1)+' 行 · '+e.message)}
  });
  if(p.floors>1){
   const centers=s.floors.map(f=>{
    const st=f.items.find(q=>q.kind==='stairs');
    if(!st)throw Error('没有找到可对齐的楼梯位置，请检查各层尺寸。');
    return pt(st.x+st.w/2,st.y+st.h/2);
   });
   s.floors.forEach((f,i)=>{
    f.ox=centers[root].x-centers[i].x;
    f.oy=centers[root].y-centers[i].y;
   });
  }
  install(s,p);
  return H.validate(s);
 }

 // Recognize a list of explicitly numbered floors. A single description is
 // left to read(). Once a list is recognized, reject incomplete, duplicate,
 // or ambiguous rows instead of silently interpreting the first one alone.
 function readFloors(text){
  const raw=String(text??'').trim();
  if(!raw)return null;
  if(raw.length>500)throw Error('分层描述过长，请只保留面积和主要房间信息。');
  let norm=raw.normalize('NFKC').toLowerCase()
   .replace(/([0-9零〇一二两三四五六七八九十百千m])\s+(?=[0-9零〇一二两三四五六七八九十百千])/g,'$1,')
   .replace(/\s+/g,'').replace(/两/g,'二').replace(/[〇○]/g,'零')
   .replace(/[零一二三四五六七八九十百千]+(?:点[零一二三四五六七八九]+)?/g,chineseNumber)
   .replace(/平方米|平方公尺|平米|平方|m\^?2/g,'平').replace(/[×*✕乘]/g,'x')
   .replace(/每1([层楼])/g,'每$1').replace(/(?<!地下|负)(\d+)层地下室/g,'地下$1层');
  const marker=/(?:地下|负)\d+(?:层|楼)|地下室|b1(?:层|楼)?|底层|首层|首楼|顶层|顶楼|第?\d+(?:层(?!高)|楼(?!板)|f)/g;
  const headline=/(?:总共|合计|共计|共|总层数:?)(\d+)(?:层|楼)/g;
  const gross=/(?:总建筑面积|总面积|总计|合计|共计|共)(?:约为|约|为|是|:)?(\d+(?:\.\d+)?)(?:平|方)/g;
  const hasArea=t=>/\d+(?:\.\d+)?(?:平|方)|\d+(?:米|m)?x\d+|面积[:为]?\d+|(?:宽|进深|长)[:为]?\d+/.test(t);
  const remove=t=>t.replace(/[,，。;；、:：·/()（）+]/g,'');
  const stripped=norm.replace(headline,',').replace(gross,',');
  const labels=[...stripped.matchAll(marker)];
  if(labels.length<2){
   if((stripped.match(/\d+(?:\.\d+)?(?:平|方)/g)||[]).length>1)throw Error('发现多个面积，请标明每层，例如“一层90平，二层65平”。');
   return null;
  }
  // A basement plus a single building height still belongs to the uniform
  // wizard. Keep actual room lists here, even if all rows share one area.
  const shared=/(?:每[层楼]|单层|各层)(?:建筑面积|面积)?(?:约为|约|为|有|是|:)?(\d+(?:\.\d+)?)(?:平|方)/g;
  if(labels.length===2&&labels.filter(v=>/地下|负|^b1/.test(v[0])).length===1){
   const between=stripped.slice(labels[0].index+labels[0][0].length,labels[1].index);
   if(!/\d+(?:间|个)?(?:室|房|卧|厅|卫)|露台|天台/.test(between)&&
      !hasArea(between.replace(shared,','))&&stripped.split(marker).filter(hasArea).length<2&&
      (!hasArea(stripped)||/地上\d+[层楼]|另?[带含加]|(?:每[层楼]|单层|各层)(?!高)/.test(stripped)))return null;
  }
  const meta={};
  function take(t,k,re,fn){
   return t.replace(re,(...args)=>{
    if(k==='furnished'&&meta[k]===false)return ',';
    if(meta[k]!=null)throw Error('全屋总层数、总面积、层高或路由器数量请分别只写一次。');
    meta[k]=fn(args);return ',';
   });
  }
  norm=take(norm,'floors',headline,m=>+m[1]);
  norm=take(norm,'area',gross,m=>+m[1]);
  norm=take(norm,'each',shared,m=>+m[1]);
  norm=take(norm,'rise',/(?:每层高|全屋层高|各层层高|统一层高)(?:约为|约|为|:)?(\d+(?:\.\d+)?)(?:米|m)?/g,m=>+m[1]);
  if(/(?:全屋|合计|共计|总共|共)\d+(?:间|个)?(?:室|卧|房|厅|卫)/.test(norm))throw Error('分层描述请分别列出每层的室、厅、卫，不要再填写全屋房间总数。');
  norm=take(norm,'apCount',/(?:全屋|总共|共计|共)?(\d+)(?:个|台)(?:路由器?|设备|ap)/g,m=>+m[1]);
  norm=take(norm,'furnished',/(?:全屋)?(?:(?:无|不要|不含)家具|毛坯|空屋)/g,()=>false);
  const found=[...norm.matchAll(marker)];
  const parts=found.map((v,i)=>({tag:v[0],body:norm.slice(v.index+v[0].length,found[i+1]?.index)}));
  let prefix=norm.slice(0,found[0].index);
  if(parts.length>2&&/^\d+[层楼]$/.test(parts[0].tag)&&!hasArea(parts[0].body)&&
     !/\d+(?:室|房|卧|厅|卫)/.test(parts[0].body)){
   const intro=parts.shift();
   if(meta.floors!=null)throw Error('请只写一次总楼层数。');
   meta.floors=parseInt(intro.tag,10)+Number(prefix.endsWith('地上')&&parts.some(q=>/地下|负|^b1/.test(q.tag)));
   prefix+=intro.body;
  }
  if(parts.length>6)throw Error('分层草图最多支持 6 层，含地下一层。');
  if(meta.floors!=null&&meta.floors!==parts.length)throw Error('总层数与单独描述的楼层数量不一致。');
  for(const part of parts){
   const s=part.tag;
   if(/地下|负|^b1/.test(s)){
    if(/\d+/.test(s)&&Number(s.match(/\d+/)[0])!==1)throw Error('分层草图只支持地下一层。');
    part.index=0;
   }else{
    if(/^顶/.test(s)&&part!==parts.at(-1))throw Error('顶层请放在分层描述的最后。');
    part.index=/^顶/.test(s)?parts.length-Number(parts.some(q=>/地下|负|^b1/.test(q.tag))):Number(s.match(/\d+/)?.[0]||1);
    if(part.index<1||part.index>6)throw Error('地上楼层请用一层至六层标明。');
   }
  }
  parts.sort((a,b)=>a.index-b.index);
  const basement=parts[0].index===0;
  if(parts.some((v,i)=>v.index!==i+Number(!basement)))throw Error('请从一层开始逐层描述，楼层编号不能重复或跳过。');
  const base={...spec,name:cn(parts.length)+'层住宅',floors:parts.length,basement,apCount:meta.apCount??1,furnished:meta.furnished??true,rise:meta.rise??spec.rise};
  const settings=(t,result)=>{
   function one(key,re,fn){
    t=t.replace(re,(...m)=>{
     if(result[key]!=null)throw Error('同一层的'+({rise:'层高',shape:'户型',slab:'楼板',wall:'内墙'}[key])+'只能指定一次。');
     result[key]=fn(m);return ',';
    });
   }
   one('rise',/层高(?:约为|约|为|:)?(\d+(?:\.\d+)?)(?:米|m)?/g,m=>+m[1]);
   one('slab',/木楼板|轻楼板|加厚楼板|厚楼板|混凝土楼板/g,m=>m[0].includes('厚')?'heavy':m[0].includes('混凝土')?'concrete':'light');
   one('wall',/轻隔墙|轻质墙|玻璃墙|玻璃隔断|木隔断|木墙|金属隔断|砖墙|(?:钢筋)?混凝土墙|承重墙/g,m=>{
    const wall=m[0];
    return wall.startsWith('轻')?'light':wall.startsWith('玻璃')?'glass':wall.startsWith('木')?'wood':wall.startsWith('金属')?'metal':wall==='砖墙'?'brick':'concrete';
   });
   one('shape',/l[型形]|转角|拐角|狭长|长条形?|矩形|单间公寓|单间|小公寓|开间(?!宽)|宿舍|寝室/g,m=>{
    const term=m[0];
    return /l|角/.test(term)?'ell':/长/.test(term)?'long':/宿舍|寝室/.test(term)?'dorm':term==='矩形'?'rect':'studio';
   });
   return t;
  };
  const global={};
  prefix=settings(prefix,global);
  if(remove(prefix.replace(/我家|自建房|住宅|复式|别墅|跃层|地上|全屋|共/g,'')))throw Error('未能读懂楼层前的描述，请从“一层90平，二层65平”开始。');
  if(meta.rise!=null&&global.rise!=null)throw Error('全屋层高请只填写一次。');
  Object.assign(base,global);
  const specs=parts.map(({tag,body},i)=>{
   try{
    const row={};
    let t=settings(body,row);
    function one(key,re,fn){
     t=t.replace(re,(...m)=>{
      if(row[key]!=null)throw Error('同一层的尺寸或同类房间数请只写一次。');
      row[key]=fn(m);return ',';
     });
    }
    const terrace=/(?:屋顶)?露台|天台/.test(t);
    t=t.replace(/(?:屋顶)?露台|天台/g,',');
    one('area',/(?:建筑面积|面积)?(?:约为|约|为|:)?(\d+(?:\.\d+)?)(?:平|方)/g,m=>+m[1]);
    one('area',/面积(?:约为|约|为|:)?(\d+(?:\.\d+)?)/g,m=>+m[1]);
    one('w',/(\d+(?:\.\d+)?)(?:米|m)?x(\d+(?:\.\d+)?)(?:米|m)?/g,m=>{row.h=+m[2];return +m[1]});
    one('w',/(?:宽度?|横向|面宽|开间宽)[:为]?(\d+(?:\.\d+)?)(?:米|m)?/g,m=>+m[1]);
    one('h',/(?:长度?|进深|纵向|深度)[:为]?(\d+(?:\.\d+)?)(?:米|m)?/g,m=>+m[1]);
    for(const [key,term] of [['bedrooms','卧室|卧房|室|居室?|房|卧'],['halls','客厅|起居厅|厅'],['baths','卫生间|卫浴|卫']]){
     one(key,new RegExp('(\\d+)(?:个|间)?(?:'+term+')','g'),m=>+m[1]);
     one(key,new RegExp('(?:'+term+')(?:数|有|:)?(\\d+)(?:间|个)','g'),m=>+m[1]);
     one(key,new RegExp('(?:没有|无|不设)(?:'+term+')','g'),()=>0);
    }
    if(row.area==null&&row.w==null&&row.h==null&&meta.each!=null)row.area=meta.each;
    if(row.area==null&&row.w==null&&row.h==null)throw Error('请注明本层面积或宽 × 深。');
    if((row.w==null)!==(row.h==null))throw Error('请同时给出宽度与进深。');
    if(terrace&&counts.some(k=>row[k]))throw Error('露台层请单独描述，若只有部分为露台，可在生成后手动划分。');
    const unknown=remove(t.replace(/约|地上|设有|含|为|是|有|的|和|及|共|建筑/g,''));
    if(unknown)throw Error('未能识别“'+unknown.slice(0,18)+'”，请简写面积和室、厅、卫数量。');
    const name=levelName(i,basement)+(terrace?' · 露台':'');
    const out={name,w:null,h:null,shape:base.shape,wall:base.wall,slab:base.slab,rise:base.rise,bedrooms:0,halls:0,baths:0,...row};
    if(out.w!=null){
     const exact=out.w*out.h*(out.shape==='ell'?ellFraction:1);
     if(out.area!=null&&Math.abs(out.area-exact)>Math.max(.1,exact*.01))throw Error('面积和给出的宽度、进深不一致。');
     out.area=exact;
    }
    if(meta.each!=null&&Math.abs(out.area-meta.each)>Math.max(.1,out.area*.01))throw Error('本层面积与统一指定的每层面积不一致。');
    const p={...base,...out,areaMode:'each'};
    validateSpec(p);
    checkLocalArea(p,dimensions(p).area);
    return out;
   }catch(e){throw Error(tag+' · '+e.message)}
  });
  for(const k of ['area',...counts])base[k]=specs.reduce((sum,r)=>sum+r[k],0);
  if(meta.area!=null&&Math.abs(base.area-meta.area)>Math.max(.1,base.area*.01))throw Error('总面积与各层之和不一致。');
  return {base,specs};
 }

 // A composed opening example with a concrete spine and a glass kitchen door.
 function flat(){
  const s=H.blank(12.8,8.6,'三室一厅'),f=s.floors[0];
  function wall(x,y,X,Y,mat,...doors){
   const a=pt(x,y),b=pt(X,Y);
   f.walls.push(H.wall(a,b,mat,doors.map(([offset,width,kind='open'])=>({t:offset/dist(a,b),width,kind}))));
  }
  wall(4.4,0,4.4,8.6,'concrete',[3.12,.94,'door'],[4.65,.98]);
  wall(0,3.8,7.3,3.8,'brick',[6.5,.95]);
  wall(7.3,0,7.3,3.8,'brick');
  wall(10.3,3.8,10.3,0,'glass',[1.24,1.18]);
  wall(10.3,3.8,12.8,3.8,'brick');
  wall(4.4,6.1,6.5,6.1,'brick',[1.38,.83,'door']);
  wall(6.5,6.1,6.5,8.6,'light');
  f.rooms=[
   ['主卧',0,0,4.4,3.8,2],['书房',4.4,0,2.9,3.8,3],['餐区',7.3,0,3,3.8],
   ['厨房',10.3,0,2.5,3.8],['次卧',0,3.8,4.4,4.8],['卫浴',4.4,6.1,2.1,2.5],['客厅',6.5,3.8,6.3,4.8,2]
  ].map(([name,x,y,w,h,weight=1])=>({name,x,y,w,h,weight}));
  f.items=[
   ['bed',.61,.28,1.92,2.22],['closet',3.49,.23,.65,2.05,90],
   ['desk',4.75,.27,2.14,1.04],['bookshelf',4.67,1.76,.39,1.57,270],
   ['dining',7.8,.53,1.97,1.83],['plant',9.43,2.83,.56,.56],
   ['counter',11.92,.27,.66,1.95,90],['fridge',10.57,.21,.81,.8],['oven',11.95,2.92,.65,.65],
   ['bed',.52,6.08,1.88,2.21,180],['closet',.28,4.09,2.23,.61],['plant',3.39,7.54,.71,.71],
   ['sofa',7.3,5.13,1.07,2.8,270],['table',9.32,5.84,.8,1.33,90],['tv',12.09,5.08,.46,2.13,90],
   ['plant',11.47,4.14,.7,.7],['bath',4.63,6.89,.65,1.41],['sink',5.65,7.8,.61,.53,180],['toilet',5.66,7.06,.62,.49,90]
  ].map(([kind,x,y,w,h,angle=0])=>C.make(kind,x,y,{w,h,angle}));
  f.sockets=[[.39,1.13],[2.62,3.42],[4.72,5.76],[6.84,1.96],[8.25,3.26],[9.18,8.15],[11.8,7.42],[3.52,5.83]].map(([x,y])=>pt(x,y));
  s.aps=[H.ap(f.id,11.8,7.42,'主路由','wired','main')];
  s.targets=[[1.58,1.02,'主卧床头'],[5.88,.94,'书房电脑',3],[1.41,7.52,'次卧'],[7.83,6.6,'客厅沙发',2]]
   .map(([x,y,name,weight=1])=>H.target(f.id,x,y,name,weight));
  return H.validate(s);
 }
 const examples=[
  ['flat','三室一厅','110 m² · 混凝土主墙、两间卧室与独立书房',null],
  ['duplex','两层复式','168 m² · 上层卧室，楼梯开口与无线节点',{area:168,floors:2,bedrooms:4,halls:2,baths:2,apCount:2}],
  ['villa','三层自建房','每层 120 m² · 六室两厅三卫，分层有线接入',{floors:3,area:120,areaMode:'each',bedrooms:6,halls:2,baths:3,wall:'concrete',apCount:3}],
  ['studio','单间公寓','35 m² · 起居区、独立厨房和卫浴',{area:35,bedrooms:1,halls:0,baths:1,shape:'studio',wall:'light'}],
  ['dorm','四人宿舍','24 m² · 两组上下铺、学习区与独立卫浴',{w:5.6,h:4.3,bedrooms:1,halls:0,baths:1,shape:'dorm',wall:'light'}],
  ['long','狭长户型','18 × 5.2 m · 长距离与多重墙面',{w:18,h:5.2,shape:'long',bedrooms:3,halls:2,baths:1}],
  ['ell','L 形转角','124 m² · 外墙凹口与背后房间',{area:124,shape:'ell',bedrooms:3,halls:2,baths:2}],
  ['basement','带地下车库','160 m² · 含地下一层、储物间和影音室',{area:160,floors:2,basement:true,bedrooms:2,halls:1,baths:1,apCount:2,slab:'heavy'}],
  ['mesh','大平层组网','186 m² · 两台设备与无线回程',{area:186,shape:'long',bedrooms:4,halls:2,baths:2,apCount:2}]
 ];
 const presets=Object.freeze(examples.map(([key,name,description])=>Object.freeze({key,name,description})));
 function preset(key='flat'){
  const found=examples.find(q=>q[0]===key);
  if(!found)throw Error('没有找到该示例户型。');
  return key==='flat'?flat():make({name:found[1],...found[3]});
 }
 return {spec,shapes,presets,read,make,preset,split,makeFloors,readFloors};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Layout;
