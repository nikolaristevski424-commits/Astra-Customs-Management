const test=require('node:test');
const assert=require('node:assert/strict');
const {ChannelType,MessageFlags}=require('discord.js');
const command=require('../commands/portfolio');
const panel=require('../commands/panel');
const profiles=require('../utils/designerProfiles');
const portfolio=require('../utils/portfolio');
test('unified panel publish exposes every supported panel',()=>{
 const publish=panel.data.toJSON().options.find(o=>o.name==='publish');
 assert.deepEqual(publish.options.find(o=>o.name==='type').choices.map(c=>c.value).sort(),Object.keys(panel.BUILDERS).sort());
});
test('portfolio creates one thread, pings only the designer, updates in place and recovers a deleted thread',async()=>{
 const original={get:profiles.get,set:profiles.set,list:portfolio.listByDesigner};
 let record={},created=0,sends=0,edits=0,deleted=false;
 const user={id:'123456789012345678',username:'Example',displayAvatarURL:()=> 'https://cdn.discordapp.com/embed/avatars/0.png'};
 const guildId='999999999999999999',parentId=command.PORTFOLIO_CHANNEL_ID;
 let thread;
 const parent={id:parentId,guildId,type:ChannelType.GuildText,threads:{async create(opts){
  created++;assert.equal(opts.name,'Example Portfolio');assert.equal(opts.type,ChannelType.PublicThread);
  thread={id:String(created),parentId,guildId,isThread:()=>true,archived:false,locked:false,
   async send(payload){sends++;assert.deepEqual(payload.allowedMentions,{parse:[],users:[user.id]});assert.ok(payload.flags&MessageFlags.IsComponentsV2);const rendered=JSON.stringify(payload.components);assert.match(rendered,/previous work/);assert.match(rendered,/portfolio-banner\.png/);assert.match(rendered,/astra-footer-2026\.webp/);assert.ok(rendered.includes(record.specialties));assert.equal(payload.embeds,undefined);return{id:'message'+created};},
   messages:{async fetch(){return{async edit(payload){edits++;assert.ok(payload.flags&MessageFlags.IsComponentsV2);const rendered=JSON.stringify(payload.components);assert.match(rendered,/portfolio-banner\.png/);assert.match(rendered,/astra-footer-2026\.webp/);assert.match(rendered,/Logos/);assert.deepEqual(payload.embeds,[]);assert.deepEqual(payload.allowedMentions,{parse:[]});}};}}};
  return thread;
 }}};
 const interaction={guildId,client:{channels:{async fetch(id){if(id===parentId)return parent;if(deleted){deleted=false;throw Object.assign(Error('Unknown Channel'),{code:10003});}return thread;}}}};
 const cfg={brandName:'Astra Customs',accentColor:'#8866ff'};
 try{
  profiles.get=()=>record;profiles.set=(g,u,s,meta)=>{record={...record,...meta,specialties:s};return record;};portfolio.listByDesigner=()=>[];
  const first=await command.createOrUpdateProfile(interaction,cfg,user,'Liveries');
  assert.equal(first.created,true);assert.equal(sends,1);assert.equal(record.threadId,'1');
  const second=await command.createOrUpdateProfile(interaction,cfg,user,'Logos');
  assert.equal(second.created,false);assert.equal(created,1);assert.equal(edits,1);assert.equal(sends,1);
  deleted=true;
  const third=await command.createOrUpdateProfile(interaction,cfg,user,'Uniforms');
  assert.equal(third.created,true);assert.equal(created,2);assert.equal(sends,2);assert.equal(record.threadId,'2');
 }finally{profiles.get=original.get;profiles.set=original.set;portfolio.listByDesigner=original.list;}
});
