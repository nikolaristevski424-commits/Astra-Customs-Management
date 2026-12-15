const test=require('node:test');
const assert=require('node:assert/strict');
const queue=require('../utils/sponsoredQueue');
const portfolio=require('../commands/portfolio');
const paid=require('../commands/paid');
const DAY=86400000;
test('shared schedule uses three days regardless of ping',()=>{
 const t=Date.UTC(2026,11,1);
 const items=[{id:1,kind:'ad',status:'queued',requestedAt:t,pingType:'everyone'},{id:2,kind:'giveaway',status:'queued',requestedAt:t,pingType:'here'},{id:3,kind:'ad',status:'queued',requestedAt:t,pingType:'everyone'}];
 assert.deepEqual(queue.schedule({items,lastPostedAt:0},t).map(x=>x.due),[t,t+3*DAY,t+6*DAY]);
 assert.equal(queue.schedule({items,lastPostedAt:t,lastPing:'everyone'},t)[0].due,t+3*DAY);
 assert.equal(queue.parseDate('2026-12-01T12:00-06:00'),t+18*3600000);
 assert.equal(queue.parseDate('2026-12-01'),t+18*3600000);
});
test('forum tags are mapped to actual tag IDs and unknown specialties require a choice',()=>{
 const parent={availableTags:[{name:'Livery Designer',id:'1'},{name:'Uniform Designer',id:'2'},{name:'Logos',id:'3'}]};
 assert.deepEqual(portfolio.forumTags(parent,'Liveries, Uniforms'),['1','2']);
 assert.deepEqual(portfolio.forumTags(parent,'Testing','Logos'),['3']);
 assert.throws(()=>portfolio.forumTags(parent,'Testing'),/Choose at least one/);
});
test('paid command has scheduling and ownership review operations',()=>{
 assert.deepEqual(paid.data.toJSON().options.map(x=>x.name),['ad','giveaway','backup','queue','cancel','reschedule','link-ticket','resolve']);
});

test('priority takes the next regular slot without skipping cooldown',()=>{
 const t=Date.UTC(2026,11,1,18);
 const items=[{id:1,status:'queued',requestedAt:t,pingType:'here'},{id:2,status:'queued',requestedAt:t+1000,pingType:'everyone',tier:'priority'}];
 const result=queue.schedule({items,lastPostedAt:t,lastPing:'everyone'},t);
 assert.deepEqual(result.map(x=>x.id),[2,1]);
 assert.deepEqual(result.map(x=>x.due),[t+3*DAY,t+6*DAY]);
});
test('instant bypasses cooldown but never posts twice on a Chicago calendar day',()=>{
 const t=Date.UTC(2026,11,1,18);
 const items=[{id:1,status:'queued',requestedAt:t,pingType:'here'},{id:2,status:'queued',requestedAt:t,pingType:'everyone',tier:'instant'},{id:3,status:'queued',requestedAt:t,pingType:'here',tier:'instant'}];
 const result=queue.schedule({items,lastPostedAt:t,lastPing:'everyone'},t);
 assert.deepEqual(result.map(x=>x.id),[2,3,1]);
 assert.equal(result[0].due,Date.UTC(2026,11,2,6));
 assert.equal(result[1].due,Date.UTC(2026,11,3,6));
 assert.equal(result[2].due,result[1].due+3*DAY);
 assert.equal(queue.schedule({items:[items[1]],lastPostedAt:t-DAY,lastPing:'everyone'},t)[0].due,t);
});
test('only one sponsorship panel choice is registered',()=>{
 const panel=require('../commands/panel');
 const commands=panel.data.toJSON().options.map(x=>x.name);
 assert.ok(commands.includes('sponsorships'));
 assert.ok(!commands.includes('paid-ads')&&!commands.includes('sponsored-giveaways'));
});

