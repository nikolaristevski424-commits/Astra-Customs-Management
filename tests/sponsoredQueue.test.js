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
