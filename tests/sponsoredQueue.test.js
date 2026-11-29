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
 assert.deepEqual(paid.data.toJSON().options.map(x=>x.name),['ad','giveaway','queue','cancel','resolve']);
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
