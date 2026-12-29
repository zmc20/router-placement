'use strict';
// Execute the same scripts as the single-file bundle in an isolated JS context.
// This verifies controller transitions; it is separate from the real browser test.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),test=require('node:test');
const {files,worker}=require('../build.cjs');
const src=n=>fs.readFileSync(path.join(__dirname,'..','src',n+'.js'),'utf8');
function session(){
 const nodes=new Map(),storage=new Map(),download=[],tasks=new Map(),handlers={},messages=[],workers=[];
 let serial=0,consent=true;
 const graphics=new Proxy({filter:'none',imageSmoothingQuality:'medium',measureText:t=>({width:String(t).length*10}),createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),createLinearGradient:()=>({addColorStop(){}}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(255)})},{get:(o,k)=>o[k]??(()=>{})});
 function element(id){
  const el={id,dataset:{},style:{},width:0,height:0,clientWidth:560,clientHeight:365,scrollTop:0,hidden:false,
   setAttribute(){},getBoundingClientRect:()=>({x:0,y:0,left:0,top:0,width:560,height:365}),
   classList:{toggle(){}},addEventListener(n,fn){handlers[id+':'+n]=fn},setPointerCapture(){},getContext(){return graphics},
   toBlob(fn,mime){fn(new Blob(['test'],{type:mime}))},toDataURL(){return 'data:image/png;base64,'+'i'.repeat(64)},scrollIntoView(){},reportValidity(){return true},
   focus(){},select(){},appendChild(){},click(){},remove(){},showModal(){el.open=true},close(){el.open=false},
   querySelector(q){return q[0]==='#'?$(q.slice(1)):q.startsWith('[data-field')?$(q.slice(13,-2)):null},
   querySelectorAll(){return []},innerHTML:'',value:'',
   get valueAsNumber(){return el.value===''?NaN:Number(el.value)}
  };
  return el;
 }
 function $(id){if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id)}
 function parseInputs(html){
  // Only model the owned controls needed by these state tests; actual HTML
  // rendering and native form validity are covered by browser.js.
  for(const match of html.matchAll(/<input\b[^>]+>|<select\b[^>]+>[\s\S]*?<\/select>/g)){
   const raw=match[0],name=raw.match(/data-field="([^"]+)"/)?.[1]??raw.match(/id="([^"]+)"/)?.[1];
   if(!name)continue;
   const q=$(name);q.dataset.field=name;
   q.type=raw.startsWith('<select')?'select-one':raw.match(/type="([^"]+)"/)?.[1]||'text';
   q.value=raw.match(/<option value="([^"]*)" selected/)?.[1]??raw.match(/value="([^"]*)"/)?.[1]??'';
   q.checked=raw.includes(' checked');q.disabled=raw.includes(' disabled');
  }
 }
 for(const id of ['dialogBody','levelRows','traceFurnitureList']){
  Object.defineProperty($(id),'innerHTML',{get(){return this.html},set(t){this.html=t;parseInputs(t)}});
 }
 const submit=()=>handlers['dialogBody:submit']({preventDefault(){},stopPropagation(){}});
 const local=k=>handlers['dialogBody:click']({target:{closest:()=>({dataset:{act:'local:'+k}})},preventDefault(){},stopPropagation(){}});
 const enter=(k,x)=>{const input=$(k);input.value=String(x);handlers['dialogBody:input']({target:input,stopPropagation(){}})};
 const point=(k,x,y)=>$(k).onpointerdown({preventDefault(){},clientX:x,clientY:y,currentTarget:$(k)});
 $('popup').hidden=true;
 const document={body:element('body'),querySelector:selector=>selector==='#dialog'?$('dialog'):null,
  querySelectorAll:q=>q==='script[data-worker]'?worker.map(n=>({textContent:src(n)})):[],getElementById:$,createElement:element,addEventListener(n,fn){handlers[n]=fn}};
 const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const sandbox={console,document,devicePixelRatio:1,window:{innerWidth:1340,devicePixelRatio:1,addEventListener(n,f){handlers['window:'+n]=f},localStorage,confirm:t=>{messages.push(t);return consent}},
  innerWidth:1340,innerHeight:880,clearTimeout(i){tasks.delete(i)},setTimeout(f){tasks.set(++serial,f);return serial},requestAnimationFrame(f){tasks.set(++serial,f);return serial},cancelAnimationFrame(){},
  ResizeObserver:class{observe(){}},Worker:class{constructor(){workers.push(this)}postMessage(d){this.input=d}terminate(){this.dead=true}},
  Image:class{},URL:{createObjectURL(b){download.push(b);return 'memory'},revokeObjectURL(){}},Blob};
 vm.createContext(sandbox);
 for(const n of files.filter(n=>n!=='app'))vm.runInContext(src(n),sandbox,{filename:n+'.js'});
 const hook='globalThis.test={A,go,change,historyStep,store,openFile,get data(){return s},get v(){return v},get stats(){return stat},get panel(){return panel.innerHTML},get dialog(){return dialog},get undo(){return undo},get redo(){return redo}};';
 vm.runInContext(src('app').replace(' boot();',' boot();'+hook),sandbox,{filename:'app.js'});
 const t=sandbox.test;
 const run=code=>vm.runInContext(code,sandbox);
 const tick=()=>{const a=Array.from(tasks);tasks.clear();for(const [,fn] of a)fn()};
 const click=(p,from=null)=>{
  const pos=t.A.map.screen(p),e=q=>({pointerId:1,button:0,pointerType:'mouse',clientX:q.x,clientY:q.y});
  handlers['map:pointerdown'](e(from?t.A.map.screen(from):pos));
  if(from)handlers['map:pointermove'](e(pos));handlers['map:pointerup'](e(pos));
 };
 return {t,run,tick,click,storage,download,workers,messages,$,handlers,point,submit,local,enter,allow:v=>consent=v};
}
test('全屋面板、9 个预设、4 个标签、各类详情均有有效内容',()=>{
 const {t,run,$}=session();
 assert.match(t.panel,/全屋预测/);
 for(const key of run('Layout.presets.map(t=>t.key)')){
  t.go('preset:'+key);
  for(const tab of ['view','edit','devices','data']){
   t.go('tab:'+tab);assert.equal(t.v.tab,tab);assert.doesNotMatch(t.panel,/undefined|NaN|Infinity/);
  }
  t.go('mode:stack');assert.equal(t.v.mode,'stack');
  t.go('floor:0');
  for(const k of ['aps','targets','rooms','walls','items','sockets']){
   const objects=t.data[k]||t.data.floors[0][k];if(!objects.length)continue;
   t.go('pick:'+k+':0');assert.equal(t.v.sel?.kind,k);assert.match(t.panel,/data-field/);
   assert.doesNotMatch(t.panel,/undefined|NaN|Infinity/);t.go('back');
  }
  t.go('path:0');if(t.data.targets.length)assert.match(t.panel,/沿途损耗/);t.go('back');
  assert.doesNotMatch($('toast').textContent||'',/is not|undefined|Cannot/);
 }
});
test('完整数据交易，可撤销楼层修改与项目切换',()=>{
 const {t,run,allow}=session();const first=t.data;
 t.go('preset:duplex');assert.equal(t.data.floors.length,2);
 const second=t.data;
 t.go('floor:1');t.change('floor.name','阁楼');assert.equal(t.A.f.name,'阁楼');
 t.go('undo');assert.equal(t.data,second);assert.equal(t.v.floor,second.floors[1].id);
 t.go('undo');assert.equal(t.data,first);t.go('redo');assert.equal(t.data,second);
 allow(false);t.go('preset:studio');assert.equal(t.data,second);
 allow(true);t.go('preset:dorm');assert.equal(t.data.floors.length,1);
 assert.ok(run('Home.validate(test.data)'));
});
test('画墙、添门、连画端点、重叠拒绝、退回上一步',()=>{
 const {t,run,click,$}=session();
 t.A.replace(run('Home.blank(10,8)'));t.go('tool:walls');
 click({x:3,y:0});click({x:3,y:8});assert.equal(t.A.f.walls.length,1,$('toast').textContent);
 t.go('back');t.go('tool:gaps');click({x:3,y:4});
 assert.equal(t.A.f.walls[0].gaps.length,1);
 t.go('tool:gaps');click({x:3,y:4});assert.equal(t.A.f.walls[0].gaps.length,1);
 assert.match($('toast').textContent,/重叠/);t.go('undo');assert.equal(t.A.f.walls[0].gaps.length,0);
});
test('设备锁定与禁止手动压墙，用户拒绝自动修复时保留原项目',()=>{
 const {t,run,click,allow,$}=session();t.A.replace(run('Home.blank(10,8)'));const s=t.data;allow(false);
 t.go('tool:walls');click({x:5,y:0});click({x:5,y:8});assert.equal(t.data,s);
 allow(true);click({x:5,y:8});assert.equal(t.A.f.walls.length,1);
 t.go('back');t.go('pick:aps:0');const fixed=t.data;
 assert.throws(()=>t.change('obj.x',5),/墙/);assert.equal(t.data,fixed);
 t.change('obj.locked',true);assert.match(t.panel,/锁定位置/);assert.equal(t.data.aps[0].locked,true);
 assert.throws(()=>t.change('obj.x',7),/锁/);
});
test('草稿默认关闭，手动保存下载可还原的 JSON',async()=>{
 const {t,run,storage,download}=session();t.go('preset:ell');t.store.flush();assert.equal(storage.size,0);
 t.go('save');const doc=JSON.parse(await download.at(-1).text());assert.equal(doc.name,t.data.name);assert.equal(doc.version,2);
 t.store.set(true);t.A.schedule();t.store.flush();assert.equal(storage.size,2);t.store.set(false,true);t.store.flush();assert.equal(storage.size,0);
});
test('混合示例与真实读数先确认，批次绑定到名称，切换频段清空选择',()=>{
 const {t,run,allow}=session();t.go('tab:data');t.go('practice');assert.ok(t.data.samples.length>=8);
 const merge=batch=>run('Measure.merge(test.data,[Home.reading(test.data,0,{x:1,y:1,floor:test.v.floor},-70,{batch:'+JSON.stringify(batch)+'})])');
 allow(false);t.A.merge(merge('B'));assert.ok(t.data.samples.every(r=>r.demo));
 allow(true);t.A.merge(merge('B'));t.A.merge(merge('C'));
 t.change('v.from','B');t.change('v.to','C');t.A.merge(merge('A'));assert.equal(t.v.from,'B');assert.equal(t.v.to,'C');
 t.go('set:band:6');assert.equal(t.v.from,'');assert.equal(t.v.to,'');assert.equal(t.data.band,6);
});
test('后台搜索、取消晚到的回调、方案应用和撤销',()=>{
 const {t,run,workers,$}=session();const src=t.data;
 t.go('run');const w=workers.at(-1);assert.ok(t.v.busy,$('toast').textContent);t.go('cancel');assert.ok(w.dead);
 t.go('run');w.onmessage({data:{result:{}}});assert.ok(t.v.busy);assert.equal(t.v.results,null);
 const result=run("PlanSearch.run(test.data,{goal:'area'})");
 workers.at(-1).onmessage({data:{result}});assert.match(t.panel,/前后比较/);assert.equal(t.data,src);
 t.go('original');assert.equal(t.A.m.coverage,t.stats.coverage);t.go('proposed');t.go('apply');assert.ok(t.stats.coverage>90);
 t.go('undo');assert.equal(t.data,src);
});
test('试加有线与无线，方案只在确认后写入',()=>{
 const {t,run,workers}=session();t.go('preset:duplex');t.v.scope='add';t.go('run');
 const result=run("PlanSearch.extend(test.data,{goal:'area',floor:test.v.floor})");
 workers.at(-1).onmessage({data:{result}});assert.equal(t.A.aps.length,3);assert.equal(t.data.aps.length,2);
 t.go('choice:1');t.go('apply');assert.equal(t.data.aps.length,3);t.go('undo');assert.equal(t.data.aps.length,2);
});
test('名称转义，避免底图和项目名成为 HTML',()=>{
 const {t,run,$}=session();const h='<img src=x onerror=foo()>';
 t.change('global.name',h);assert.equal($('projectName').textContent,h);t.go('pick:aps:0');t.change('obj.name','<script>123');
 t.go('tab:devices');assert.doesNotMatch(t.panel,/<script>/);assert.match(t.panel,/&lt;script&gt;/);
});

