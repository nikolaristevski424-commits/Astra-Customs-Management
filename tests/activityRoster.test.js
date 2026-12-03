const test=require('node:test');
const assert=require('node:assert/strict');
const cmd=require('../commands/activity'),activity=require('../utils/activity');
const a='123456789012345678',b='123456789012345679',c='123456789012345680';
const cfg={brandName:'Astra Customs'};
test('response button stays available after closure and counts use the original roster',()=>{
 const r={id:1,roleId:a,createdAt:Date.now(),status:'completed',targetIds:[a,b,c,b],voterIds:[a,a,'123456789012345681'],loaExemptUserIds:[c]};
 const row=cmd.buildRow(r).toJSON().components;
 assert.equal(row[0].disabled,true);assert.equal(row[1].label,'View Responses');assert.notEqual(row[1].disabled,true);
 assert.deepEqual(cmd.roster(r),{reacted:[a],pending:[b],exempt:[c],total:3});
 const p=cmd.rosterPayload(r,a);
 assert.match(p.content,/Did not respond by deadline \(1\)/);
 assert.match(p.content,/Recorded LOA exemptions \(1\)/);
 assert.deepEqual(p.allowedMentions.users,[]);
});
test('legacy records do not invent missing members, long lists paginate safely',()=>{
 assert.equal(cmd.roster({voterIds:[a]}).pending,null);
 const targets=Array.from({length:300},(_,i)=>String(100000000000000000n+BigInt(i)));
 const r={id:1,roleId:a,createdAt:Date.now(),targetIds:targets,voterIds:targets.slice(0,150)};
 const p=cmd.rosterPayload(r,a);
 assert.ok(p.content.length<2000);assert.match(p.content,/Page 1 of 10/);
 assert.equal(p.components[0].toJSON().components[0].disabled,true);
 assert.match(cmd.rosterPayload(r,a,99).content,/Page 10 of 10/);
});
test('only authorized managers can open response list and original message must match',async()=>{
 const guildId='activity-roster-access',r=activity.create(guildId,{roleId:a,targetIds:[a,b],voterIds:[a]});
 activity.attachMessage(guildId,r.id,'message','channel');
 const replies=[];
 const i={guildId,guild:{ownerId:a},user:{id:a},member:{id:a,permissions:{has:()=>false},roles:{cache:new Map()}},channelId:'channel',message:{id:'message'},customId:'activity_roster_'+r.id,reply:async p=>replies.push(p)};
 await cmd.handleRoster(i,cfg);
 assert.equal(replies[0].flags,64);assert.match(replies[0].content,/Reacted \(1\)/);
 await cmd.handleRoster({...i,user:{id:b},member:{...i.member,id:b}},cfg);
 assert.match(replies[1].content,/Only management/);
 await cmd.handleRoster({...i,message:{id:'wrong'}},cfg);
 assert.match(replies[2].content,/no longer valid/);
 assert.ok(cmd.data.toJSON().options.some(o=>o.name==='refresh'));
});
