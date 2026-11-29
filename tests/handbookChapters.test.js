const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const handbook=require('../commands/handbook');
const ops=require('../utils/staffOperations');
const config=require('../utils/config');
const {CHAPTERS}=require('../utils/handbookChapters');
const {MessageFlags}=require('discord.js');
const commands=new Map(fs.readdirSync(path.join(__dirname,'../commands')).filter(f=>f.endsWith('.js')).map(f=>require('../commands/'+f)).filter(c=>c?.data?.toJSON).map(c=>[c.data.name,c]));
const available=handbook.paths({commands});
const G='handbook-pages-'+Date.now(),U='123456789012345678';
function interaction(){
 return {guildId:G,guild:{ownerId:'999999999999999999'},user:{id:U},
 member:{id:U,permissions:{has:()=>false},roles:{cache:new Map([['1566227474688381088',{}]])}},
 client:{commands},replies:[],reply(p){this.replies.push(p);return Promise.resolve(p);},update(p){this.replies.push(p);return Promise.resolve(p);}};
}
function flattened(p){
 const out=[];
 function walk(c){if(!c)return;const x=c.toJSON?.()||c;out.push(x);for(const child of x.components||[])walk(child);}
 p.components.forEach(walk);return out;
}
test('all eight guides have nine chapters, fifteen new topics, and readable bounded pages',()=>{
 for(const role of Object.keys(handbook.GUIDE)){
  const record={version:1,sections:{}};
  const pages=handbook.bookPages(role,available,record);
  assert.equal(new Set(pages.map(p=>p.section)).size,9);
  assert.equal(Object.values(CHAPTERS[role]).flat().length,15);
  assert.ok(pages.length>=9,role+' should have all nine chapters');
  for(const section of new Set(pages.map(p=>p.section))){
   const chapter=pages.filter(p=>p.section===section);
   assert.ok(chapter.every(p=>p.text.length<=1100),role+' chapter '+section+' exceeds the reading-page limit');
   if(chapter.map(p=>p.text).join('').length>1100)assert.ok(chapter.length>1);
  }
  for(const page of pages){
   const payload=handbook.guideCard(config.defaultConfig(),role,available,record,page.section,null,page.index);
   const text=flattened(payload).filter(c=>c.type===10).map(c=>c.content).join('');
   assert.ok(text.length<4000);
   assert.ok(text.includes(page.text.replace(/@everyone|@here/gi,'[mention]')));
   assert.doesNotMatch(text,/More content omitted/);
   assert.ok(payload.flags&MessageFlags.Ephemeral);
  }
 }
});
test('pagination preserves the entire source, including long unbroken text and unicode',()=>{
 const text=('Heading\n\n'+ 'Long paragraph with words. '.repeat(160)+'\n\n'+'x'.repeat(1900)+'⭐🚀').repeat(2);
 const pages=handbook.paginateText(text);
 assert.equal(pages.join(''),text);
 assert.ok(pages.every(p=>p.length<=1450));
 assert.ok(pages.length>4);
});
test('long executive custom chapter remains intact and old custom overrides still win',()=>{
 const custom='Executive approved instructions. '.repeat(110);
 ops.editHandbook(G,'designer','standards',custom,U);
 ops.editHandbook(G,'designer','intro','Existing custom introduction.',U);
 const record=ops.handbook(G,'designer'),pages=handbook.bookPages('designer',available,record);
 assert.equal(pages.filter(p=>p.section==='standards').map(p=>p.text).join(''),custom.trim());
 assert.equal(pages.find(p=>p.section==='intro').text,'Existing custom introduction.');
 assert.ok(pages.filter(p=>p.section==='standards').length>1);
});
test('next and previous buttons visit every actual page without skipping long chapters',async()=>{
 const i=interaction();
 i.customId='hb:'+U+':team';i.values=['designer'];
 await handbook.handle(i);
 const expected=handbook.bookPages('designer',available,ops.handbook(G,'designer'));
 for(let n=0;n<expected.length;n++){
  const payload=i.replies.at(-1),components=flattened(payload),text=components.filter(c=>c.type===10).map(c=>c.content).join('');
  assert.ok(text.includes('PAGE '+(n+1)+' OF '+expected.length));
  const next=components.find(c=>c.type===2&&c.label==='Next');
  assert.ok(next);
  if(n===expected.length-1){assert.equal(next.disabled,true);break;}
  assert.equal(next.disabled,false);i.customId=next.custom_id;await handbook.handle(i);
 }
 for(let n=expected.length-1;n>=0;n--){
  const components=flattened(i.replies.at(-1));
  assert.ok(components.filter(c=>c.type===10).map(c=>c.content).join('').includes('PAGE '+(n+1)+' OF '+expected.length));
  const prev=components.find(c=>c.type===2&&c.label==='Previous');
  if(n===0){assert.equal(prev.disabled,true);break;}
  i.customId=prev.custom_id;await handbook.handle(i);
 }
});
test('jump menu selects the first page of a chapter',async()=>{
 const i=interaction();
 i.customId='hb:'+U+':section:designer';i.values=['scenarios'];
 await handbook.handle(i);
 const text=flattened(i.replies.at(-1)).filter(c=>c.type===10).map(c=>c.content).join('');
 assert.match(text,/Real-world scenarios/);assert.match(text,/Chapter page 1 of/);
});