test('直接提交文字先预览，第二次生成保留手改参数',()=>{
 const {t,enter,$,submit,local}=session();t.go('new');
 assert.equal($('dialog').open,true,$('toast').textContent);
 enter('description','两层复式，总面积168平，四室两厅两卫，2台路由器');submit();
 assert.equal($('dialog').open,true);
 assert.equal(+$('floors').value,2,$('dialogError').textContent);assert.equal(+$('area').value,168);assert.equal(+$('apCount').value,2);
 enter('area',190);submit();assert.equal($('dialog').open,false,$('dialogError').textContent);
 assert.equal(t.data.floors.length,2);assert.equal(t.data.aps.length,2);
 const f=t.A.f;assert.ok(Math.abs(f.w*f.h-95)<.15);
});
test('项目与工具对话框均可生成，内容没有缺失参数',()=>{
 const {t,enter,$,submit,local}=session();t.go('preset:duplex');
 for(const cmd of ['examples','new','blank','palette','levels','resize','constraints','align','floorAdd','moreAP','scenarios','export','privacy','help','fieldHelp','rename','tune']){
  t.go(cmd);assert.equal($('dialog').open,true,cmd+' '+$('toast').textContent);
  assert.doesNotMatch($('dialogBody').innerHTML,/undefined|NaN|Infinity/);
  assert.doesNotMatch($('toast').textContent||'',/is not|undefined|Cannot/);t.dialog.close();
 }
 t.go('tune');enter('cut',-72);submit();assert.equal(t.data.threshold,-72);
 t.go('floorAdd');enter('name','阁楼');submit();assert.equal(t.A.f.name,'阁楼',$('dialogError').textContent);
});
test('切换后保留设备 ID 与叠看层 ID，不用易变的排序序号',()=>{
 const {t,run}=session();
 t.A.replace(run('Layout.preset("villa")'));const base=t.data,tx=base.aps[1].id,other=base.floors[1].id;
 t.v.dataAP=1;t.v.ghost='1';t.go('shiftUp:1');assert.equal(t.data.floors[+t.v.ghost].id,other);
 t.dialog.close();t.go('pick:aps:1');t.go('primary');
 assert.equal(t.data.aps[0].id,tx);assert.equal(t.data.aps[t.v.dataAP].id,tx);
 t.go('tab:data');t.dialog.csv('1,1,-60');const prior=t.data.samples.length;
 run('test.dialog');assert.equal(t.data.samples.length,prior);
});
test('修改后的草稿已清除再切换时仍要提醒，没有自动放行',()=>{
 const {t,allow,messages,run}=session();
 t.change('global.name','我的未备份项目');t.store.set(true);t.A.schedule();t.store.flush();
 t.store.set(false,true);allow(false);const ok=t.A.replace(run('Home.blank()'));
 assert.equal(ok,false);assert.match(messages.at(-1),/还没有保存/);
 assert.equal(t.data.name,'我的未备份项目');
});
test('隐私框打开期间若草稿发生变化，不删除也不下载旧版本',()=>{
 const {t,storage,$,local,download}=session();
 t.store.set(true);t.A.schedule();t.store.flush();
 const key=Array.from(storage.keys()).find(q=>q.endsWith('draft'));
 t.go('privacy');const raw=JSON.parse(storage.get(key));raw.token+='external';
 storage.set(key,JSON.stringify(raw));local('off');assert.ok(storage.has(key));assert.match($('dialogError').textContent,/变动/);
 const n=download.length;local('raw');assert.equal(download.length,n);
});
test('导入锁定压墙的项目时先征求同意，只修复副本且重新锁定',async()=>{
 const {t,run,allow,messages}=session();
 const doc=run('Home.blank(10,8)');doc.aps[0].locked=true;
 doc.floors[0].walls=[run('Home.wall({x:5,y:0},{x:5,y:8})')];
 const file={size:100,text:async()=>JSON.stringify(doc)};
 const prev=t.data;allow(false);await t.openFile(file,'json');assert.equal(t.data,prev);
 allow(true);await t.openFile(file,'json');assert.equal(t.data.aps[0].locked,true);assert.notEqual(t.data.aps[0].x,5);
 assert.equal(doc.aps[0].x,5);assert.ok(messages.some(q=>q.includes('临时解锁')));
});
test('未闭合的轮廓不因重复点选楼层或标签而消失',()=>{
 const {t,click,allow}=session();t.go('tool:outline');
 for(const p of [{x:.5,y:.5},{x:12,y:.5},{x:11,y:8},{x:.5,y:8}])click(p);
 const prev=t.v.points.length;assert.equal(prev,4);
 t.go('floor:0');t.go('tab:edit');t.go('mode:plan');assert.equal(t.v.points.length,4);
 allow(false);t.go('tool:walls');assert.equal(t.v.points.length,4);
 allow(true);t.go('back');assert.equal(t.v.points.length,0);
});
test('从 L 形轮廓外拖墙失败时没有遗留非法起点',()=>{
 const {t,click,run}=session();t.A.replace(run('Layout.preset("ell")'));t.go('tool:walls');
 const f=t.A.f,limit=f.w*.9,p={x:limit,y:f.h*.8};const n=f.walls.length;
 click({x:2,y:p.y},p);assert.equal(t.v.points.length,0);assert.equal(t.A.f.walls.length,n);
});
test('底图预览宽度缩半后仍能正确应用两点比例尺',()=>{
 const {t,point,enter,$,submit}=session();
 $('photoPreview').clientWidth=560;$('photoPreview').clientHeight=365;
 t.dialog.photo({naturalWidth:1200,naturalHeight:800},true);
 $('photoPreview').clientWidth=280;
 const k=Math.min(548/1200,353/800);
 point('photoPreview',(280-300*k)/2,182.5);
 const k2=Math.min(268/1200,353/800);
 point('photoPreview',140+300*k2,182.5);
 enter('len',6);assert.match($('scaleStatus').textContent,/12 × 8/);
 submit();assert.equal(t.A.f.w,12);assert.equal(t.A.f.h,8);
});
test('读数、CSV 预览与测点编号均匹配当前设备，空值拒绝',()=>{
 const {t,submit,$,enter}=session();t.go('tab:data');
 const p={x:1,y:1,z:1.2,floor:t.v.floor};t.A.record(p);
 enter('site','A');enter('value',-63);submit();assert.equal(t.data.samples[0]?.site,'A',$('dialogError').textContent);
 t.dialog.csv('x_m,y_m,rssi_dbm\n1,1,-69\n2,2,-65');assert.equal($('confirm').disabled,false,$('csvStatus').innerHTML);
 submit();assert.equal(t.data.samples.length,3);t.dialog.csv('x_m,y_m,rssi_dbm\n1,1,65');assert.equal($('confirm').disabled,true);
});

