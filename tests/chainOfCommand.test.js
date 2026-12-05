const test=require('node:test'),assert=require('node:assert/strict');
const coc=require('../utils/chainOfCommand'),special=require('../utils/specialTickets'),transfer=require('../utils/ticketTransfer'),tickets=require('../utils/tickets'),assign=require('../utils/ticketAssignments');
const {ChannelType}=require('discord.js');
const user='123456789012345678',owner='123456789012345679',channelId='123456789012345680';
const member=(roles=[],admin=false)=>({roles:{cache:new Map(roles.map(id=>[id,{}]))},permissions:{has:()=>admin}});
test('every management executive and ownership rank can infract; lower teams cannot',()=>{
 for(const id of coc.MANAGEMENT_PLUS)assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:user},member:member([id])}),true,id);
 for(const team of ['qualityControl','supervisory','designer','packages','partnership'])for(const id of coc.ids(team))assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:user},member:member([id])}),false,id);
 assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:user},member:member([],true)}),false);
 assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:owner},member:member()}),true);
});
test('support includes all private reviewer roles but private routes stay restricted',()=>{
 const roles=special.SUPPORT_ROLE_IDS;
 const guild={roles:{cache:new Map(roles.map(id=>[id,{}]))}};
 assert.ok([...special.TYPES.management.roleIds,...special.TYPES.report.roleIds,...coc.MANAGEMENT_PLUS].every(id=>special.supportRoles(guild).includes(id)));
 assert.deepEqual(transfer.route(guild,{},'management').roles,special.TYPES.management.roleIds);
 assert.deepEqual(transfer.route(guild,{},'report').roles,special.TYPES.report.roleIds);
 assert.ok(!transfer.route(guild,{},'report').roles.includes(coc.SUPERVISORY[0]));
 const gid='coc-claim',id=coc.ids('executive')[1];
 tickets.create(gid,channelId,{type:'support',userId:user,staffRoleIds:[]});
 const i={guildId:gid,channelId,guild:{ownerId:owner},user:{id:owner+'1'},member:member([id])};
 assert.equal(assign.change(i,{},channelId,'claim').ticket.claimedBy,i.user.id);
});
test('existing support repair only adds role overwrites in verified general channels',async()=>{
 const gid='coc-repair',roles=special.SUPPORT_ROLE_IDS,edits=[],fetches=[];
 const guild={id:gid,roles:{cache:new Map(roles.map(id=>[id,{}]))}};
 tickets.create(gid,channelId,{type:'support',userId:user,staffRoleIds:[],claimedBy:owner});
 tickets.create(gid,'private',{type:'report',userId:user});
 tickets.create(gid,'order',{type:'order',userId:user});
 tickets.create(gid,'closed',{type:'support',userId:user,closedAt:1});
 const channel={guildId:gid,parentId:'support-category',type:ChannelType.GuildText,topic:'ASTRA-TICKET:v1|type=support|opener='+user,permissionOverwrites:{cache:new Map(),edit:async(id,p)=>edits.push({id,p})}};
 const result=await transfer.syncSupport({user:{id:'bot'},channels:{fetch:async id=>{fetches.push(id);return channel;}}},guild,{ticketCategoryId:'support-category'});
 assert.deepEqual(fetches,[channelId]);assert.equal(result.updated,1);
 assert.deepEqual(edits.map(x=>x.id),roles);assert.ok(edits.every(x=>x.p.ViewChannel&&x.p.SendMessages&&x.p.ReadMessageHistory));
 assert.deepEqual(tickets.get(gid,channelId).staffRoleIds,roles);assert.equal(tickets.get(gid,channelId).claimedBy,owner);
 assert.equal(tickets.get(gid,'private').staffRoleIds,undefined);
});
