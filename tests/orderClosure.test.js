const test=require('node:test'),assert=require('node:assert/strict');
const policy=require('../utils/orderClosure'),coc=require('../utils/chainOfCommand'),tickets=require('../utils/tickets'),close=require('../commands/close'),request=require('../commands/close-request');
const guildId='1488378242846036070',owner='123456789012345678',customer='123456789012345679',channelId='123456789012345680';
function member(roles=[],admin=false){return {roles:{cache:new Map(roles.map(id=>[id,{}]))},permissions:{has:()=>admin}};}
function actor(roles=[],admin=false,user=customer){return {guild:{id:guildId,ownerId:owner},user:{id:user},member:member(roles,admin)};}
test('only official executive and ownership roles may close orders, including individual ranks',()=>{
 for(const id of policy.EXECUTIVE_PLUS)assert.equal(policy.canCloseOrder(actor([id])),true,id);
 for(const team of ['management','supervisory','designer','qualityControl','packages','partnership'])for(const id of coc.ids(team))assert.equal(policy.canCloseOrder(actor([id])),false,id);
 assert.equal(policy.canCloseOrder(actor([],true)),false);
 assert.equal(policy.canCloseOrder(actor([],false,owner)),true);
 assert.equal(close.canClose(member([],true),{},{type:'order'},actor([],true)),false);
 assert.equal(close.canClose(member(),{},{type:'support'}),false);
 assert.equal(close.canClose(member([],true),{},{type:'support'}),true);
 assert.equal(policy.isOrder({type:'support',orderId:1}),true);
});
test('order close backend requires current executive membership and never accepts timeout actor',async()=>{
 const client={guilds:{cache:new Map([[guildId,{id:guildId,ownerId:owner,members:{fetch:async()=>member(coc.ids('executive'))}}]])}};
 assert.equal(await policy.verifyActor(client,guildId,customer),true);
 assert.equal(await policy.verifyActor(client,guildId,'automatic 24-hour timeout'),false);
 client.guilds.cache.get(guildId).members.fetch=async()=>member(coc.ids('management'),true);
 assert.equal(await policy.verifyActor(client,guildId,customer),false);
 tickets.create(guildId,channelId,{type:'order',userId:customer,orderId:1});
 let fetched=0;client.channels={fetch:async()=>{fetched++;throw Error('must not fetch');}};
 assert.equal(await require('../utils/ticketClosing').closeTicket(client,guildId,{},channelId,customer),false);
 assert.equal(fetched,0);
 assert.equal(tickets.get(guildId,channelId).closedAt,undefined);
});
test('customer and executive cannot schedule timed order closure; old requests are cancelled',async()=>{
 tickets.create(guildId,channelId,{type:'order',userId:customer,orderId:2,closeRequest:{status:'pending',deadlineAt:Date.now()+86400000,messageId:'old'}});
 const replies=[];
 for(const a of [actor(),actor(coc.ids('executive'))])await request.execute({...a,guildId,channelId,reply:async p=>replies.push(p)});
 assert.ok(replies.every(p=>p.content===policy.NO_AUTO));
 const edits=[];
 await require('../services/ticketCloseRequests').processDueRequests({guilds:{cache:new Map([[guildId,{}]])},channels:{fetch:async()=>({messages:{fetch:async()=>({edit:async p=>edits.push(p)})}})}});
 assert.equal(tickets.get(guildId,channelId).closeRequest.status,'kept-open');
 assert.equal(tickets.get(guildId,channelId).closedAt,undefined);
 assert.equal(edits.length,1);
});
test('order cards label closure as executive only without changing general tickets',()=>{
 const progress=require('../utils/orderProgress'),cards=require('../utils/ticketCards');
 assert.match(JSON.stringify(progress.controls({id:1,ticketChannelId:channelId,status:'Paid'})),/Executive: Close Now/);
 assert.match(JSON.stringify(cards.buttons(channelId,{order:true})),/Executive: Confirm Close/);
 assert.match(JSON.stringify(cards.buttons(channelId)),/Request Close/);
});