test('upgrades record every displaced booking and preserve old and new positions',()=>{
 const t=Date.UTC(2026,11,1,18),items=[1,2,3].map(id=>({id,status:'queued',requestedAt:t,pingType:'here',server:'Example '+id,kind:'ad',invite:'https://discord.gg/example'}));
 const s={items,lastPostedAt:t,lastPing:'here'};
 queue.captureChanges(s,[],queue.schedule(s,t));
 const before=queue.schedule(s,t);
 items[2].tier='priority';
 queue.captureChanges(s,before,queue.schedule(s,t));
 assert.deepEqual(queue.schedule(s,t).map(x=>x.id),[3,1,2]);
 for(const item of items)assert.equal(item.queueNotices.length,2);
 assert.equal(items[0].queueNotices[1].previous.position,1);
 assert.equal(items[0].queueNotices[1].current.position,2);
 assert.equal(items[2].queueNotices[1].previous.position,3);
 assert.equal(items[2].queueNotices[1].current.position,1);
 const payload=queue.queueNoticePayload({brandName:'Astra Customs'},items[2],items[2].queueNotices[1]);
 const embeds=payload.embeds.map(e=>e.toJSON());
 assert.equal(embeds[1].title,'Sponsorship Queue Updated');
 assert.equal(embeds[1].fields[0].value,'#3');
 assert.equal(embeds[1].fields[1].value,'#1');
 assert.match(embeds[1].description,/350 Robux/);
 assert.match(embeds.at(-1).image.url,/astra-footer-2026/);
 const n=items[0].queueNotices.length;
 queue.captureChanges(s,queue.schedule(s,t),queue.schedule(s,t));
 assert.equal(items[0].queueNotices.length,n);
});
test('upgrade commands allow searchable existing booking IDs',()=>{
 const priority=require('../commands/priority'),instant=require('../commands/instant');
 assert.equal(priority.data.toJSON().options[0].autocomplete,true);
 assert.equal(instant.data.toJSON().options[0].name,'post');
 assert.equal(instant.data.toJSON().options[0].options[0].autocomplete,true);
});

test('ticket routing is restricted to the buyer and marketplace category',()=>{
 const tickets=require('../utils/tickets'),special=require('../utils/specialTickets'),recovery=require('../utils/ticketRecovery');
 const original={get:tickets.get,list:tickets.list};
 const buyer='123456789012345678',records=[{channelId:'ticket1',type:'marketplace',userId:buyer},{channelId:'ticket2',type:'report',userId:buyer},{channelId:'ticket3',type:'marketplace',userId:'other'}];
 try{
  tickets.get=(g,id)=>records.find(x=>x.channelId===id);tickets.list=()=>records;
  assert.equal(queue.ticketFor('guild',buyer),'ticket1');
  assert.throws(()=>queue.ticketFor('guild',buyer,'ticket2'),/marketplace/);
  assert.throws(()=>queue.ticketFor('guild',buyer,'ticket3'),/marketplace/);
  assert.equal(recovery.parseTopic(recovery.topicFor({type:'marketplace',userId:buyer})).type,'marketplace');
  assert.equal(recovery.allowedParent({parentId:special.CATEGORY_ID},{},'marketplace'),true);
  assert.deepEqual(special.TYPES.marketplace.roleIds,special.TYPES.management.roleIds);
 }finally{tickets.get=original.get;tickets.list=original.list;}
});
test('upward and downward notifications are color coded',()=>{
 const item={id:1,kind:'ad',server:'Example',invite:'https://discord.gg/example'};
 const cfg={brandName:'Astra Customs'};
 const event={previous:{position:3,due:1000},current:{position:1,due:2000,tier:'priority'}};
 const up=queue.queueNoticePayload(cfg,item,event).embeds[1].toJSON();
 assert.equal(up.color,0x28a88e);assert.match(up.description,/Moved up/);
 const down=queue.queueNoticePayload(cfg,item,{previous:event.current,current:{position:4,due:3000,tier:'standard'}}).embeds[1].toJSON();
 assert.equal(down.color,0xde6571);assert.match(down.description,/Moved down/);
});
test('instant posting tomorrow resets regular dates using the uniform interval',()=>{
 const t=Date.UTC(2026,11,1,18),next=Date.UTC(2026,11,2,6);
 const items=[{id:1,status:'queued',requestedAt:t,pingType:'here'},{id:2,status:'queued',requestedAt:t,pingType:'everyone',tier:'instant'}];
 const before=queue.schedule({items:[items[0]],lastPostedAt:t,lastPing:'here'},t);
 const after=queue.schedule({items,lastPostedAt:t,lastPing:'here'},t);
 assert.equal(after[0].due,next);assert.equal(after[1].due,next+3*DAY);assert.ok(after[1].due>before[0].due);
});

