const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const cmd=require('../commands/activity'),activity=require('../utils/activity'),store=require('../utils/store');
const a='123456789012345678',b='123456789012345679',c='123456789012345680';
const cfg={brandName:'Astra Customs'};
function setup(guildId){
 const r=activity.create(guildId,{roleId:a,targetIds:[a,b]});
 activity.attachMessage(guildId,r.id,'message','channel');
 const edits=[];
 const i=id=>{const replies=[];return {guildId,channelId:'channel',customId:'activity_react_'+r.id,user:{id},message:{id:'message',edit:async p=>edits.push(p)},deferReply:async()=>{},editReply:async p=>replies.push(p),reply:async p=>replies.push(p.content),replies};};
 return {r,i,edits};
}
test('responses are persisted before confirmation and concurrent clicks never lose votes',async()=>{
 const gid='activity-save-test',x=setup(gid),original=store.flushStore;
 const first=x.i(a),second=x.i(b),repeat=x.i(a);
 try{
  store.flushStore=async name=>{assert.equal(name,'activityChecks');assert.ok(activity.find(gid,x.r.id).voterIds.length);return {enabled:true,saved:true};};
  await Promise.all([cmd.handleResponse(first,cfg),cmd.handleResponse(second,cfg),cmd.handleResponse(repeat,cfg)]);
  assert.deepEqual(activity.find(gid,x.r.id).voterIds.sort(),[a,b]);
  assert.match(first.replies[0],/saved to Supabase/);
  assert.match(JSON.stringify(x.edits.at(-1)),/Confirm Activity · 2/);
  const bad=x.i(c);await cmd.handleResponse(bad,cfg);assert.match(bad.replies[0],/Only eligible/);
  const forged=x.i(a);forged.message.id='wrong';await cmd.handleResponse(forged,cfg);assert.match(forged.replies[0],/no longer valid/);
 }finally{store.flushStore=original;}
});
test('cloud failure warns member, retains local response and prevents automatic notices',async()=>{
 const gid='activity-save-fail-test',x=setup(gid),original=store.flushStore;
 try{
  store.flushStore=async()=>{throw Error('offline');};
  const i=x.i(a);await cmd.handleResponse(i,cfg);
  assert.match(i.replies[0],/database confirmation is pending/);
  assert.deepEqual(activity.find(gid,x.r.id).voterIds,[a]);
  const expiry=require('../services/activityCheckExpiry');
  await assert.rejects(expiry.processCheck({},gid,{},cfg,x.r),/offline/);
  assert.deepEqual(activity.find(gid,x.r.id).processedUserIds,[]);
  store.flushStore=async()=>({enabled:true,saved:true});
  await cmd.handleResponse(i,cfg);
  assert.match(i.replies.at(-1),/saved to Supabase/);
  assert.deepEqual(activity.find(gid,x.r.id).voterIds,[a]);
 }finally{store.flushStore=original;}
});
test('activity responses restore from mocked cloud storage in a clean process and directory',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'astra-activity-save-'));
 const env={...process.env,SUPABASE_URL:'https://mock-project.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test',MOCK_DB:path.join(root,'db.json')};
 const mock=`
 const fs=require('node:fs'),assert=require('node:assert/strict');
 global.fetch=async(url,opts)=>{
  const rows=fs.existsSync(process.env.MOCK_DB)?JSON.parse(fs.readFileSync(process.env.MOCK_DB,'utf8')):[];
  if(opts.method==='GET')return {ok:true,json:async()=>rows};
  for(const row of JSON.parse(opts.body)){const index=rows.findIndex(x=>x.store_name===row.store_name);if(index>=0)rows[index]=row;else rows.push(row);}
  fs.writeFileSync(process.env.MOCK_DB,JSON.stringify(rows));return {ok:true};
 };
 const store=require('./utils/store'),activity=require('./utils/activity');
 `;
 try{
  execFileSync(process.execPath,['-e',mock+`
  (async()=>{await store.bootstrap();const r=activity.create('guild',{roleId:'8031',targetIds:['8031','9562']});activity.attachMessage('guild',r.id,'message','channel');activity.addVote('guild',r.id,'8031');activity.addVote('guild',r.id,'9562');assert.equal((await store.flushStore('activityChecks')).saved,true);})().catch(e=>{console.error(e);process.exitCode=1;});
  `],{cwd:process.cwd(),env:{...env,ASTRA_DATA_DIR:path.join(root,'first')}});
  execFileSync(process.execPath,['-e',mock+`
  (async()=>{await store.bootstrap();const r=activity.find('guild',1);assert.deepEqual(r.voterIds,['8031','9562']);assert.equal(r.messageId,'message');})().catch(e=>{console.error(e);process.exitCode=1;});
  `],{cwd:process.cwd(),env:{...env,ASTRA_DATA_DIR:path.join(root,'second')}});
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
