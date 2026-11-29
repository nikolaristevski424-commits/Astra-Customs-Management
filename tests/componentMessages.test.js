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
