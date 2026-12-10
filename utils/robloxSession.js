// Roblox session rotation. Only trusted Roblox HTTPS hosts may receive this
// account-level credential. Never include cookies in logs or database snapshots.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),axios=require('axios');
const {normalize}=require('./robloxCookie');
const HOSTS=new Set(['auth.roblox.com','users.roblox.com','economy.roblox.com','groups.roblox.com','apis.roblox.com','itemconfiguration.roblox.com']);
const REFRESH_URL='https://auth.roblox.com/v1/session/refresh';
const REFRESH_INTERVAL=24*3600_000,FAIL_INTERVAL=6*3600_000;
const defaultFile=()=>path.join(process.env.ASTRA_DATA_DIR||path.join(__dirname,'..','data'),'.roblox-session');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const key=s=>crypto.createHash('sha256').update('astra-roblox-session-v1\0'+s).digest();
function trusted(url){
 const u=new URL(url);
 if(u.protocol!=='https:'||u.port||u.username||u.password||!HOSTS.has(u.hostname))throw Error('Untrusted Roblox endpoint.');
 return u;
}
function header(headers,name){return headers?.get?.(name)??headers?.[name]??headers?.[name.toLowerCase()];}
function hasChallenge(r){
 return !!(header(r?.headers,'rblx-challenge-id')||header(r?.headers,'rblx-challenge-type')||header(r?.headers,'rblx-challenge-metadata')||r?.data?.challengeId);
}
function csrfRequired(r){
 return r?.status===403&&!hasChallenge(r)&&typeof header(r.headers,'x-csrf-token')==='string'&&r.data?.errors?.some?.(e=>/^(token validation failed|csrf token validation failed)\.?$/i.test(String(e.message||'').trim()));
}
// Only replace the shared account cookie with a domain-wide root cookie
// delivered by a trusted Roblox HTTPS endpoint. Honor expiry and deletion.
function updateFrom(headers,now=Date.now()){
 const values=header(headers,'set-cookie');
 if(!values)return null;
 const list=Array.isArray(values)?values:[values];
 let result=null;
 for(const value of list){
  const [pair,...attrs]=String(value).split(';');
  const match=pair.trim().match(/^\.ROBLOSECURITY=(.*)$/i);
  if(!match)continue;
  const m=new Map(attrs.map(x=>{const at=x.indexOf('=');return at<0?[x.trim().toLowerCase(),'']:[x.slice(0,at).trim().toLowerCase(),x.slice(at+1).trim()];}));
  if(!/^\.?roblox\.com$/i.test(m.get('domain')||'')||m.get('path')!=='/')continue;
  const max=m.has('max-age')&&/^-?\d+$/.test(m.get('max-age'))?Number(m.get('max-age')):null;
  const expires=max!==null?now+max*1000:Date.parse(m.get('expires')||'');
  const cookie=normalize(match[1]);
  if(!cookie||Number.isFinite(expires)&&expires<=now)result={cookie:null,expiresAt:null};
  else result={cookie,expiresAt:Number.isFinite(expires)?expires:null};
 }
 return result;
}
function createSession({env=process.env,file=defaultFile(),request=async(method,url,opts)=>axios[method](url,...(method==='get'?[opts]:[opts.data,opts])),clock=Date.now}={}){
 let seed=null,loaded=false,current=null,expiresAt=null,rotatedAt=0,refreshAt=0,refreshState='Not attempted',nextRefresh=0,storage='Not needed',csrf=null,tail=Promise.resolve();
 function persist(){
  let tmp;
  try{
   const dir=path.dirname(file);fs.mkdirSync(dir,{recursive:true,mode:0o700});
   const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key(seed),iv);
   const body=Buffer.concat([cipher.update(JSON.stringify({cookie:current,expiresAt,rotatedAt}),'utf8'),cipher.final()]);
   const payload=JSON.stringify({version:1,seed:sha(seed),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),body:body.toString('base64')});
   tmp=file+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
   const fd=fs.openSync(tmp,'wx',0o600);
   try{fs.writeFileSync(fd,payload);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   fs.renameSync(tmp,file);storage='Encrypted local storage';
  }catch{storage='Persistence failed — current session in memory only';}
  finally{if(tmp)try{fs.unlinkSync(tmp);}catch{}}
 }
 function load(){
  const configured=normalize(env.ROBLOX_COOKIE);
  if(loaded&&seed===configured)return;
  loaded=true;seed=configured;current=seed;expiresAt=null;rotatedAt=0;refreshAt=0;nextRefresh=0;refreshState='Not attempted';storage='Not needed';csrf=null;
  if(!seed)return;
  try{
   const stat=fs.lstatSync(file);
   if(!stat.isFile()||(stat.mode&0o077)!==0||stat.size>65536)throw Error('Invalid local session file');
   const doc=JSON.parse(fs.readFileSync(file,'utf8'));
   // A deliberately changed .env credential supersedes the old saved rotation.
   if(doc.seed!==sha(seed))return;
   const decipher=crypto.createDecipheriv('aes-256-gcm',key(seed),Buffer.from(doc.iv,'base64'));
   decipher.setAuthTag(Buffer.from(doc.tag,'base64'));
   const data=JSON.parse(Buffer.concat([decipher.update(Buffer.from(doc.body,'base64')),decipher.final()]).toString('utf8'));
   if(data.cookie!==null&&!normalize(data.cookie))throw Error('Invalid stored session');
   current=data.cookie;expiresAt=data.expiresAt;rotatedAt=data.rotatedAt||0;storage='Encrypted local storage';
  }catch(e){if(e.code!=='ENOENT'){current=null;storage='Saved session unreadable — private configuration needs attention';}}
 }
 function cookie(){load();return expiresAt&&expiresAt<=clock()?null:current;}
 function status(){const configured=!!normalize(env.ROBLOX_COOKIE),available=!!cookie();return {configured,available,rotatedAt,refreshAt,refreshState,storage};}
 function capture(r){
  if(r.status<200||r.status>=300)return;
  const updated=updateFrom(r.headers,clock());
  if(updated&&(updated.cookie!==current||updated.expiresAt!==expiresAt)){
   if(updated.cookie!==current)csrf=null;
   current=updated.cookie;expiresAt=updated.expiresAt;rotatedAt=clock();persist();
  }
  const token=header(r.headers,'x-csrf-token');if(typeof token==='string'&&token)csrf=token;
 }
 function serialize(fn){const run=tail.then(fn,fn);tail=run.catch(()=>{});return run;}
 function safeError(status,headers,challenge=false){const e=Error(status?'Roblox HTTP '+status:'Roblox request failed');e.response={status,headers:{'retry-after':header(headers,'retry-after')},data:{challengeRequired:challenge}};return e;}
 async function send(method,url,opts={},retryCsrf=false){
  trusted(url);const value=cookie();if(!value)throw safeError(401);
  const headers={...opts.headers};for(const k of Object.keys(headers))if(/^(cookie|x-csrf-token|authorization)$/i.test(k))delete headers[k];
  headers.Cookie='.ROBLOSECURITY='+value;headers.Accept='application/json';
  if(method!=='get'&&csrf)headers['X-CSRF-TOKEN']=csrf;
  let r;
  try{r=await request(method,url,{...opts,headers,timeout:opts.timeout||20000,maxRedirects:0,validateStatus:s=>s>=200&&s<600});}
  catch(e){if(e.response)r=e.response;else throw safeError(0);}
  if(retryCsrf&&csrfRequired(r)){
   csrf=header(r.headers,'x-csrf-token');return send(method,url,opts,false);
  }
  if(r.status<200||r.status>=300)throw safeError(r.status,r.headers,hasChallenge(r));
  capture(r);return {status:r.status,data:r.data};
 }
 function call(method,url,opts={}){return serialize(()=>send(method,url,opts,method!=='get'));}
 function maybeRefresh(){
  return serialize(async()=>{
   if(!cookie()||clock()<nextRefresh)return status();
   nextRefresh=clock()+FAIL_INTERVAL;refreshAt=clock();
   try{
    await send('post',REFRESH_URL,{timeout:10000},true);
    refreshState='Accepted';nextRefresh=clock()+REFRESH_INTERVAL;
   }catch(e){
    const code=e.response?.status;
    refreshState=code===401?'Rejected (401)':code===403?'Denied (403)':code===429?'Rate limited (429)':'Unavailable';
    const retry=Number(e.response?.headers?.['retry-after']);
    if(Number.isFinite(retry)&&retry>0)nextRefresh=Math.max(nextRefresh,clock()+retry*1000);
   }
   return status();
  });
 }
 return{cookie,status,call,maybeRefresh,csrfToken:()=>csrf};
}
const shared=createSession();
module.exports={...shared,createSession,updateFrom,REFRESH_INTERVAL,FAIL_INTERVAL};