test('逐层描述、预览、独立面积与房间、加减顶层的操作保持一致',()=>{
 const {t,$,submit,enter,local}=session();
 t.go('new');enter('description','底层90平两室一厅，二层65平三室，三层35平露台');local('parse');
 assert.equal(+$('r0_area').value,90,$('dialogError').textContent);
 assert.equal(+$('r1_bedrooms').value,3);assert.equal(+$('r2_area').value,35);
 assert.ok($('wholeHouse').disabled);assert.match($('sizes').innerHTML,/190 m²/);
 local('add');assert.equal(+$('r3_area').value,35);local('pop');enter('r1_area',75);
 submit();assert.equal(t.data.floors.length,3,$('dialogError').textContent);
 assert.match(t.data.floors[2].name,/露台/);
 assert.ok(Math.abs(t.data.floors[1].w*t.data.floors[1].h-75)<.2);
});
test('一处填 3 个读数，换批次复测后坐标和高度一致',()=>{
 const {t,$,submit,enter,run}=session();
 const p={x:2.15,y:1.75,z:1.25,floor:t.v.floor};t.A.record(p);
 enter('value',-60);enter('value2',-61);enter('value3',-62);enter('site','A');submit();
 assert.equal(t.data.samples.length,3);t.change('v.batch','移动后');t.go('repeat:0');
 assert.equal($('site').value,'A');assert.equal(+$('z').value,p.z);
 enter('value',-63);enter('value2',-65);enter('value3',-64);submit();
 assert.equal(t.data.samples.length,6,$('dialogError').textContent);
 assert.equal(run("Measure.paired(test.data,0,'第一批','移动后').delta"),-3);
});