test('paid bookings have an optional date and the calculator uses the live queue without mutating it',()=>{
 const options=paid.data.toJSON().options;
 for(const name of ['ad','giveaway']){
  const date=options.find(x=>x.name===name).options.find(x=>x.name==='date');
  assert.ok(date);assert.notEqual(date.required,true);
 }
 const t=Date.UTC(2026,11,1,18),s={counter:2,items:[{id:1,status:'queued',requestedAt:t,pingType:'here'}],lastPostedAt:t,lastPing:'everyone'};
 const original=JSON.stringify(s),result=queue.estimate(s,'everyone',t);
 assert.equal(result.length,3);
 assert.equal(result.find(x=>x.tier==='instant').due,Date.UTC(2026,11,2,6));
 assert.equal(result.find(x=>x.tier==='priority').position,1);
 assert.equal(result.find(x=>x.tier==='standard').position,2);
 assert.equal(JSON.stringify(s),original);
 assert.match(queue.paidBanner(),/paid-ad-banner\.webp$/);
});

test('deleted sponsorship panel is forgotten after one failure without changing the queue',async()=>{
 const store=require('../utils/store'),guildId='deleted-sponsor-panel-test';
 const booking={id:1,status:'queued',requestedAt:Date.now(),kind:'ad',pingType:'here'};
 store.set('sponsoredQueue',guildId,{counter:2,items:[booking],panels:{shared:{channelId:'c1',messageId:'m1'}},lastPostedAt:123,lastPing:'everyone',giveawayChannelId:'g1'});
 let attempts=0;
 const client={user:{id:'bot'},channels:{fetch:async()=>({guildId,messages:{fetch:async options=>{attempts++;assert.equal(options.message,'m1');assert.equal(options.force,true);throw Object.assign(new Error('Unknown Message'),{code:10008});}}})}};
 await queue.refresh(client,guildId);
 await queue.refresh(client,guildId);
 assert.equal(attempts,1);
 assert.deepEqual(queue.state(guildId).panels,{});
 assert.deepEqual(queue.state(guildId).items,[booking]);
 assert.equal(queue.state(guildId).lastPostedAt,123);
 assert.equal(queue.state(guildId).giveawayChannelId,'g1');
});
test('deleted channel and messages deleted during edit are removed from tracking',async()=>{
 const guildId='deleted-sponsor-channel-test';
 queue.recordPanel(guildId,'shared','c1','m1');
 await queue.refresh({channels:{fetch:async()=>{throw Object.assign(new Error('Unknown Channel'),{code:10003});}}},guildId);
 assert.deepEqual(queue.state(guildId).panels,{});
 queue.recordPanel(guildId,'shared','c2','m2');
 const client={user:{id:'bot'},channels:{fetch:async()=>({guildId,messages:{fetch:async()=>({author:{id:'bot'},edit:async()=>{throw Object.assign(new Error('Unknown Message'),{code:10008});}})}})}};
 await queue.refresh(client,guildId);
 assert.deepEqual(queue.state(guildId).panels,{});
});
test('temporary errors retain tracking and stale refresh cannot erase a replacement panel',async()=>{
 const guildId='replacement-sponsor-panel-test';
 queue.recordPanel(guildId,'shared','c1','m1');
 await queue.refresh({channels:{fetch:async()=>{throw Object.assign(new Error('Missing Access'),{code:50001});}}},guildId);
 assert.deepEqual(queue.state(guildId).panels.shared,{channelId:'c1',messageId:'m1'});
 await queue.refresh({channels:{fetch:async()=>{
  queue.recordPanel(guildId,'shared','c2','m2');
  throw Object.assign(new Error('Unknown Channel'),{code:10003});
 }}},guildId);
 assert.deepEqual(queue.state(guildId).panels.shared,{channelId:'c2',messageId:'m2'});
});

