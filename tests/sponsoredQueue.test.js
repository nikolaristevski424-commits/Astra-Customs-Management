const test=require('node:test');
const assert=require('node:assert/strict');
const queue=require('../utils/sponsoredQueue');
const portfolio=require('../commands/portfolio');
const paid=require('../commands/paid');
const DAY=86400000;
test('shared schedule honors the preceding ping and requested date',()=>{
 const t=Date.UTC(2026,11,1);
 const items=[{id:1,kind:'ad',status:'queued',requestedAt:t,pingType:'everyone'},{id:2,kind:'giveaway',status:'queued',requestedAt:t,pingType:'here'},{id:3,kind:'ad',status:'queued',requestedAt:t,pingType:'everyone'}];
 assert.deepEqual(queue.schedule({items,lastPostedAt:0},t).map(x=>x.due),[t,t+5*DAY,t+8*DAY]);
 assert.equal(queue.schedule({items,lastPostedAt:t,lastPing:'everyone'},t)[0].due,t+5*DAY);
 assert.equal(queue.parseDate('2026-12-01T12:00-06:00'),t+18*3600000);
 assert.equal(queue.parseDate('2026-12-01'),null);
});
test('forum tags are mapped to actual tag IDs and unknown specialties require a choice',()=>{
 const parent={availableTags:[{name:'Livery Designer',id:'1'},{name:'Uniform Designer',id:'2'},{name:'Logos',id:'3'}]};
 assert.deepEqual(portfolio.forumTags(parent,'Liveries, Uniforms'),['1','2']);
 assert.deepEqual(portfolio.forumTags(parent,'Testing','Logos'),['3']);
 assert.throws(()=>portfolio.forumTags(parent,'Testing'),/Choose at least one/);
});
test('paid command has scheduling and ownership review operations',()=>{
 assert.deepEqual(paid.data.toJSON().options.map(x=>x.name),['ad','giveaway','queue','cancel','link-ticket','resolve']);
});

test('priority takes the next regular slot without skipping cooldown',()=>{
 const t=Date.UTC(2026,11,1,18);
 const items=[{id:1,status:'queued',requestedAt:t,pingType:'here'},{id:2,status:'queued',requestedAt:t+1000,pingType:'everyone',tier:'priority'}];
 const result=queue.schedule({items,lastPostedAt:t,lastPing:'everyone'},t);
 assert.deepEqual(result.map(x=>x.id),[2,1]);
 assert.deepEqual(result.map(x=>x.due),[t+5*DAY,t+10*DAY]);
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
test('instant posting tomorrow resets all regular dates from its actual ping',()=>{
 const t=Date.UTC(2026,11,1,18),next=Date.UTC(2026,11,2,6);
 const items=[{id:1,status:'queued',requestedAt:t,pingType:'here'},{id:2,status:'queued',requestedAt:t,pingType:'everyone',tier:'instant'}];
 const before=queue.schedule({items:[items[0]],lastPostedAt:t,lastPing:'here'},t);
 const after=queue.schedule({items,lastPostedAt:t,lastPing:'here'},t);
 assert.equal(after[0].due,next);assert.equal(after[1].due,next+5*DAY);assert.ok(after[1].due>before[0].due);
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
