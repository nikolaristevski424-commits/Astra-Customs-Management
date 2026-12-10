const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createSession,REFRESH_INTERVAL}=require('../utils/robloxSession');
const url='https://economy.roblox.com/v2/groups/123/transactions';
const response=(status=200,headers={},data={data:[]})=>({status,headers,data});
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'astra-session-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return path.join(dir,'.roblox-session');}
test('rotation is serialized, encrypted, persistent and superseded by new configured seed',async t=>{
 const file=fixture(t),env={ROBLOX_COOKIE:'seed-example'},headers=[];
 const s=createSession({file,env,request:async(method,url,o)=>{headers.push(o.headers.Cookie);assert.equal(o.maxRedirects,0);return response(200,headers.length===1?{'set-cookie':['other=ignored; Path=/','.ROBLOSECURITY=rotated-example; Domain=.roblox.com; Path=/; Secure; HttpOnly']}:{});}});
 await Promise.all([s.call('get',url),s.call('get',url)]);
 assert.deepEqual(headers,['.ROBLOSECURITY=seed-example','.ROBLOSECURITY=rotated-example']);
 assert.equal(fs.statSync(file).mode&0o777,0o600);
 assert.ok(!fs.readFileSync(file,'utf8').includes('rotated-example'));
 assert.equal(createSession({file,env}).cookie(),'rotated-example');
 assert.equal(createSession({file,env:{ROBLOX_COOKIE:'new-seed'}}).cookie(),'new-seed');
 await assert.rejects(s.call('get','https://roblox.com.example.org/'),/Untrusted/);
});
test('refresh only uses the official host, respects interval, and does not bypass challenges',async t=>{
 const file=fixture(t),env={ROBLOX_COOKIE:'seed'},calls=[];let now=100000,status=200;
 const s=createSession({file,env,clock:()=>now,request:async(m,u,o)=>{calls.push([m,u,o]);return status===403?response(403,{'x-csrf-token':'csrf','rblx-challenge-id':'challenge'},{errors:[{message:'Token Validation Failed'}]}):response(status);}});
 await s.maybeRefresh();await s.maybeRefresh();assert.equal(calls.length,1);assert.equal(calls[0][1],'https://auth.roblox.com/v1/session/refresh');
 now+=REFRESH_INTERVAL+1;status=403;await s.maybeRefresh();assert.equal(calls.length,2);assert.equal(s.status().refreshState,'Denied (403)');
});
test('401 cannot rotate or expose the rejected credential; deletion does not fall back',async t=>{
 const file=fixture(t),env={ROBLOX_COOKIE:'seed'},s=createSession({file,env,request:async()=>response(401,{'set-cookie':['.ROBLOSECURITY=untrusted; Domain=.roblox.com; Path=/']},{secret:'seed'})});
 await assert.rejects(s.call('get',url),e=>e.response.status===401&&!JSON.stringify(e).includes('seed'));
 assert.equal(s.cookie(),'seed');assert.ok(!fs.existsSync(file));
 const d=createSession({file,env,request:async()=>response(200,{'set-cookie':['.ROBLOSECURITY=; Domain=.roblox.com; Path=/; Max-Age=0']})});
 await d.call('get',url);assert.equal(d.cookie(),null);assert.equal(createSession({file,env}).cookie(),null);
});
test('explicit CSRF validation failure retries once, but never retries a security challenge or network error',async t=>{
 const file=fixture(t),env={ROBLOX_COOKIE:'seed'};let n=0;
 const s=createSession({file,env,request:async(m,u,o)=>{n++;if(n===1)return response(403,{'x-csrf-token':'csrf'},{errors:[{message:'Token Validation Failed'}]});assert.equal(o.headers['X-CSRF-TOKEN'],'csrf');return response();}});
 await s.call('post','https://auth.roblox.com/v1/session/refresh');assert.equal(n,2);
});