test('friendly dates use Central time, honor daylight saving and reject invalid dates',()=>{
 const now=Date.UTC(2026,10,29,18);
 assert.equal(queue.parseDate('',now),now);
 assert.equal(queue.parseDate('auto',now),now);
 assert.equal(queue.parseDate('12/10/2026'),Date.UTC(2026,11,10,18));
 assert.equal(queue.parseDate('12/10/2026 3 PM'),Date.UTC(2026,11,10,21));
 assert.equal(queue.parseDate('2026-12-10 15:30'),Date.UTC(2026,11,10,21,30));
 assert.equal(queue.parseDate('7/10/2027 3:30 PM'),Date.UTC(2027,6,10,20,30));
 assert.equal(queue.parseDate('2/30/2027'),null);
 assert.equal(queue.parseDate('2027-02-30T15:00Z'),null);
 assert.equal(queue.parseDate('3/14/2027 2:30 AM'),null);
 assert.equal(queue.parseDate('11/7/2027 1:30 AM'),null);
});
test('validation identifies the actual invalid field and normalizes copied Discord links',()=>{
 const buyer={id:'123456789012345678',bot:false};
 const invite=paid.normalizeBookingInvite('<https://discord.gg/example?utm_source=discord>');
 assert.equal(invite,'https://discord.gg/example');
 assert.equal(paid.normalizeBookingInvite('https://discord.gg.evil.com/example'),null);
 assert.equal(paid.normalizeBookingInvite('https://discord.gg@example.com/example'),null);
 assert.match(paid.bookingError(buyer,null,Date.now(),{}),/Invalid invite/);
 assert.match(paid.bookingError(buyer,invite,null,{}),/YYYY-MM-DD/);
 assert.match(paid.bookingError({...buyer,bot:true},invite,Date.now(),{}),/bot account/);
 assert.equal(paid.bookingError(buyer,invite,Date.now(),{}),null);
});
test('dedicated sponsored giveaway command shares the paid giveaway form',()=>{
 const alias=require('../commands/sponsored-giveaway').data.toJSON();
 const original=paid.data.toJSON().options.find(o=>o.name==='giveaway');
 assert.equal(alias.name,'sponsored-giveaway');
 assert.deepEqual(alias.options,original.options);
 assert.ok(alias.options.find(o=>o.name==='channel'));
 assert.ok(paid.data.toJSON().options.find(o=>o.name==='reschedule'));
});

test('booking commands accept real customers, report date errors separately and reschedule without losing data',async()=>{
 const guildId='friendly-bookings-test',buyer={id:'123456789012345678',bot:false},owner={id:'123456789012345679'};
 const originalTick=queue.tickGuild;let ticks=0;
 queue.tickGuild=async()=>{ticks++;};
 const input={buyer,server:'Example',ad:'Example advert',invite:'<https://discord.gg/example?utm_source=discord>',date:'bad date'};
 let sub='ad',reply='';
 const i={guildId,guild:{ownerId:owner.id},user:owner,member:{permissions:{has:()=>true}},client:{},channelId:'marketplace',
 options:{getSubcommand:()=>sub,getUser:k=>input[k]||null,getString:k=>input[k]??null,getInteger:k=>input[k]??null,getRole:()=>null,getChannel:k=>input[k]||null},
 deferReply:async()=>{},editReply:async v=>{reply=v;},reply:async v=>{reply=v;}};
 try{
  await paid.execute(i);assert.match(reply,/YYYY-MM-DD/);assert.equal(queue.state(guildId).items.length,0);
  delete input.date;await paid.execute(i);assert.match(reply,/added at position/);
  const item=queue.state(guildId).items[0];assert.equal(item.buyerId,buyer.id);assert.equal(item.kind,'ad');
  sub='reschedule';input.id=item.id;input.date=new Date(Date.now()+30*86400000).toISOString();
  await paid.execute(i);assert.match(reply,/updated/);assert.equal(queue.state(guildId).items[0].requestedAt,Date.parse(input.date));
  assert.equal(queue.state(guildId).items[0].body,'Example advert');
  delete input.date;input.prize='Prize';input.duration='2d';input.channel={id:'giveaways',guildId};
  await require('../commands/sponsored-giveaway').execute(i);assert.match(reply,/added at position/);
  const giveaway=queue.state(guildId).items[1];assert.equal(giveaway.kind,'giveaway');assert.equal(giveaway.channelIdOverride,'giveaways');assert.equal(giveaway.durationMs,2*86400000);assert.equal(ticks,3);
 }finally{queue.tickGuild=originalTick;}
});

