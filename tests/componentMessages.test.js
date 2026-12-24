const test=require('node:test');
const assert=require('node:assert/strict');
const {EmbedBuilder,MessageFlags,ActionRowBuilder,ButtonBuilder,ButtonStyle}=require('discord.js');
const {asV2,editV2,count,textSize}=require('../utils/componentMessages');
const {footerUrl}=require('../utils/footerBranding');
test('V2 renderer preserves content, button IDs, branding and color',()=>{
 const embed=new EmbedBuilder().setTitle('Paid Advertisement').setDescription('Sponsor text @everyone').setColor(0x28a88e).addFields({name:'Buyer',value:'Example'}).setThumbnail('https://example.com/avatar.png');
 const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('example').setLabel('Continue').setStyle(ButtonStyle.Primary));
 const p=asV2({embeds:[embed],content:'@here',components:[row],allowedMentions:{parse:['everyone']}});
 assert.ok(p.flags&MessageFlags.IsComponentsV2);assert.equal(p.content,undefined);assert.equal(p.embeds,undefined);
 const all=p.components.map(c=>c.toJSON?.()||c),body=all[0].components;
 assert.equal(all[0].accent_color,0x28a88e);
 assert.ok(body.some(c=>c.type===9&&c.accessory.media.url==='https://example.com/avatar.png'));
 assert.equal(body.at(-1).items[0].media.url,footerUrl());
 assert.equal(all[1].components[0].custom_id,'example');
 assert.equal(body.find(c=>c.type===10).content,'@here');
 assert.ok(JSON.stringify(body).includes('Sponsor text @\u200beveryone'));
 assert.ok(count(all)<=40);assert.ok(textSize(all)<=3800);
 const edit=editV2({embeds:[embed],components:[row]},{flags:{bitfield:0,has:()=>false}});
 assert.equal(edit.content,null);assert.deepEqual(edit.embeds,[]);assert.ok(edit.flags&MessageFlags.IsComponentsV2);
});
test('oversized classic records are preserved rather than silently truncated',()=>{
 const embed=new EmbedBuilder().setTitle('Long record').setDescription('a'.repeat(4000));
 const p=asV2({embeds:[embed]});
 assert.ok(p.embeds);assert.equal(p.embeds[0].toJSON().description.length,4000);
});

test('only explicitly matched trusted fields restore user and role references',()=>{
 const user='111111111111111111',role='222222222222222222',other='333333333333333333';
 const embed=new EmbedBuilder().setTitle('Card').setDescription('Injected <@'+user+'> @everyone')
  .addFields({name:'Member',value:'<@'+user+'>'},{name:'Role',value:'<@&'+role+'>'},
   {name:'Winners',value:'<@'+user+'>, <@'+other+'>'},{name:'Untrusted',value:'<@'+user+'>'});
 const payload=asV2({embeds:[embed]}, {},{trustedFieldMentions:{Member:'<@'+user+'>',Role:'<@&'+role+'>',Winners:'<@'+user+'>, <@'+other+'>'}});
 const raw=JSON.stringify(payload.components);
 assert.equal(raw.split('<@'+user+'>').length-1,2);
 assert.ok(raw.includes('<@&'+role+'>'));
 assert.ok(raw.includes('<@'+other+'>'));
 assert.ok(!raw.includes('@everyone'));
 assert.deepEqual(payload.allowedMentions,{parse:[]});
});
test('giveaway card keeps host and winner references without repeat pings',()=>{
 const cmd=require('../commands/giveaway');
 const g={id:1,prize:'@everyone <@999999999999999999>',hostedBy:'111111111111111111',winnerCount:2,entrantIds:['222222222222222222','333333333333333333'],winnerIds:['222222222222222222','333333333333333333'],status:'ended',endsAt:Date.now()};
 const p=editV2({embeds:[cmd.buildEmbed({},g)],components:[cmd.buildRow(g)]},{flags:{bitfield:32768,has:()=>true}},{},cmd.mentionOptions(g));
 const raw=JSON.stringify(p.components);
 for(const id of [g.hostedBy,...g.winnerIds])assert.ok(raw.includes('<@'+id+'>'));
 assert.ok(!raw.includes('<@999999999999999999>'));assert.ok(!raw.includes('@everyone'));assert.deepEqual(p.allowedMentions,{parse:[]});
});
test('activity check pings only its chosen role once; never the everyone role',()=>{
 const cmd=require('../commands/activity'),g='111111111111111111',role='222222222222222222';
 const r={id:42,roleId:role,voterIds:[],createdAt:Date.now(),status:'active'};
 const p=cmd.publicationPayload({brandName:'Astra Customs'},r,3,g);
 assert.ok(JSON.stringify(p.components).includes('<@&'+role+'>'));
 assert.deepEqual(p.allowedMentions,{parse:[],roles:[role]});
 assert.deepEqual(cmd.publicationPayload({brandName:'Astra Customs'},{...r,roleId:g},3,g).allowedMentions,{parse:[],roles:[]});
});
test('order card renders trusted customer and designer but no user-provided product mention',()=>{
 const cmd=require('../commands/order'),o={id:1,designerId:'111111111111111111',customerId:'222222222222222222',product:'Design <@333333333333333333>',status:'Paid',createdAt:Date.now(),quantity:1,price:10,designerEarning:7};
 const p=asV2({embeds:[cmd.orderEmbed({},o)]},{},cmd.orderMentionOptions(o));
 const raw=JSON.stringify(p.components);
 assert.ok(raw.includes('<@'+o.designerId+'>'));assert.ok(raw.includes('<@'+o.customerId+'>'));assert.ok(!raw.includes('<@333333333333333333>'));
 assert.deepEqual(p.allowedMentions,{parse:[]});
});
