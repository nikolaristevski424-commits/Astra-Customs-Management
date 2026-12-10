const test=require('node:test'),assert=require('node:assert/strict'),axios=require('axios');
const monitor=require('../services/purchaseMonitor'),config=require('../utils/config'),store=require('../utils/store');
const {normalize}=require('../utils/robloxCookie');
test('cookie normalization accepts existing named and quoted values and rejects malformed headers',()=>{
 assert.equal(normalize('  ".ROBLOSECURITY=example-value" '),'example-value');
 assert.equal(normalize('.ROBLOSECURITY="example-value"'),'example-value');
 assert.equal(normalize('example-value'),'example-value');
 for(const s of ['', 'x;y=z','x\r\ny','a b','.ROBLOSECURITY='])assert.equal(normalize(s),null);
});
test('401 and 403 pause transaction requests, preserve checkpoints, and avoid repeated warnings; valid access resumes',async()=>{
 const group='401-test-group',guild=monitor.ASTRA_GUILD_ID;
 const oldGet=axios.get,oldCfg=config.getConfig,oldWarn=console.warn;
 const saved=structuredClone(store.get('purchaseMonitor','global',{}));
 const warnings=[],client={guilds:{cache:new Map([[guild,{}]])}};
 let calls=0,status=401;
 try{
  config.getConfig=()=>({robloxGroupId:group});
  console.warn=(...args)=>warnings.push(args.join(' '));
  axios.get=async(url,opts)=>{
   calls++;assert.equal(opts.headers.Cookie,'.ROBLOSECURITY=test-credential');
   assert.equal(opts.maxRedirects,0);
   if(status!==200)throw Object.assign(Error('sensitive upstream body'),{response:{status}});
   return {data:{data:[],nextPageCursor:null}};
  };
  const reset=()=>store.update('purchaseMonitor','global',{},a=>{a.lastRobloxRequestAt=0;a[group]={...a[group],lastPolledAt:0,nextRequestAt:0};return a;});
  store.set('purchaseMonitor','global',{[group]:{initialized:true,recentRecoveryComplete:true,seenIds:['receipt'],lastSeenAt:123}});
  await monitor.pollGroups(client,'test-credential');
  assert.equal(calls,1);assert.equal(monitor.authCode(monitor.getGroupState(group)),401);
  assert.ok(monitor.getGroupState(group).nextRequestAt>Date.now()+5*3600000);
  await monitor.pollGroups(client,'test-credential');assert.equal(calls,1);
  reset();await monitor.pollGroups(client,'test-credential');assert.equal(calls,2);
  assert.equal(warnings.filter(x=>x.includes('HTTP 401')).length,1);
  assert.ok(!warnings.join(' ').includes('sensitive upstream body'));
  assert.deepEqual(monitor.getGroupState(group).seenIds,['receipt']);
  assert.equal(monitor.getGroupState(group).lastSeenAt,123);
  assert.equal(monitor.retryNow(group).scheduled,true);
  assert.equal(monitor.retryNow(group).reason,'auth_cooldown');
  status=403;reset();await monitor.pollGroups(client,'test-credential');assert.equal(monitor.authCode(monitor.getGroupState(group)),403);
  status=200;reset();await monitor.pollGroups(client,'test-credential');
  assert.equal(monitor.authCode(monitor.getGroupState(group)),null);
  assert.equal(monitor.getGroupState(group).consecutiveFailures,0);
  assert.deepEqual(monitor.getGroupState(group).seenIds,['receipt']);
 }finally{axios.get=oldGet;config.getConfig=oldCfg;console.warn=oldWarn;store.set('purchaseMonitor','global',saved);}
});