test('sponsorship persistence reports cloud confirmation, pending sync and local-only mode',async()=>{
 const store=require('../utils/store'),original=store.flushStore;
 try{
  store.flushStore=async name=>{assert.equal(name,'sponsoredQueue');return {enabled:true,saved:true};};
  assert.match(await queue.persist(),/saved to Supabase/);
  store.flushStore=async()=>({enabled:false,saved:false});
  assert.match(await queue.persist(),/local backup only/);
  store.flushStore=async()=>{throw Error('offline');};
  assert.match(await queue.persist(),/confirmation pending/);
 }finally{store.flushStore=original;}
});
test('publication waits for the database posting marker and does not send if sync fails',async()=>{
 const store=require('../utils/store'),guildId='cloud-gate-test',original=store.flushStore;
 let sent=0;
 const item=queue.add(guildId,{kind:'ad',buyerId:'123456789012345678',server:'Example',body:'Ad',invite:'https://discord.gg/example',requestedAt:Date.now()-10000,pingType:'none'});
 const client={user:{id:'bot'},channels:{fetch:async()=>({guildId,send:async()=>{sent++;throw Error('unexpected send');}})}};
 try{
  store.flushStore=async name=>{assert.equal(name,'sponsoredQueue');assert.equal(queue.state(guildId).items[0].status,'posting');throw Error('offline');};
  await queue.tickGuild(client,guildId);
  assert.equal(sent,0);
  assert.equal(queue.state(guildId).items.find(x=>x.id===item.id).status,'queued');
 }finally{store.flushStore=original;}
});

