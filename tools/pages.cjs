'use strict';
// Prepare a small, standalone GitHub Pages tree. Never scan the working
// directory for uploads: floor plans and measurements can be personal.
const fs=require('node:fs'),path=require('node:path');
const build=require('../build.cjs');
const preview=path.resolve(__dirname,'../示例/三室一厅-摆放对比.png');
const url='https://zmc20.github.io/router-placement/';
function page(){
 const app=build.bundle();
 if(fs.readFileSync(build.file,'utf8')!==app)throw Error('Run node build.cjs first.');
 const title='路由器放哪儿？ · Wi-Fi 覆盖模拟与自动选址';
 const desc='直接体验三室一厅的 Wi-Fi 热力图，或导入自己的户型图，比较多楼层、路由器和 Mesh 节点的摆放位置。户型与信号读数在浏览器内处理。';
 const icon='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#087764"/><path d="M6 15L16 7l10 8v10H6zm5 2q5-5 10 0m-7 3q2-2 4 0" stroke="white" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle fill="white" cx="16" cy="23" r="1"/></svg>';
 const meta=[
  '<meta name="description" content="'+desc+'">',
  '<meta property="og:type" content="website">',
  '<meta property="og:title" content="'+title+'">',
  '<meta property="og:description" content="'+desc+'">',
  '<meta property="og:url" content="'+url+'">',
  '<meta property="og:image" content="'+url+'preview.png">',
  '<meta property="og:image:alt" content="三室一厅的路由器摆放前后 Wi-Fi 覆盖模拟对比图">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<link rel="icon" href="data:image/svg+xml,'+encodeURIComponent(icon)+'">'
 ].join('\n');
 return app.replace('</title>','</title>\n'+meta);
}
if(require.main===module){
 const out=path.resolve(__dirname,'../tmp/pages');
 const html=page();
 fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(path.join(out,'index.html'),html);
 fs.copyFileSync(preview,path.join(out,'preview.png'));
 fs.writeFileSync(path.join(out,'.nojekyll'),'');
 console.log(out);
}
module.exports={page,url};
