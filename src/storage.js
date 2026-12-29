'use strict';
// No project is persisted without an explicit opt-in. Manual project export remains available.
const Vault=(()=>{
 const H=typeof module!=='undefined'&&module.exports?require('./home.js'):Home;
 const dataKey='router-lab.v2.draft',modeKey='router-lab.v2.opt';
 function create(getStore=()=>window.localStorage){
  let on=false,blocked=false,timer=0,dirty=null,serial=0,token='';
  const clean=()=>{clearTimeout(timer);dirty=null;timer=0};
  function init(){
   try{on=getStore().getItem(modeKey)==='yes';return on}
   catch{blocked=true;return false}
  }
  function load(){
   if(!on)return null;
   let raw;
   try{raw=getStore().getItem(dataKey)}catch{blocked=true;throw Error('浏览器不允许读取草稿，已暂停自动保存。请手动保存项目。')}
   if(!raw)return null;
   try{
    const doc=JSON.parse(raw);
    const s=H.validate(doc.s);token=doc.token||'';
    return {s,floor:doc.floor,date:doc.date};
   }catch{blocked=true;throw Error('上次的草稿不可读，已暂停自动保存。可以导出草稿原文再尝试修复。')}
  }
  function set(value,discard=false){
   clean();let sto=getStore();
   if(!value){
    on=false;sto.removeItem(modeKey);
    if(discard){sto.removeItem(dataKey);token='';blocked=false}
    return;
   }
   if(blocked&&sto.getItem(dataKey))throw Error('请先保存旧草稿或清除冲突，再重新开启。');
   sto.setItem(modeKey,'yes');blocked=false;on=true;
  }
  function raw(){return getStore().getItem(dataKey)}
  function flush(){
   if(!dirty||!on||blocked)return;
   const {s,floor,notify}=dirty;clean();
   try{
    let validated;
    try{validated=H.validate(s)}catch(e){notify('草稿未更新','请先修正项目。'+e.message);return}
    const store=getStore();
    if(store.getItem(modeKey)!=='yes'){on=false;notify('已暂停');return}
    const other=store.getItem(dataKey);
    if(!other&&token){blocked=true;notify('草稿有冲突','另一窗口清除了草稿。请手动保存项目。');return}
    if(other){
     let k;
     try{k=JSON.parse(other).token||''}catch{k='invalid'}
     if(k!==token){
      blocked=true;notify('草稿有冲突','另一窗口已修改草稿。请先手动保存当前项目。');return;
     }
    }
    const next=H.uid()+'-'+(++serial);
    store.setItem(dataKey,JSON.stringify({token:next,date:new Date().toISOString(),floor,s:validated}));
    token=next;notify('已存草稿');
   }catch{notify('请手动保存','浏览器存储空间不足或不允许写入，请下载项目文件。')}
  }
  function schedule(s,floor,notify){
   if(!on||blocked)return;
   clean();dirty={s,floor,notify};notify('保存中');timer=setTimeout(flush,480);
  }
  function external(key){
   if(![dataKey,modeKey,null].includes(key))return;
   if(on){clean();blocked=true}
  }
  return {init,load,raw,set,schedule,flush,clean,external,get enabled(){return on&&!blocked},get blocked(){return blocked}};
 }
 function restore(text,opt={}){
  if(typeof text!=='string'||text.length>30000000)throw Error('项目文件超过可读范围。请尝试压缩项目中的底图。');
  let data;
  try{data=JSON.parse(text.replace(/^\uFEFF/,''))}catch{throw Error('文件格式有误，请选择保存的 JSON 项目。')}
  if(data?.s?.version===2&&data.token)data=data.s;
  return {s:H.migrate(data,opt),legacy:data.version===1};
 }
 function body(s){return JSON.stringify(H.validate(s))}
 function safeName(text){return (text||'我的家').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,48)}
 function download(value,mime,filename){
  const blob=value instanceof Blob?value:new Blob([value],{type:mime});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.download=filename;a.href=url;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
 }
 async function loadImage(source){
  const img=new Image();img.decoding='async';
  await new Promise((resolve,reject)=>{
   img.onload=()=>resolve();img.onerror=()=>reject(Error('图片无法解码。请尝试使用 PNG、JPEG 或 WebP。'));img.src=source;
  });
  const w=img.naturalWidth,h=img.naturalHeight;
  if(w<2||h<2||w*h>48000000)throw Error('图片尺寸不合适，请使用 4800 万像素以内的清晰图片。');
  return img;
 }
 async function readPhoto(file){
  if(file.size>26*1024*1024||!['image/png','image/webp','image/jpeg'].includes(file.type))throw Error('请选择不超过 26 MB 的 PNG、JPEG 或 WebP 图片。');
  const src=URL.createObjectURL(file);
  try{return await loadImage(src)}finally{URL.revokeObjectURL(src)}
 }
 // Rasterise the selected crop, discard metadata and keep only safe inline pixels.
 function raster(image,rect=null){
  const W=image.naturalWidth||image.width,T=image.naturalHeight||image.height;
  let {x,y,w,h}=rect||{x:0,y:0,w:W,h:T};
  if(w<18||h<18)throw Error('选区太小，请重新裁剪。');
  const k=Math.min(1,2048/Math.max(w,h)),o=document.createElement('canvas');
  o.width=Math.round(w*k);o.height=Math.round(h*k);
  const c=o.getContext('2d');c.fillStyle='white';c.fillRect(0,0,o.width,o.height);
  c.drawImage(image,x,y,w,h,0,0,o.width,o.height);
  let data=o.toDataURL('image/png');if(data.length>2800000)data=o.toDataURL('image/jpeg',.88);
  if(data.length>H.limits.bg)data=o.toDataURL('image/jpeg',.72);
  return {pic:o,data,w:o.width,h:o.height};
 }
 return {create,restore,body,safeName,download,loadImage,readPhoto,raster};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Vault;
