const test=require('node:test'),assert=require('node:assert/strict');
const {ChannelType,PermissionsBitField}=require('discord.js');
const cap=require('../utils/ticketCapacity'),tickets=require('../utils/tickets'),orders=require('../utils/orders'),recovery=require('../utils/ticketRecovery');
const gid='123456789012345678',base='123456789012345679',bot='123456789012345680',customer='123456789012345681';
function fixture(id,full=50){
 const channels=new Map([[base,{id:base,guildId:id,name:'General Tickets',type:ChannelType.GuildCategory}]]),created=[];
 for(let n=0;n<full;n++)channels.set('existing'+n,{id:'existing'+n,parentId:base,type:ChannelType.GuildText});
 const guild={id,client:{user:{id:bot}},roles:{everyone:{id}},channels:{fetch:async()=>new Map(channels),create:async opts=>{
  const c={...opts,id:String(200000000000000000n+BigInt(created.length)),guildId:id,parentId:opts.parent};
  created.push(c);channels.set(c.id,c);return c;
 }}};
 return {guild,channels,created};
}
const opts={name:'ticket-test',type:ChannelType.GuildText,permissionOverwrites:[{id:gid,deny:[PermissionsBitField.Flags.ViewChannel]},{id:customer,allow:[PermissionsBitField.Flags.ViewChannel]}]};
test('full category creates one private overflow and reuses it for simultaneous openings',async()=>{
 const f=fixture(gid);
 const results=await Promise.all(Array.from({length:4},()=>cap.create(f.guild,base,opts)));
 const categories=f.created.filter(x=>x.type===ChannelType.GuildCategory);
 assert.equal(categories.length,1);assert.equal(results.length,4);
 assert.ok(results.every(c=>c.parentId===categories[0].id));
 assert.ok(results.every(c=>c.permissionOverwrites===opts.permissionOverwrites));
 assert.ok(categories[0].permissionOverwrites[0].deny.includes(PermissionsBitField.Flags.ViewChannel));
 assert.deepEqual(cap.registered(gid,base),[categories[0].id]);
 assert.equal(recovery.allowedParent({parentId:categories[0].id,guildId:gid},{ticketCategoryId:base},'support'),true);
 assert.equal(recovery.allowedParent({parentId:categories[0].id,guildId:gid},{},'report'),false);
});
test('available original category is reused, Discord capacity errors do not create public channels',async()=>{
 const f=fixture('capacity-test-primary',49);
 const results=await Promise.all([cap.create(f.guild,base,opts),cap.create(f.guild,base,opts)]);
 assert.equal(results[0].parentId,base);assert.notEqual(results[1].parentId,base);
 const no=fixture('capacity-test-limit');
 for(let n=0;n<49;n++)no.channels.set('category'+n,{id:'category'+n,guildId:no.guild.id,type:ChannelType.GuildCategory});
 await assert.rejects(cap.create(no.guild,base,opts),/category or server channel limit/);
 assert.equal(no.created.length,0);
});
test('one customer can retain many concurrent open tickets and orders with distinct records',()=>{
 const id='capacity-no-customer-limit';
 for(let n=0;n<75;n++){
  const order=orders.createOrder(id,{customerId:customer,status:'Not Paid',ticketChannelId:'order'+n});
  tickets.createLimited(id,'support'+n,{type:'support',userId:customer});
  tickets.create(id,'order'+n,{type:'order',userId:customer,orderId:order.id});
 }
 assert.equal(tickets.openForUser(id,customer,{includeOrders:true}).length,150);
 assert.equal(orders.listOrders(id,{customerId:customer}).length,75);
 assert.equal(tickets.ticketLimit(id,customer).allowed,true);
});
