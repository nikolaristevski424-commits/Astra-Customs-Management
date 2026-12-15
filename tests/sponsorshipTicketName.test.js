const test=require('node:test'),assert=require('node:assert/strict');
const {ChannelType}=require('discord.js');
const {ticketName,renameTicket}=require('../utils/sponsorshipTicketName'),tickets=require('../utils/tickets'),paid=require('../commands/paid'),sponsored=require('../commands/sponsored-giveaway');
test('sponsorship names reflect explicit price, ping and ticket opener only',()=>{
 assert.equal(ticketName({pingType:'everyone',price:1000,server:'Different Server'},'Madaa'),'e-ping-1k-robux-madaa');
 assert.equal(ticketName({pingType:'here',price:750,server:'Other sponsor'},'Example User!'),'h-ping-750-robux-example-user');
 assert.equal(ticketName({pingType:'none',server:'Different Server',body:'1k Robux'},'Madaa'),'no-ping-madaa');
 assert.equal(ticketName({pingType:'role',price:1499,server:'Different Server'},'Ástra <@123>'),'role-ping-1499-robux-astra-123');
 assert.ok(ticketName({pingType:'everyone',price:1000,server:'Other'},'x'.repeat(150)).length<=100);
 const subs=paid.data.toJSON().options;
 for(const name of ['ad','giveaway'])assert.ok(subs.find(s=>s.name===name).options.some(o=>o.name==='price'));
 assert.ok(sponsored.data.toJSON().options.some(o=>o.name==='price'));
});
test('rename only the linked buyer marketplace ticket; failure is nonfatal',async()=>{
 const original=tickets.get;
 const item={id:4,ticketId:'ticket',buyerId:'buyer',pingType:'everyone',price:1000,server:'Not the opener'};
 let record={type:'marketplace',userId:'buyer'},count=0,name='marketplace-123',fail=false;
 const client={users:{fetch:async id=>({id,username:'Madaa'})},channels:{fetch:async()=>({guildId:'guild',type:ChannelType.GuildText,name,setName:async n=>{count++;if(fail)throw Error('rate limit');name=n;return{name};}})}};
 try{
  tickets.get=()=>record;
  assert.match(await renameTicket(client,'guild',item),/e-ping-1k-robux-madaa/);assert.equal(count,1);
  await renameTicket(client,'guild',item);assert.equal(count,1);
  record={type:'marketplace',userId:'other'};assert.match(await renameTicket(client,'guild',item),/skipped/);assert.equal(count,1);
  record={type:'marketplace',userId:'buyer',closedAt:1};assert.match(await renameTicket(client,'guild',item),/skipped/);assert.equal(count,1);
  record={type:'marketplace',userId:'buyer'};name='old';fail=true;
  assert.match(await renameTicket(client,'guild',item),/Booking remains saved/);assert.equal(count,2);
 }finally{tickets.get=original;}
});