test('设施搜索支持俗称、改类别和未找到时自定义，手机选择后能放下',()=>{
 const {t,$,run,local,enter,click}=session();
 run('window.innerWidth=390');
 t.go('palette');enter('facilitySearch','马桶');
 assert.match($('photos').innerHTML,/坐便器/);assert.equal($('resultCount').textContent,'找到 1 项');
 enter('facilitySearch','承重柱');assert.match($('photos').innerHTML,/混凝土柱/);
 enter('facilitySearch','电梯');assert.match($('photos').innerHTML,/电梯井/);
 enter('facilitySearch','<未知项>');assert.equal($('photos').innerHTML,'');
 assert.match($('resultCount').textContent,/自定义/);
 local('g0');assert.equal($('facilitySearch').value,'');assert.match($('photos').innerHTML,/双人床/);
 t.dialog.close();t.go('pickItem:custom');const n=t.A.f.items.length;click({x:4.98,y:5.22});
 assert.equal(t.A.f.items.length,n+1,$('toast').textContent);assert.equal(t.A.f.items[n].kind,'custom');
 assert.equal(t.A.f.items[n].block,true);assert.equal(run('Catalog.loss(test.A.f.items.at(-1),5)'),0);
});
test('户型检查从一楼定位到二楼对应设施，保留用户原项目',()=>{
 const {t,run,$,local}=session();t.go('preset:duplex');
 const out=run("(()=>{const b=Home.clone(test.data),f=b.floors[1],wall=f.walls[0];let x=(wall.a.x+wall.b.x)/2,y=(wall.a.y+wall.b.y)/2;f.items.push(Catalog.make('fridge',x-.2,y-.2,{w:.4,h:.4}));return Home.validate(b)})()");
 t.A.replace(out);const initial=t.data;t.go('audit');
 assert.match($('dialogBody').innerHTML,/横跨内墙/);
 local('check0');assert.equal(t.data,initial);assert.equal(t.v.floor,out.floors[1].id);
 assert.equal(t.v.sel.kind,'items');assert.equal(t.v.sel.i,out.floors[1].items.length-1);
});
test('把实际后台脚本发给独立 JS 工作线程，对比、切换、采用及撤销不串位',async()=>{
 const {Worker}=require('node:worker_threads');
 const {t,run,workers,download,submit,$}=session();const before=t.data;
 t.go('decision');assert.equal($('scope').value,'compare');
 submit();assert.ok(t.v.busy,$('dialogError').textContent);
 const w=workers.at(-1),blob=download.at(-1);
 assert.equal(w.input.opt.decide,true);assert.equal(blob.type,'text/javascript');
 const host="const {parentPort}=require('node:worker_threads');globalThis.self=globalThis;globalThis.postMessage=v=>parentPort.postMessage(v);";
 const forward="\nparentPort.on('message',data=>self.onmessage({data}));";
 const code=host+"\n{const module=undefined;\n"+await blob.text()+"\n}"+forward;
 const thread=new Worker(code,{eval:true});
 const progress=[];
 try{
  await new Promise((resolve,reject)=>{
   const limit=setTimeout(()=>reject(Error('工作线程超时')),45000);
   thread.on('error',e=>{clearTimeout(limit);reject(e)});
   thread.on('message',data=>{
    if(data.n!=null)progress.push(data.n);
    try{w.onmessage({data});if(data.err)throw Error(data.err);
     if(data.result){clearTimeout(limit);resolve()}}
    catch(e){clearTimeout(limit);reject(e)}
   });
   thread.postMessage(w.input);
  });
 }finally{await thread.terminate()}
 assert.ok(w.dead);assert.equal(t.data,before);assert.equal(t.v.busy,false);
 assert.equal(t.v.results.ranked.length,3);assert.ok(progress.length);
 assert.equal(progress.at(-1),t.v.results.checks);
 assert.match(t.panel,/只挪现有设备/);assert.match(t.panel,/原位加无线中继/);assert.match(t.panel,/最近标记插座/);
 t.go('choice:'+t.v.results.ranked.findIndex(q=>q.route==='mesh'));assert.equal(t.A.aps.length,2);
 t.go('original');assert.equal(t.A.aps.length,1);t.go('proposed');t.go('apply');
 assert.equal(t.data.aps.length,2);assert.equal(t.data.aps[1].type,'mesh');
 t.go('undo');assert.equal(t.data,before);
});

