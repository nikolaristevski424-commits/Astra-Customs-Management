const {MessageFlags}=require('discord.js');
const {isOwner}=require('./ownership');
const queue=require('./sponsoredQueue');
function option(builder){return builder.addIntegerOption(o=>o.setName('id').setDescription('Select an existing queued ad or sponsored giveaway').setRequired(true).setAutocomplete(true));}
async function autocomplete(i,tier){
 if(!isOwner(i))return i.respond([]);
 const query=String(i.options.getFocused()).toLowerCase();
 const choices=queue.schedule(queue.state(i.guildId)).filter(x=>x.status==='queued'&&x.tier!=='instant'&&x.tier!==tier)
 .map(x=>({name:('#'+x.id+' | Position '+x.position+' | '+x.server+' | '+(x.kind==='ad'?'Ad':'Giveaway')).slice(0,100),value:x.id}))
 .filter(x=>x.name.toLowerCase().includes(query)||String(x.value).includes(query)).slice(0,25);
 return i.respond(choices);
}
async function execute(i,tier){
 if(!isOwner(i))return i.reply({content:'Only ownership may upgrade paid sponsorships.',flags:MessageFlags.Ephemeral});
 await i.deferReply({flags:MessageFlags.Ephemeral});
 const id=i.options.getInteger('id',true);
 const before=queue.schedule(queue.state(i.guildId)).find(x=>x.id===id);
 try{queue.upgrade(i.guildId,id,tier,i.user.id);}catch(e){return i.editReply(e.message);}
 const after=queue.schedule(queue.state(i.guildId)).find(x=>x.id===id);
 await i.editReply({content:'Sponsorship **#'+id+'** upgraded to **'+(tier==='priority'?'Priority (350 Robux)':'Instant (499 Robux)')+'**. Position #'+before.position+' → #'+after.position+'. Estimated posting: <t:'+Math.floor(after.due/1000)+':F>. Purchase confirmation is handled by ownership; no automatic charge.'+await queue.persist(),allowedMentions:{parse:[]}});
 // Deliver changed-position notices to everyone, including displaced bookings,
 // before processing any instantly eligible publication.
 await queue.refresh(i.client,i.guildId);
 await queue.notifyPositions(i.client,i.guildId);
 await queue.tickGuild(i.client,i.guildId);
}
module.exports={option,autocomplete,execute};