test('manual dates ignore cooldown and retain exact times across other bookings and tier upgrades',()=>{
 const t=Date.UTC(2026,11,1,18),fixed=t+3600000;
 const items=[{id:1,status:'queued',requestedAt:t,pingType:'here'},{id:2,status:'queued',requestedAt:fixed,manualAt:fixed,pingType:'everyone'},{id:3,status:'queued',requestedAt:t+2*3600000,manualAt:t+2*3600000,pingType:'here',tier:'instant'}];
 const s={items,lastPostedAt:t,lastPing:'everyone'};
 const result=queue.schedule(s,t);
 assert.deepEqual(result.map(x=>x.id),[2,3,1]);
 assert.deepEqual(result.map(x=>x.due),[fixed,t+2*3600000,t+2*3600000+3*DAY]);
 assert.equal(queue.schedule(s,t+3*3600000)[0].due,fixed);
 assert.equal(queue.manualDate({requestedAt:fixed,rescheduledAt:t}),fixed);
 assert.equal(queue.manualDate({requestedAt:fixed,rescheduledAt:t,manualAt:null}),null);
 const guildId='manual-reschedule-test';
 const record=queue.add(guildId,{buyerId:'123456789012345678',kind:'ad',requestedAt:t,pingType:'here'});
 queue.reschedule(guildId,record.id,new Date(fixed).toISOString(),'owner',t);
 assert.equal(queue.upgrade(guildId,record.id,'instant','owner',t).requestedAt,fixed);
 assert.equal(queue.manualDate(queue.state(guildId).items[0]),fixed);
 queue.reschedule(guildId,record.id,'auto','owner',t);
 assert.equal(queue.manualDate(queue.state(guildId).items[0]),null);
 assert.throws(()=>queue.reschedule(guildId,record.id,'2020-01-01','owner',t),/future/);
});
test('scheduler does not publish when booking is rescheduled during channel lookup',async()=>{
 const guildId='manual-reschedule-race-test',now=Date.now(),record=queue.add(guildId,{kind:'ad',buyerId:'123456789012345678',server:'Example',body:'Ad',invite:'https://discord.gg/example',requestedAt:now-1000,pingType:'none'});
 let sent=0;
 const client={user:{id:'bot'},channels:{fetch:async()=>{queue.reschedule(guildId,record.id,new Date(now+DAY).toISOString(),'owner');return {guildId,send:async()=>{sent++;}};}},users:{fetch:async()=>({send:async()=>{}})}};
 await queue.tickGuild(client,guildId);
 assert.equal(sent,0);assert.equal(queue.state(guildId).items[0].status,'queued');
});
test('giveaway start posts sponsored giveaways immediately with no queue entry or queue cooldown changes',async()=>{
 const command=require('../commands/giveaway'),giveaways=require('../utils/giveaways'),{ChannelType}=require('discord.js');
 const options=command.data.toJSON().options.find(o=>o.name==='start').options;
 assert.ok(!options.some(o=>['buyer','date','tier','ticket'].includes(o.name)));
 const guildId='direct-sponsored-giveaway-test',user={id:'123456789012345678'},posts=[],replies=[];
 const channel={id:'123456789012345679',guildId,type:ChannelType.GuildText,send:async payload=>{posts.push(payload);return{id:'123456789012345680',channelId:channel.id,url:'https://discord.com/channels/guild/channel/message'};}};
 const input={prize:'500 Robux',duration:'2d',winners:2,sponsor:'Example',sponsor_invite:'https://discord.gg/example?utm_source=discord',ping:'here',channel};
 const i={guildId,guild:{ownerId:user.id},user,member:{permissions:{has:()=>false},roles:{cache:new Map()}},channelId:channel.id,client:{channels:{fetch:async()=>channel}},options:{getSubcommand:()=> 'start',getString:k=>input[k]??null,getInteger:k=>input[k]??null,getRole:()=>null,getChannel:k=>input[k]??null},deferReply:async()=>{},editReply:async v=>replies.push(v),reply:async v=>replies.push(v)};
 const before=JSON.stringify(queue.state(guildId));
 await command.execute(i);
 assert.equal(posts.length,1);assert.match(replies[0],/posted immediately/);
 assert.equal(JSON.stringify(queue.state(guildId)),before);
 const g=giveaways.find(guildId,1);assert.equal(g.sponsor,'Example');assert.equal(g.sponsorInvite,'https://discord.gg/example');assert.equal(g.messageId,'123456789012345680');assert.equal(g.status,'active');assert.equal(g.winnerCount,2);
});

test('all ping types share the same three-day interval and mixed bookings remain one queue',()=>{
 const now=Date.UTC(2026,11,15,18);
 for(const ping of ['everyone','here','role','none',null])assert.equal(queue.gap(ping),3*DAY);
 const items=['everyone','role','none','here'].map((pingType,i)=>({id:i+1,kind:i%2?'giveaway':'ad',status:'queued',requestedAt:now,pingType}));
 assert.deepEqual(queue.schedule({items,lastPostedAt:now,lastPing:'everyone'},now).map(x=>x.due),[1,2,3,4].map(n=>now+n*3*DAY));
});
test('cadence migration updates a previously quoted five-day estimate exactly once',()=>{
 const store=require('../utils/store'),guildId='three-day-migration-test',now=Date.UTC(2026,11,15,18);
 const item={id:1,kind:'ad',status:'queued',requestedAt:now,pingType:'everyone',queueSnapshot:{position:1,due:now+5*DAY,tier:'standard'}};
 store.set('sponsoredQueue',guildId,{counter:2,items:[item],lastPostedAt:now,lastPing:'everyone',panels:{}});
 assert.equal(queue.reconcileCadence(guildId,now),true);
 const updated=queue.state(guildId).items[0];
 assert.equal(updated.queueSnapshot.due,now+3*DAY);
 assert.equal(updated.queueNotices.length,1);
 assert.equal(updated.queueNotices[0].previous.due,now+5*DAY);
 assert.equal(queue.reconcileCadence(guildId,now),false);
 assert.equal(queue.state(guildId).items[0].queueNotices.length,1);
});
