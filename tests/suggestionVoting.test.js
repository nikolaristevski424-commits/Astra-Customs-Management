const test=require('node:test');
const assert=require('node:assert/strict');
const feedback=require('../utils/feedback');
const cfg={brandName:'Astra Customs'};
const alice='123456789012345678',bob='123456789012345679',manager='123456789012345680';
function create(guildId,kind='general'){
 return feedback.create(guildId,{kind,title:'New idea',details:'Example',userId:alice,threadId:'thread',messageId:'message'});
}
function interaction(guildId,r,action,user,edits,admin=false){
 const replies=[];
 return {guildId,channelId:'thread',guild:{ownerId:'owner',roles:{cache:new Map()}},user:{id:user},member:{permissions:{has:()=>admin},roles:{cache:new Map()}},customId:'feedback_'+action+'_'+r.id,message:{id:'message',edit:async p=>{edits.push(p);}},deferReply:async()=>{},reply:async p=>{replies.push(p.content);},editReply:async p=>{replies.push(p);},replies};
}
test('one vote per member, repeat removes it, opposite replaces it, legacy records start at zero',()=>{
 const guildId='suggest-votes-toggle';
 const r=create(guildId,'package');
 assert.deepEqual(feedback.totals(r),{up:0,down:0});
 feedback.castVote(guildId,r.id,alice,'up');
 feedback.castVote(guildId,r.id,bob,'down');
 assert.deepEqual(feedback.totals(feedback.state(guildId).items[0]),{up:1,down:1});
 feedback.castVote(guildId,r.id,alice,'down');
 assert.deepEqual(feedback.totals(feedback.state(guildId).items[0]),{up:0,down:2});
 assert.equal(feedback.castVote(guildId,r.id,bob,'down').removed,true);
 assert.deepEqual(feedback.totals(feedback.state(guildId).items[0]),{up:0,down:1});
});
test('regular members can vote, but not moderate; totals update without pinging roles',async()=>{
 const guildId='suggest-public-votes',r=create(guildId),edits=[];
 const a=interaction(guildId,r,'up',alice,edits);
 const b=interaction(guildId,r,'down',bob,edits);
 await Promise.all([feedback.decide(a,cfg),feedback.decide(b,cfg)]);
 assert.equal(edits.length,2);
 const rendered=JSON.stringify(edits.at(-1));
 assert.match(rendered,/Upvote · 1/);
 assert.match(rendered,/Downvote · 1/);
 assert.match(rendered,/Score: 0/);
 assert.deepEqual(edits.at(-1).allowedMentions.roles,[]);
 assert.deepEqual(edits.at(-1).allowedMentions.users,[]);
 const unauthorized=interaction(guildId,r,'deny',bob,edits);
 await feedback.decide(unauthorized,cfg);
 assert.match(unauthorized.replies[0],/Only management/);
 assert.equal(feedback.state(guildId).items[0].status,'Pending');
});
test('management decision preserves votes and closes voting when denied or implemented',async()=>{
 const guildId='suggest-vote-closed',r=create(guildId),edits=[];
 const a=interaction(guildId,r,'up',alice,edits);
 const d=interaction(guildId,r,'deny',manager,edits,true);
 await Promise.all([feedback.decide(a,cfg),feedback.decide(d,cfg)]);
 const saved=feedback.state(guildId).items[0];
 assert.equal(saved.status,'Denied');
 assert.deepEqual(feedback.totals(saved),{up:1,down:0});
 assert.throws(()=>feedback.castVote(guildId,r.id,bob,'up'),/closed/);
 const raw=edits.at(-1).components.map(c=>c.toJSON?.()||c);
 const buttons=raw.flatMap(c=>c.type===1?c.components:[]).filter(c=>/feedback_(up|down)_/.test(c.custom_id));
 assert.equal(buttons.length,2);
 assert.ok(buttons.every(b=>b.disabled));
 assert.doesNotMatch(JSON.stringify(raw),/feedback_escalate_/);
});
test('wrong message, wrong thread and designer reviews cannot be voted on',async()=>{
 const guildId='suggest-vote-invalid',r=create(guildId),edits=[];
 const a=interaction(guildId,r,'up',alice,edits);
 a.message.id='wrong';
 await feedback.decide(a,cfg);
 assert.match(a.replies[0],/no longer valid/);
 const review=create(guildId,'designer-review');
 assert.throws(()=>feedback.castVote(guildId,review.id,bob,'up'),/closed/);
 assert.equal(edits.length,0);
});
test('refresh command is registered',()=>{
 assert.equal(require('../commands/suggest-refresh').data.toJSON().name,'suggest-refresh');
});

