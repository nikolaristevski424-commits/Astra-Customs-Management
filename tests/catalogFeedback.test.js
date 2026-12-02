const test=require('node:test');
const assert=require('node:assert/strict');
const {ChannelType}=require('discord.js');
const routing=require('../utils/catalogRouting'),feedback=require('../utils/feedback'),packages=require('../utils/packages'),bundles=require('../utils/bundles');
const cfg={brandName:'Astra Customs'};
test('catalog review and department IDs match the requested routing',()=>{
 assert.equal(routing.REVIEW_CHANNEL,'1565123660514336860');
 assert.deepEqual(Object.values(routing.CATEGORIES).map(c=>c.id),['1543048269238763672','1543048294635143168','1543048658088497192','1543048612957659226','1543048826992992276','1546502128544129085']);
 const i={user:{id:'designer'},member:{permissions:{has:()=>false},roles:{cache:new Map([[routing.DESIGNER_ROLE,{}]])}},guild:{ownerId:'owner'}};
 assert.equal(routing.canCreate(i,cfg),true);
 assert.equal(routing.canCreate({...i,member:{permissions:{has:()=>false},roles:{cache:new Map()}}},cfg),false);
 assert.equal(routing.category({name:'Police liveries'}),'livery');
 assert.equal(routing.category({name:'Uniform and logo'}),null);
});
test('public approved catalog card excludes private delivery data and bundle notes',()=>{
 const p={id:1,name:'Uniform pack',createdBy:'123456789012345678',price:100,description:'Five uniforms',files:[{name:'private-file'}],deliveryText:'SECRET-CODE',deliveryLinks:['https://private.example']};
 const card=JSON.stringify(routing.listing(cfg,'package',p,'uniform'));
 assert.match(card,/Five uniforms/);assert.doesNotMatch(card,/SECRET-CODE|private-file|private.example/);
 assert.doesNotMatch(JSON.stringify(routing.listing(cfg,'bundle',{id:2,bundleType:'Uniform set',designerId:p.createdBy,totalAfterTax:150,notes:'PRIVATE'},'uniform')),/PRIVATE/);
});
test('approved package creates a thread only in its destination and records the listing ID',async()=>{
 const guildId='catalog-routing-test';
 const p=packages.create(guildId,{name:'Uniform package',category:'uniform',price:100,description:'Five uniforms',createdBy:'123456789012345678'});
 packages.updateStatus(guildId,p.id,'pending');
 let fetches=[],posts=[];
 const ch={guildId,type:ChannelType.GuildText,threads:{create:async o=>{posts.push(o);return{id:'catalog-thread',send:async payload=>{posts.push(payload);return{id:'starter',url:'https://discord.com/channels/guild/catalog-thread/starter'}}};}}};
 const i={guildId,user:{id:'reviewer'},client:{channels:{fetch:async id=>{fetches.push(id);return ch;}}}};
 const updated=await routing.approve(i,cfg,'package',p.id);
 assert.deepEqual(fetches,['1543048269238763672']);assert.equal(updated.status,'approved');assert.equal(updated.catalogThreadId,'catalog-thread');assert.equal(posts.length,2);
 await assert.rejects(routing.approve(i,cfg,'package',p.id),/no longer pending/);assert.equal(posts.length,2);
});
test('suggestion and designer review commands are registered and controls show statuses',()=>{
 assert.equal(feedback.DEST.general,'1497065670389665833');assert.equal(feedback.DEST.package,'1543051045918216222');
 assert.equal(require('../commands/suggest').data.toJSON().name,'suggest');
 assert.ok(require('../commands/package').data.toJSON().options.some(x=>x.name==='suggest'));
 assert.ok(require('../commands/designer').data.toJSON().options.some(x=>x.name==='review'));
 const r={id:1,kind:'general',title:'Idea',details:'Example',userId:'123456789012345678',status:'Pending'};
 const s=JSON.stringify(feedback.payload(cfg,r));
 assert.match(s,/feedback_escalate_1/);assert.match(s,/feedback_planned_1/);assert.match(s,/feedback_deny_1/);
 assert.doesNotMatch(JSON.stringify(feedback.payload(cfg,{...r,status:'Denied'})),/feedback_escalate_1/);
 assert.match(JSON.stringify(require('../commands/designer').reviewCard(cfg,{...r,designerId:r.userId,product:'Logo',rating:4,comments:'Fast'})),/★★★★☆/);
});

test('designer review uses only the fixed destination, regardless of stored or environment overrides',async()=>{
 const command=require('../commands/designer');
 assert.deepEqual(command.data.toJSON().options.map(o=>o.name),['review','partnership']);
 assert.equal(command.REVIEW_CHANNEL_ID,'1577099135058710610');
 const guildId='fixed-review-destination-test',designerId='123456789012345678',buyerId='123456789012345679';
 const state=feedback.state(guildId);
 state.reviewChannelId='old-channel';
 const previous=process.env.DESIGNER_REVIEW_CHANNEL_ID;
 process.env.DESIGNER_REVIEW_CHANNEL_ID='env-channel';
 const destinations=[],posts=[];
 try{
  const values={designer:{id:designerId,bot:false},product:'Logo',rating:5,comments:'Excellent @everyone <@&123456789012345680> <@123456789012345681>'};
  const i={guildId,user:{id:buyerId},options:{getUser:k=>values[k],getString:k=>values[k],getInteger:k=>values[k]},guild:{members:{fetch:async()=>({roles:{cache:new Map([[routing.DESIGNER_ROLE,{}]])}})}},client:{channels:{fetch:async id=>{destinations.push(id);return{id,guildId,type:ChannelType.GuildText,send:async p=>{posts.push(p);return{id:'review-message'};}};}}},deferReply:async()=>{},editReply:async()=>{}};
  await command.execute(i);
  assert.deepEqual(destinations,['1577099135058710610']);
  assert.equal(posts.length,1);
  assert.equal(posts[0].components[0].toJSON().content,'<@'+designerId+'>');
  assert.deepEqual(posts[0].allowedMentions,{parse:[],users:[designerId],roles:[],repliedUser:false});
  assert.equal(feedback.state(guildId).items[0].channelId,'1577099135058710610');
 }finally{if(previous===undefined)delete process.env.DESIGNER_REVIEW_CHANNEL_ID;else process.env.DESIGNER_REVIEW_CHANNEL_ID=previous;}
});