test('打开即可看见示例、建房和选址入口，查点时也能直接开始',()=>{
 const {t,$,workers}=session();
 assert.match(t.panel,/正在体验示例/);assert.match(t.panel,/导入户型图/);
 t.go('openFiles');assert.match($('dialogBody').innerHTML,/户型图片.*JSON.*CSV/s);t.dialog.close();
 t.go('path:0');assert.match($('footActions').innerHTML,/自动选址/);assert.match(t.panel,/模型估算/);
 t.go('run');assert.equal(workers.length,1);assert.equal($('autoPlace').disabled,true);
 t.go('cancel');assert.equal($('autoPlace').disabled,false);
});
test('导入图纸逐步定标，避免误把图片当作已有墙体，允许用户明确选择开放空间',()=>{
 const {t,$,point,enter,submit,workers}=session();
 t.dialog.photo({naturalWidth:1200,naturalHeight:800},true);
 assert.equal($('dest').value,'blank');assert.equal($('confirm').disabled,true);
 point('photoPreview',110,160);assert.match($('scaleHint').textContent,/另一端/);
 point('photoPreview',330,160);assert.match($('scaleHint').textContent,/实际米数/);assert.equal($('confirm').disabled,true);
 enter('len',5);assert.equal($('confirm').disabled,false);submit();
 assert.equal(t.A.f.walls.length,0);assert.equal(t.A.f.items.length,0);assert.match(t.panel,/接下来标出墙/);
 t.go('run');assert.equal(workers.length,0);assert.match($('dialogBody').innerHTML,/先确认图里的墙/);
 t.dialog.close();t.go('runOpen');assert.equal(workers.length,1);t.go('cancel');
 t.go('undo');assert.match(t.panel,/正在体验示例/);
});
// Exercise the UI with fixed candidates, independently of pixel classification.
function furniturePreview(withWall=false){
 const ui=session(),{t,run,point,enter,submit,$,handlers}=ui;
 run(`Vault.loadImage=async()=>({naturalWidth:1200,naturalHeight:800});
  FurnitureReader.detect=f=>[
   {item:Catalog.make('bed',1,1),likely:true,score:.97},
   {item:Catalog.make('sofa',3.5,1),likely:false,score:.85}
  ].filter(({item})=>!f.items.some(r=>r.x===item.x&&r.y===item.y));`);
 if(withWall)run("PlanReader.detect=()=>({walls:[Home.wall({x:8,y:0},{x:8,y:3})],rooms:[],exterior:[]})");
 t.dialog.photo({naturalWidth:1200,naturalHeight:800},true);
 point('photoPreview',110,160);point('photoPreview',330,160);enter('len',5);submit();
 const change=(key,value)=>{
  const target=$(key);
  if(target.type==='checkbox')target.checked=value;else target.value=value;
  handlers['dialogBody:change']({target,stopPropagation(){}});
 };
 return {...ui,change};
}
test('无内墙也能选家具，批量操作和恢复推荐只修改预览，确认后选址避开已选床位',()=>{
 const {t,run,$,local,change,submit}=furniturePreview();
 const selection=()=>[$('itemKeep0').checked,$('itemKeep1').checked];
 assert.equal($('traceFurnitureList').hidden,false);
 assert.deepEqual(selection(),[true,false]);
 local('all');assert.deepEqual(selection(),[true,true]);
 local('none');assert.deepEqual(selection(),[false,false]);
 change('itemKind1','closet');assert.deepEqual(selection(),[false,true]);
 local('recommended');assert.deepEqual(selection(),[true,false]);
 assert.equal($('itemKind1').value,'sofa');
 assert.equal(t.A.f.items.length,0);
 submit();
 assert.equal(t.v.firstPin,true);assert.equal(t.A.f.walls.length,0);
 assert.deepEqual(Array.from(t.A.f.items,r=>r.kind),['bed']);
 assert.match(run("PlanSearch.review(test.data,{floor:test.A.f.id,x:2,y:2},test.data.aps,0).blocked"),/床/);
});
test('家具改类自动选中，保留占地并使用新高度，保存后可再次改类和撤销',()=>{
 const {t,$,change,submit}=furniturePreview();
 change('itemKeep0',false);change('itemKind1','closet');
 assert.equal($('itemKeep1').checked,true);assert.match($('traceItemSummary').textContent,/衣柜/);
 submit();
 assert.equal(t.A.f.items.length,1);
 const q=t.A.f.items[0];
 assert.deepEqual([q.kind,q.x,q.y,q.w,q.h,q.height,q.block],['closet',3.5,1,2.5,.92,2.25,true]);
 t.go('pick:items:0');t.change('obj.kind','single');
 assert.equal(t.A.f.items[0].kind,'single');assert.equal(t.A.f.items[0].height,.63);
 t.go('undo');assert.deepEqual(t.A.f.items[0],q);
});
test('旧底图单独补识别家具，保留墙体和已有家具，再次识别无新增时不可提交',async()=>{
 const {t,run,$,local,submit}=furniturePreview(true);
 assert.match($('traceTabs').innerHTML,/local:view-items/);
 assert.match($('traceItemSummary').textContent,/双人床/);
 submit();
 const {walls,items}=t.A.f;
 assert.equal(walls.length,1);assert.equal(items.length,1);
 assert.match(t.panel,/trace:items/);
 run("PlanReader.detect=()=>{throw Error('补识别不应重画墙')}");
 await t.go('trace:items');
 assert.equal($('traceFurnitureList').hidden,false);
 assert.equal($('itemKind0').value,'sofa');assert.equal($('confirm').disabled,true);
 local('all');submit();
 assert.equal(t.v.firstPin,true);assert.deepEqual(t.A.f.walls,walls);
 assert.deepEqual(t.A.f.items[0],items[0]);
 assert.deepEqual(Array.from(t.A.f.items,r=>r.kind),['bed','sofa']);
 const saved=t.data;
 await t.go('trace:items');
 assert.equal($('confirm').disabled,true);assert.equal($('traceFurnitureList').hidden,true);
 t.dialog.close();assert.equal(t.data,saved);
});
test('从原图点可放位置后仅传临时候选，拒绝越界与压床，清空、重选和关闭均不写插座',()=>{
 const {t,$,submit,local,point,workers}=furniturePreview(true);
 submit();const before=t.data;
 t.v.only=true;
 assert.match(t.panel,/pickSites/);
 t.go('pickSites');assert.ok($('confirm').disabled);
 point('sitePreview',0,0);assert.ok($('confirm').disabled);
 point('sitePreview',135,105);assert.match($('siteHint').textContent,/床/);assert.ok($('confirm').disabled);
 point('sitePreview',215,180);assert.equal($('confirm').disabled,false);
 point('sitePreview',215,180);assert.ok($('confirm').disabled);
 point('sitePreview',215,180);local('clearSites');assert.ok($('confirm').disabled);
 t.dialog.close();assert.equal(t.data,before);assert.equal(workers.length,0);
 t.go('pickSites');point('sitePreview',215,180);point('sitePreview',390,180);submit();
 const {s,opt}=workers.at(-1).input;
 assert.equal(opt.sites.length,2);assert.ok(opt.sites.every(p=>p.floor===s.floors[0].id));
 assert.equal(opt.sockets,false);assert.equal(t.v.only,true);
 assert.equal(s.floors[0].sockets.length,0);
 t.go('cancel');assert.equal(t.data,before);
});
test('结果页重选台面保留原有方案，点位只作用于本次试算，设备位置应用后可以撤销',()=>{
 const {t,$,run,submit,point,workers}=furniturePreview(true);
 submit();
 const before=t.data;
 t.go('run');workers.at(-1).onmessage({data:{result:run('PlanSearch.run(test.data,{quick:true})')}});
 const previous=t.v.results;
 t.go('pickSites');t.dialog.close();assert.equal(t.v.results,previous);
 t.go('pickSites');point('sitePreview',217,185);submit();
 const first=workers.at(-1);
 first.onmessage({data:{err:'请补充位置。'}});
 assert.equal(t.v.results,previous);assert.match($('dialogError').textContent,/补充位置/);
 assert.match($('siteCount').textContent,/已选 1 处/);submit();
 const w=workers.at(-1),{sites}=w.input.opt;
 assert.equal(sites.length,1);
 const result=run('PlanSearch.run(test.data,'+JSON.stringify(w.input.opt)+')');
 w.onmessage({data:{result}});
 assert.match(t.panel,/按指定位置选址/);assert.match(t.panel,/点位 1/);
 assert.equal(t.v.results.temporary,true);
 t.go('pickSites');assert.match($('siteCount').textContent,/已选 1 处/);t.dialog.close();
 t.go('apply');assert.equal(t.data.aps[0].x,sites[0].x);
 assert.equal(t.data.floors[0].sockets.length,0);t.go('undo');assert.equal(t.data,before);
});
test('叠图预先说明保留已有墙体，拒绝确认时不修改项目',()=>{
 const {t,$,submit,allow}=session(),s=t.data;
 t.dialog.photo({naturalWidth:1200,naturalHeight:800},false);
 assert.match($('photoPurpose').textContent,/面内墙/);allow(false);submit();assert.equal(t.data,s);
 allow(true);submit();assert.ok(t.A.f.bg);assert.match(t.panel,/用此图新建/);
 t.go('path:0');assert.match(t.panel,/墙线和图片不符/);
});

