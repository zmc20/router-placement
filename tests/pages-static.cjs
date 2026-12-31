'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const build=require('../build.cjs'),site=require('../tools/pages.cjs');
const read=(name,enc)=>fs.readFileSync(path.join(__dirname,'..',name),enc);

test('Pages 保留单文件应用的样式、脚本、网络限制和本地计算能力',()=>{
 const local=build.bundle(),online=site.page();
 const parts=local.split('</title>');
 assert.equal(parts.length,2);
 assert.ok(online.startsWith(parts[0]+'</title>'));
 assert.ok(online.endsWith(parts[1]));
 const added=online.slice(parts[0].length+8,-parts[1].length);
 assert.match(added,/<meta name="description"/);
 assert.ok(added.includes('content="'+site.url+'preview.png"'));
 assert.ok(added.trim().split('\n').every(s=>/^<meta [^<>]+>$|^<link rel="icon" href="data:image\/svg\+xml,[^<>]+">$/.test(s)));
 assert.ok(online.includes("connect-src 'none'"));
});

test('中英文入口均提供在线体验、演示动图和静态对比图',()=>{
 for(const file of ['README.md','README.en.md']){
  const text=read(file,'utf8');
  assert.ok(text.includes(']('+site.url+')'));
  assert.ok(text.includes('](示例/placement.gif)'));
  assert.ok(text.includes('](示例/三室一厅-摆放对比.png)'));
 }
 assert.equal(read('示例/placement.gif').subarray(0,6).toString(),'GIF89a');
 assert.equal(read('示例/三室一厅-摆放对比.png').readUInt32BE(),0x89504e47);
});
