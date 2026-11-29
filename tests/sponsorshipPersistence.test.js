const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
test('sponsorship snapshot persists to mocked Supabase and restores on a fresh process and data directory',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'astra-sponsor-restore-'));
 const db=path.join(root,'mock-db.json'),first=path.join(root,'first'),second=path.join(root,'second');
 const env={...process.env,SUPABASE_URL:'https://mock-project.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test',MOCK_DB:db};
 const mock=`
 const fs=require('node:fs');
 global.fetch=async(url,opts)=>{
  const rows=fs.existsSync(process.env.MOCK_DB)?JSON.parse(fs.readFileSync(process.env.MOCK_DB,'utf8')):[];
  if(opts.method==='GET')return {ok:true,json:async()=>rows};
  for(const row of JSON.parse(opts.body)){const index=rows.findIndex(x=>x.store_name===row.store_name);if(index>=0)rows[index]=row;else rows.push(row);}
  fs.writeFileSync(process.env.MOCK_DB,JSON.stringify(rows));
  return {ok:true};
 };
 const store=require('./utils/store'),queue=require('./utils/sponsoredQueue'),assert=require('node:assert/strict');
 `;
 try{
  execFileSync(process.execPath,['-e',mock+`
  (async()=>{await store.bootstrap();queue.add('guild',{kind:'ad',buyerId:'buyer',server:'Example',body:'Ad',invite:'https://discord.gg/example',requestedAt:Date.now()+86400000,pingType:'here',tier:'priority'});queue.recordPanel('guild','shared','channel','message','giveaways');assert.match(await queue.persist(),/saved to Supabase/);})().catch(e=>{console.error(e);process.exitCode=1;});
  `],{cwd:process.cwd(),env:{...env,ASTRA_DATA_DIR:first}});
  execFileSync(process.execPath,['-e',mock+`
  (async()=>{await store.bootstrap();const s=queue.state('guild');assert.equal(s.items.length,1);assert.equal(s.items[0].tier,'priority');assert.equal(s.items[0].status,'queued');assert.deepEqual(s.panels.shared,{channelId:'channel',messageId:'message'});assert.equal(s.giveawayChannelId,'giveaways');assert.equal(s.counter,2);})().catch(e=>{console.error(e);process.exitCode=1;});
  `],{cwd:process.cwd(),env:{...env,ASTRA_DATA_DIR:second}});
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