test('预览中保存可选两种位置，取消时无文件，保存副本不改变活动项目与历史',async()=>{
 const {t,$,workers,local,download}=session(),before=t.data;
 const mock=require('../src/search').run(before,{goal:'area'});
 t.go('run');workers.at(-1).onmessage({data:{result:mock}});
 const originalCount=download.length;
 t.go('save');assert.match($('dialogBody').innerHTML,/要保存哪套摆放/);
 t.dialog.close();assert.equal(download.length,originalCount);
 t.go('choice:1');t.go('save');local('next');assert.equal(download.length,originalCount+1);
 const a=JSON.parse(await download.at(-1).text());
 assert.deepEqual(a.aps,JSON.parse(JSON.stringify(mock.ranked[1].aps)));
 assert.equal(t.data,before);assert.equal(t.undo.length,0);assert.ok(t.v.results);
 t.go('original');assert.match($('footActions').innerHTML,/查看建议位置/);assert.doesNotMatch($('footActions').innerHTML,/data-act="apply"/);
 t.go('save');local('base');const b=JSON.parse(await download.at(-1).text());
 assert.deepEqual(b,JSON.parse(JSON.stringify(before)));assert.ok(t.v.original);
 t.go('apply');assert.equal(t.data,before);assert.ok(t.v.results);assert.ok(!t.v.original);
 t.go('apply');assert.deepEqual(JSON.parse(JSON.stringify(t.data)),a);
 t.go('undo');assert.equal(t.data,before);
});
test('取消优先点与指定设备弹窗不影响下一次计算，保存设置后才生效',()=>{
 const {t,$,local,workers}=session();
 t.go('prior:0');assert.equal($('goal').value,'point:0');t.dialog.close();
 t.go('just:0');assert.equal($('scope').value,'0');t.dialog.close();
 t.go('run');assert.equal(workers.at(-1).input.opt.goal,'area');assert.equal(workers.at(-1).input.opt.index,null);t.go('cancel');
 t.go('prior:0');local('keep');assert.equal(t.v.goal,'point:0');t.go('just:0');local('keep');
 t.go('run');assert.equal(workers.at(-1).input.opt.index,0);assert.equal(workers.at(-1).input.opt.goal,'point:0');t.go('cancel');
});
test('重新选择比例尺两端时清除旧长度，底图显示按钮可以直接切换',()=>{
 const {t,point,enter,$,submit}=session();
 t.dialog.photo({naturalWidth:1200,naturalHeight:800},true);
 const mark=(a,b)=>{point('photoPreview',a,160);point('photoPreview',b,160)};
 mark(100,320);enter('len',5);assert.equal($('confirm').disabled,false);
 mark(110,220);assert.equal($('len').value,'');assert.equal($('confirm').disabled,true);
 enter('len',2.5);submit();assert.ok(t.A.f.bg);
 assert.equal(t.v.layers.bg,true);t.go('toggleBg');assert.equal(t.v.layers.bg,false);
 t.go('toggleBg');assert.equal(t.v.layers.bg,true);
});
test('窄屏可以直接换层，比较中的切换不丢失预览',()=>{
 const {t,run,$,workers}=session();run('window.innerWidth=360');t.go('preset:villa');
 assert.match($('smallFloors').innerHTML,/切换楼层/);
 t.go('chooseFloor');assert.match($('dialogBody').innerHTML,/管理楼层/);t.dialog.close();
 t.go('floor:2');assert.equal(t.v.floor,t.data.floors[2].id);
 const r=require('../src/search').run(t.data,{goal:'floor',quick:true});
 t.go('run');workers.at(-1).onmessage({data:{result:r}});t.go('chooseFloor');
 assert.doesNotMatch($('dialogBody').innerHTML,/管理楼层/);t.dialog.close();t.go('floor:0');
 assert.equal(t.v.floor,t.data.floors[0].id);assert.equal(t.v.results,r);assert.ok($('autoPlace').hidden);
 t.go('stopResults');assert.ok(!$('autoPlace').hidden);
});

