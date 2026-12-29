'use strict';
// Rebuild the entire portable application using Node's standard library.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const worker=['geometry','catalog','home','measure','engine','placement','search'];
const files=[...worker,'experiment','trace','scan','plan','weight','furniture-model','furniture','layout','fixture-art','view','storage','insights','editor','ui','dialogs','report','interact','app'];
const read=name=>fs.readFileSync(path.join(__dirname,'src',name),'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
function bundle(){
 const source=files.map(name=>{
  const code=read(name+'.js');
  if(/<\/script\b/i.test(code))throw Error('Unexpected closing script tag in '+name);
  new vm.Script(code,{filename:name+'.js'});return code;
 });
 new vm.Script(source.join('\n;\n'));
 const js=source.map((code,i)=>'<script id="mod-'+files[i]+'"'+(worker.includes(files[i])?' data-worker':'')+'>\n'+code+'\n</script>').join('\n');
 return read('index.html').replace('/* STYLES */',()=>read('styles.css')).replace('<!-- JAVASCRIPT -->',()=>js);
}
const file=path.join(__dirname,'路由器放哪儿 v1.0.html');
if(require.main===module){
 const html=bundle();
 if(process.argv.includes('--check')){
  if(fs.readFileSync(file,'utf8')!==html)throw Error('Generated application is out of date.');
  console.log('已核对源文件与离线应用。');
 }else{fs.writeFileSync(file,html);console.log('离线版已生成',Buffer.byteLength(html),'bytes')}
}
module.exports={file,bundle,worker,files};
