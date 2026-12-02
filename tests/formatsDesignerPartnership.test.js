const test=require('node:test');
const assert=require('node:assert/strict');
const {ChannelType}=require('discord.js');
const formats=require('../commands/formats'),partner=require('../utils/designerPartnership'),store=require('../utils/store');
const cfg={brandName:'Astra Customs'};
const owner='123456789012345678',other='123456789012345679';
function member(id){return {id,permissions:{has:()=>false},roles:{cache:new Map()}};}
test('formats picker contains all six templates and manual report ID',()=>{
 assert.equal(formats.data.toJSON().name,'formats');
 const p=formats.menu(cfg,owner);
 const select=p.components.at(-1).toJSON().components[0];
 assert.equal(select.custom_id,'astra_format_'+owner);
 assert.deepEqual(select.options.map(o=>o.value),['report','appeal','partnership','fastpass','qc','intern']);
 for(const t of Object.values(formats.templates))assert.ok(t.text.length<2000);
 assert.match(formats.templates.report.text,/Staff will assign/);
 assert.match(formats.templates.qc.text,/bribe/);
 assert.match(formats.templates.intern.text,/11\. \*\*Do you understand/);
});
test('formats selection sends once, only for authorized menu opener',async()=>{
 const sent=[],replies=[];
 const guildId='formats-test';
 const i={guildId,guild:{ownerId:owner},user:{id:owner},member:member(owner),customId:'astra_format_'+owner,message:{id:'menu1'},values:['report'],channel:{send:async p=>{sent.push(p);return{url:'message-url'};}},deferUpdate:async()=>{},editReply:async()=>{},followUp:async p=>replies.push(p),reply:async p=>replies.push(p)};
 await Promise.all([formats.handleSelect(i),formats.handleSelect(i)]);
 assert.equal(sent.length,1);assert.match(sent[0].content,/Report A User/);
 assert.deepEqual(sent[0].allowedMentions.parse,[]);
 await formats.handleSelect({...i,user:{id:other},member:member(other)});
 assert.equal(sent.length,1);
});
test('designer partnership accepts only two required options and uses exact Astra branding and role',()=>{
 const opts=require('../commands/designer').data.toJSON().options.find(o=>o.name==='partnership').options;
 assert.deepEqual(opts.map(o=>o.name),['server','invite']);
 assert.ok(opts.every(o=>o.required));
 const p=partner.announcement(cfg,'Example','https://discord.gg/example');
 assert.equal(p.components[0].toJSON().content,'<@&1566227474688381088>');
 assert.deepEqual(p.allowedMentions.roles,['1566227474688381088']);
 assert.match(JSON.stringify(p),/Example X Astra Customs/);
 assert.match(JSON.stringify(p),/discord.gg\/pap89wQJpk/);
});
test('designer partnership posts to designated channel once and persists without standard commission',async()=>{
 const guildId='designer-partner-test',posted=[],replies=[],destinations=[];
 const i={guildId,guild:{ownerId:owner},user:{id:owner},member:member(owner),options:{getString:k=>k==='server'?'Example':'https://discord.gg/example?utm_source=discord'},client:{channels:{fetch:async id=>{destinations.push(id);return{guildId,type:ChannelType.GuildText,send:async p=>{posted.push(p);return{id:'message',url:'https://discord.com/channels/guild/channel/message'};}};}}},deferReply:async()=>{},editReply:async p=>replies.push(p),reply:async p=>replies.push(p)};
 await Promise.all([partner.execute(i,cfg),partner.execute(i,cfg)]);
 assert.equal(posted.length,1);
 assert.ok(destinations.every(id=>id==='1554858358765392012'));
 const records=store.get(partner.NAME,guildId,{items:[]}).items;
 assert.equal(records.length,1);assert.equal(records[0].status,'published');assert.equal(records[0].invite,'https://discord.gg/example');
 await partner.execute({...i,user:{id:other},member:member(other)},cfg);
 assert.equal(posted.length,1);
});

test('designer partnership strictly requires explicit executive or ownership access',async()=>{
 const prev={...process.env};
 const execRole='123456789012345681',execUser='123456789012345682',ownerRole='123456789012345683',managerRole='123456789012345684',partnerRole='123456789012345685';
 process.env.EXECUTIVE_ROLE_IDS=execRole;
 process.env.EXECUTIVE_USER_IDS=execUser;
 process.env.OWNERSHIP_ROLE_IDS=ownerRole;
 process.env.OWNERSHIP_USER_IDS='';
 const config={managerRoleIds:[managerRole],partnershipApplicationAcceptRoleId:[partnerRole]};
 const i=(id,roles=[],admin=false)=>({guild:{ownerId:owner},user:{id},member:{id,permissions:{has:()=>admin},roles:{cache:new Map(roles.map(r=>[r,{}]))}}});
 try{
  assert.equal(partner.allowed(i(owner),config),true);
  assert.equal(partner.allowed(i(other,[ownerRole]),config),true);
  assert.equal(partner.allowed(i(other,[execRole]),config),true);
  assert.equal(partner.allowed(i(execUser),config),true);
  for(const denied of [i(other),i(other,[managerRole]),i(other,[partnerRole]),i(other,[],true)]){
   assert.equal(partner.allowed(denied,config),false);
   let reply;
   await partner.execute({...denied,reply:async p=>{reply=p;}},config);
   assert.match(reply.content,/Only Executive Team or Ownership/);
   assert.equal(reply.flags,64);
  }
 }finally{
  for(const key of ['EXECUTIVE_ROLE_IDS','EXECUTIVE_USER_IDS','OWNERSHIP_ROLE_IDS','OWNERSHIP_USER_IDS'])if(prev[key]===undefined)delete process.env[key];else process.env[key]=prev[key];
 }
});