test('首屏、设备列表和主路由均能添加第二台，点已有设备不会叠放',()=>{
 const {t,$,click}=session(),before=t.data;
 assert.match($('toolbar').innerHTML,/添加第二台路由器/);
 t.go('tab:devices');assert.match(t.panel,/添加第二台路由器/);
 t.go('pick:aps:0');assert.match(t.panel,/添加第二台路由器/);
 t.go('tool:aps');t.go('connect:wired');assert.match(t.panel,/帮我选这台的位置/);
 click(t.data.aps[0]);assert.equal(t.data,before);assert.equal(t.v.tool,'aps');
 assert.match($('toast').textContent,/已经有/);
 click({x:5.6,y:2});assert.equal(t.data.aps.length,2);
 assert.equal(t.data.aps[1].name,'路由器 2');assert.equal(t.data.aps[1].type,'wired');
 assert.match(t.panel,/只优化这一台/);assert.match($('toolbar').innerHTML,/添加第三台路由器/);
 t.go('undo');assert.equal(t.data,before);
});
test('未落点直接选址时预览所选连接方式，应用前不改原设备，支持撤销',()=>{
 const {t,$,workers}=session(),before=t.data;
 const trial=require('../src/search').extend(before,{goal:'area',quick:true});
 for(const type of ['mesh','wired']){
  t.go('tool:aps');t.go('connect:'+type);t.go('run');
  const w=workers.at(-1);assert.equal(w.input.opt.extend,true);assert.equal(w.input.opt.decide,false);
  w.onmessage({data:{result:trial}});
  assert.equal(t.A.aps[1].type,type);assert.equal(t.A.aps[1].name,'路由器 2');
  assert.match($('footActions').innerHTML,/应用并添加/);assert.equal(t.data,before);
  t.go('apply');assert.equal(t.data.aps.length,2);assert.equal(t.data.aps[1].type,type);
  assert.deepEqual(t.data.aps[0],before.aps[0]);t.go('undo');assert.equal(t.data,before);
 }
});
test('放第二台过程中可切楼层，取消添加不会改变当前户型',()=>{
 const {t,$}=session();t.go('preset:duplex');const s=t.data;
 t.go('tool:aps');t.go('connect:wired');t.go('floor:1');
 assert.equal(t.v.floor,s.floors[1].id);assert.equal(t.v.tool,'aps');
 assert.match($('draftTools').innerHTML,/网线连接/);assert.equal(t.v.apType,'wired');
 t.go('back');assert.equal(t.v.tool,'select');assert.equal(t.data,s);
});