test('package suggestions ping lower staff and only the selected designer department',()=>{
 const ids=[...feedback.PACKAGE_STAFF,...Object.values(feedback.CATEGORY_ROLES),...feedback.MANAGEMENT];
 const guild={roles:{cache:new Map(ids.map(id=>[id,{}]))}};
 for(const [cat,id] of Object.entries(feedback.CATEGORY_ROLES)){
  assert.deepEqual(feedback.notificationRoles(guild,'package',cat),[...feedback.PACKAGE_STAFF,id]);
 }
 assert.deepEqual(feedback.notificationRoles(guild,'general',null),feedback.MANAGEMENT);
 assert.deepEqual(feedback.notificationRoles({roles:{cache:new Map()}},'package','uniform'),[]);
 const options=require('../commands/package').data.toJSON().options.find(o=>o.name==='suggest').options;
 const category=options.find(o=>o.name==='category');
 assert.equal(category.required,true);
 assert.equal(category.choices.length,6);
 const r={id:1,kind:'package',category:'uniform',status:'Pending',userId:alice,title:'New pack',details:'Example'};
 const roles=feedback.notificationRoles(guild,'package','uniform');
 const card=feedback.payload(cfg,r,roles);
 assert.match(JSON.stringify(card),/Category:.*Uniforms/);
 assert.deepEqual(card.allowedMentions.roles,roles);
 assert.deepEqual(card.allowedMentions.users,[]);
 assert.ok(!card.allowedMentions.roles.includes(feedback.CATEGORY_ROLES.livery));
});

test('five-hour limits are independent per person and suggestion type and survive failed submissions',()=>{
 const guildId='suggest-cooldown-test',now=Date.now(),limit=5*60*60*1000;
 const data={kind:'general',userId:alice,title:'Idea',details:'Example'};
 const first=feedback.reserveSubmission(guildId,data,now);
 assert.ok(first.record);
 assert.equal(feedback.reserveSubmission(guildId,data,now+1).next,now+limit);
 assert.ok(feedback.reserveSubmission(guildId,{...data,kind:'package',category:'uniform'},now+1).record);
 assert.equal(feedback.reserveSubmission(guildId,{...data,kind:'package',category:'livery'},now+2).next,now+1+limit);
 assert.ok(feedback.reserveSubmission(guildId,{...data,userId:bob},now+2).record);
 feedback.update(guildId,first.record.id,{status:'Submission failed'});
 assert.equal(feedback.nextSubmissionAt(guildId,alice,'general',now+limit-1),now+limit);
 assert.ok(feedback.reserveSubmission(guildId,data,now+limit).record);
 assert.equal(feedback.nextSubmissionAt(guildId,alice,'general',now+limit),now+2*limit);
});
test('concurrent submission attempts only create one thread and one ping per type',async()=>{
 const guildId='suggest-concurrent-submissions',posts=[],replies=[];
 const roles=[...feedback.MANAGEMENT,...feedback.PACKAGE_STAFF,...Object.values(feedback.CATEGORY_ROLES)];
 const guild={roles:{cache:new Map(roles.map(id=>[id,{}]))}};
 const {ChannelType}=require('discord.js');
 const ch={guildId,type:ChannelType.GuildText,threads:{create:async()=>({id:'thread-'+posts.length,send:async p=>{posts.push(p);return{id:'message-'+posts.length};}})}};
 const i={guildId,guild,user:{id:alice},options:{getString:k=>({title:'Idea',details:'Example',category:'uniform'})[k]},client:{channels:{fetch:async()=>ch}},deferReply:async()=>{},editReply:async p=>replies.push(p)};
 await Promise.all([feedback.submit(i,'general'),feedback.submit(i,'general'),feedback.submit(i,'package'),feedback.submit(i,'package')]);
 assert.equal(posts.length,2);
 assert.equal(replies.filter(r=>r.includes('every 5 hours')).length,2);
 assert.equal(feedback.state(guildId).items.length,2);
 assert.deepEqual(posts.find(p=>p.allowedMentions.roles.includes(feedback.CATEGORY_ROLES.uniform)).allowedMentions.roles,[...feedback.PACKAGE_STAFF,feedback.CATEGORY_ROLES.uniform]);
});

test('cloud sync failure prevents suggestion notifications',async()=>{
 const store=require('../utils/store'),original=store.flushStore,guildId='suggest-cooldown-cloud-failure';
 let fetches=0,reply='';
 const i={guildId,user:{id:alice},options:{getString:k=>({title:'Idea',details:'Example'})[k]},deferReply:async()=>{},editReply:async p=>{reply=p;},client:{channels:{fetch:async()=>{fetches++;}}}};
 try{
  store.flushStore=async()=>{throw Error('offline');};
  await feedback.submit(i,'general');
  assert.equal(fetches,0);
  assert.match(reply,/No thread or notification was sent/);
  assert.ok(feedback.nextSubmissionAt(guildId,alice,'general')>Date.now());
 }finally{store.flushStore=original;}
});
