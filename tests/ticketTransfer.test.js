const test=require('node:test');
const assert=require('node:assert/strict');
const {ChannelType,PermissionsBitField}=require('discord.js');
const transfer=require('../utils/ticketTransfer');
const tickets=require('../utils/tickets');
const special=require('../utils/specialTickets');
const queue=require('../utils/sponsoredQueue');
const recovery=require('../utils/ticketRecovery');
const userId='123456789012345678',owner='123456789012345679',bot='123456789012345680';
test('transfer command exposes correct department choices',()=>{
 const cmd=require('../commands/ticket').data.toJSON().options.find(x=>x.name==='transfer');
 assert.deepEqual(cmd.options[0].choices.map(x=>x.value),['support','management','marketplace','report']);
});
test('report, order, closed tickets and active marketplace bookings are protected',()=>{
 const t={type:'support',channelId:'c',userId};
 assert.equal(transfer.validate(t,'marketplace'),null);
 assert.equal(transfer.validate({...t,type:'management'},'marketplace'),null);
 assert.match(transfer.validate({...t,type:'report'},'marketplace'),/Confidential/);
 assert.match(transfer.validate({...t,type:'management'},'support'),/Private/);
 assert.match(transfer.validate({...t,type:'order',orderId:1},'marketplace'),/Order/);
 assert.match(transfer.validate({...t,closingAt:1},'marketplace'),/active/);
 assert.match(transfer.validate({...t,type:'marketplace'},'management',[{status:'queued',buyerId:userId,ticketId:'c'}]),/pending sponsorship/);
});
test('in-place support to marketplace transfer updates permissions, recovery topic and sponsorship link',async()=>{
 const guildId='transfer-test',channelId='123456789012345681',roles=special.TYPES.marketplace.roleIds;
 const guild={id:guildId,ownerId:owner,roles:{everyone:{id:guildId},cache:new Map(roles.map(x=>[x,{}]))},channels:{fetch:async id=>({id,guildId,type:ChannelType.GuildCategory})}};
 let edit,posts=[];
 const channel={id:channelId,edit:async p=>{edit=p;},send:async p=>{posts.push(p);}};
 tickets.create(guildId,channelId,{type:'support',userId,reason:'Need an ad',priority:'high',claimedBy:'old-reviewer',locked:true,staffRoleIds:['1497415634915561603'],createdAt:123});
 const i={guildId,guild,channel,member:{roles:{cache:new Map()},permissions:{has:()=>true}},user:{id:owner},client:{user:{id:bot},users:{fetch:async()=>({username:'Example'})}}};
 const result=await transfer.transfer(i,{},'marketplace','Paid ad request');
 const saved=tickets.get(guildId,channelId);
 assert.equal(result.notified,true);assert.equal(saved.type,'marketplace');assert.equal(saved.createdAt,123);assert.equal(saved.reason,'Need an ad');assert.equal(saved.priority,'high');assert.equal(saved.claimedBy,null);assert.equal(saved.locked,true);
 assert.equal(saved.transferHistory[0].previousAssignee,'old-reviewer');
 assert.equal(edit.parent,special.CATEGORY_ID);assert.equal(edit.name,'marketplace-example');assert.equal(recovery.parseTopic(edit.topic).type,'marketplace');
 assert.ok(!edit.permissionOverwrites.some(x=>x.id==='1497415634915561603'));
 assert.ok(edit.permissionOverwrites.find(x=>x.id===userId).deny.includes(PermissionsBitField.Flags.SendMessages));
 assert.equal(queue.ticketFor(guildId,userId,null,channelId),channelId);
 assert.equal(posts.length,2);assert.match(JSON.stringify(posts[1]),/Marketplace Ticket/);
});
test('failed Discord permission update does not modify the stored ticket',async()=>{
 const guildId='transfer-failure',channelId='123456789012345682',roles=special.TYPES.marketplace.roleIds;
 tickets.create(guildId,channelId,{type:'support',userId,reason:'Ad'});
 const i={guildId,guild:{ownerId:owner,roles:{everyone:{id:guildId},cache:new Map(roles.map(x=>[x,{}]))},channels:{fetch:async()=>({guildId,type:ChannelType.GuildCategory})}},channel:{id:channelId,edit:async()=>{throw Error('Missing Permissions');}},user:{id:owner},member:{},client:{user:{id:bot},users:{fetch:async()=>({username:'Example'})}}};
 await assert.rejects(transfer.transfer(i,{},'marketplace'),/Missing Permissions/);
 assert.equal(tickets.get(guildId,channelId).type,'support');
});