test('在原图上点放主路由只更新坐标，自动开热力图，可撤回到落点工具',()=>{
 const {t,run,click}=session();
 const s=run('Home.blank(10,8)');
 t.A.replace(s);t.v.layers.heat=false;
 const original=t.data,ap=original.aps[0];t.go('tool:moveMain');
 click({x:2.5,y:3.25});
 assert.equal(t.data.aps.length,1);assert.equal(t.data.aps[0].id,ap.id);
 assert.equal(t.data.aps[0].x,2.5);assert.equal(t.data.aps[0].y,3.25);
 assert.equal(t.v.tab,'view');assert.equal(t.v.tool,'select');assert.equal(t.v.layers.heat,true);
 assert.equal(t.data.revision,original.revision);
 const moved=t.data;t.go('undo');assert.equal(t.data,original);
 assert.equal(t.v.layers.heat,false);assert.equal(t.v.tool,'moveMain');
 t.go('redo');assert.equal(t.data,moved);assert.equal(t.v.layers.heat,true);
});
test('点放主路由拒绝越界、压墙、禁放区、别的设备、锁定和跨层误放',()=>{
 const {t,run,click,$}=session();
 const s=run('Home.blank(10,8)'),f=s.floors[0];
 f.walls.push(run('Home.wall({x:3,y:1},{x:3,y:5})'));
 f.zones.push({x:6,y:1,w:1,h:1});
 s.aps.push({...s.aps[0],id:'other',name:'节点',x:8,y:5});
 t.A.replace(s);const before=t.data;t.go('tool:moveMain');
 for(const p of [{x:0,y:2},{x:3,y:2},{x:6.5,y:1.5},{x:8.2,y:5}]){
  click(p);assert.equal(t.data,before);assert.equal(t.v.tool,'moveMain');assert.ok($('toast').textContent);
 }
 click({x:2,y:3});assert.equal(t.data.aps.length,2);assert.equal(t.data.aps[1].x,8);
 s.aps[0].locked=true;t.A.replace(s);t.go('tool:moveMain');assert.equal(t.v.tool,'select');assert.match($('toast').textContent,/锁定/);
 t.go('preset:duplex');const other=t.data.floors.findIndex(q=>q.id!==t.data.aps[0].floor);
 t.go('floor:'+other);t.go('tool:moveMain');assert.equal(t.v.tool,'select');assert.match($('toast').textContent,/楼层/);
});
test('跳过手动落点时直接给主路由选址，清楚标记临时起点',()=>{
 const {t,run,workers,$}=session();const s=run('Home.blank(10,8)');
 t.A.replace(s);t.A.apply(s,{tool:'moveMain',tab:'devices',firstPin:true});
 const original=t.data;t.go('run');const w=workers.at(-1);assert.equal(w.input.opt.extend,false);
 w.onmessage({data:{result:require('../src/search').run(original,{goal:'area',quick:true})}});
 assert.match(t.panel,/临时位置/);assert.match($('compareSwitch').innerHTML,/临时位置/);
 assert.equal(t.data,original);assert.equal(t.A.aps.length,1);
});

test('点门口与拖进门口均保留原位，新增设备也避让，手动输入有具体原因',()=>{
 const {t,run,click,$}=session(),s=run('Home.blank(10,8)');
 s.floors[0].walls.push(run("Home.wall({x:3,y:0},{x:3,y:8},'brick',[{kind:'open',width:1,t:.5}])"));
 t.A.replace(s);const original=t.data,p={x:3.5,y:4};
 t.go('tool:moveMain');click(p);assert.equal(t.data,original);assert.match($('toast').textContent,/门口/);
 t.go('tool:aps');click(p);assert.equal(t.data,original);assert.match($('toast').textContent,/门口/);
 t.go('back');click(p,s.aps[0]);assert.equal(t.data,original);assert.match($('toast').textContent,/门口/);
 t.go('pick:aps:0');assert.throws(()=>t.change('obj.x',3.5),/门口/);assert.equal(t.data,original);
});
test('原图上补画过道和杂物可直接返回落点，保留临时起点及摆放偏好',()=>{
 const {t,run,click,$,workers}=session(),s=run('Home.blank(10,8)');
 t.A.replace(s);t.A.apply(s,{tool:'moveMain',firstPin:true,tab:'devices'});
 assert.match(t.panel,/留出过道/);t.go('mark:zones');click({x:4,y:2});click({x:5,y:6});
 assert.equal(t.A.f.zones.length,1);assert.match($('footActions').innerHTML,/继续放主路由/);
 t.go('back');assert.ok(t.v.firstPin);t.go('mark:clutter');click({x:2,y:4});t.change('obj.height',1.8);
 assert.equal(t.A.f.items[0].kind,'clutter');t.go('back');assert.ok(t.v.firstPin);
 click({x:2,y:4});assert.match($('toast').textContent,/杂物/);
 click({x:4.4,y:4});assert.match($('toast').textContent,/过道|通道/);
 t.go('run');assert.equal(workers.at(-1).input.opt.placement,'balanced');
});
test('第二台补标杂物后仍选新设备并保留连接方式，可在设置中关闭软排序',()=>{
 const {t,run,click,$,workers,local}=session();t.A.replace(run('Home.blank(10,8)'));
 t.go('constraints');$('prefer').checked=false;local('keep');assert.equal(t.v.prefer,false);
 t.go('tool:aps');t.go('connect:wired');t.go('mark:clutter');click({x:2,y:3});t.go('back');
 assert.equal(t.v.tool,'aps');assert.equal(t.v.apType,'wired');t.go('run');
 assert.equal(workers.at(-1).input.opt.extend,true);assert.equal(workers.at(-1).input.opt.placement,'signal');
});
