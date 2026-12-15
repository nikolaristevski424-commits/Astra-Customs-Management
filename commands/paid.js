const {SlashCommandBuilder,MessageFlags,ChannelType}=require('discord.js');
const {isOwner}=require('../utils/ownership');
const partner=require('../utils/partnerPosts');
const queue=require('../utils/sponsoredQueue');
const giveaways=require('../utils/giveaways');
const config=require('../utils/config');
const {renameTicket}=require('../utils/sponsorshipTicketName');
function common(sub,kind,name=kind){
 return sub.setName(name).setDescription('Schedule a sponsored '+(kind==='ad'?'advertisement':'giveaway'))
 .addUserOption(o=>o.setName('buyer').setDescription('Customer who purchased this sponsorship').setRequired(true))
 .addStringOption(o=>o.setName('server').setDescription('Sponsor or server name').setRequired(true).setMaxLength(100))
 .addStringOption(o=>o.setName(kind==='ad'?'ad':'prize').setDescription(kind==='ad'?'Advertisement text':'Giveaway prize').setRequired(true).setMaxLength(kind==='ad'?1500:500))
 .addStringOption(o=>o.setName('invite').setDescription('Discord server invite URL').setRequired(true).setMaxLength(200))
 ;
}
function pingOptions(sub){return sub.addIntegerOption(o=>o.setName('price').setDescription('Confirmed sponsorship payment in Robux (for the ticket name)').setMinValue(1)).addStringOption(o=>o.setName('date').setDescription('Optional: 12/10/2026 3 PM or 2026-12-10 (Central time); blank = automatic'))
 .addChannelOption(o=>o.setName('ticket').setDescription('Buyer’s open marketplace ticket (auto-detected when unique)').addChannelTypes(ChannelType.GuildText))
 .addStringOption(o=>o.setName('tier').setDescription('Confirmed purchased service level').addChoices(...queue.TIERS))
 .addStringOption(o=>o.setName('ping').setDescription('Notification type').addChoices(...partner.pingChoices))
 .addRoleOption(o=>o.setName('ping_role').setDescription('Only when ping is Selected role'));}
function giveawayOptions(builder,name='giveaway'){
 return pingOptions(common(builder,'giveaway',name)
  .addStringOption(o=>o.setName('duration').setDescription('Giveaway duration e.g. 2d').setRequired(true))
  .addIntegerOption(o=>o.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(10)))
  .addChannelOption(o=>o.setName('channel').setDescription('Sponsored giveaway destination; defaults to configured channel').addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement));
}
function bookingError(buyer,invite,requestedAt,ping){
 if(!buyer?.id)return 'Select the purchasing customer in the buyer field.';
 if(buyer.bot)return 'The selected buyer is a bot account. Select the customer’s Discord user instead.';
 if(!invite)return 'Invalid invite. Enter a Discord invite like discord.gg/example or https://discord.com/invite/example.';
 if(requestedAt===null)return queue.DATE_HELP;
 return ping?.error||null;
}
function normalizeBookingInvite(input){
 let value=String(input||'').trim().replace(/^<(.+)>$/,'$1').replace(/^\x60(.+)\x60$/,'$1');
 const md=value.match(/^\[[^\]]*\]\((https:\/\/[^\s]+)\)$/i);
 if(md)value=md[1];
 // Strip share parameters only after recognizing a valid Discord invite host.
 try{const u=new URL(/^https?:\/\//i.test(value)?value:'https://'+value);if(['discord.gg','www.discord.gg','discord.com','www.discord.com'].includes(u.hostname)&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port){u.search='';u.hash='';return partner.normalizeInvite(u.href);}}catch{}
 return partner.normalizeInvite(value);
}
const data=new SlashCommandBuilder().setName('paid').setDescription('Manage the sponsored advertising and giveaway queue')
 .addSubcommand(s=>pingOptions(common(s,'ad')))
 .addSubcommand(s=>giveawayOptions(s))
 .addSubcommand(s=>s.setName('backup').setDescription('Confirm the sponsorship queue is saved in the database'))
 .addSubcommand(s=>s.setName('queue').setDescription('View all scheduled sponsorships privately').addIntegerOption(o=>o.setName('page').setDescription('Page number').setMinValue(1)))
 .addSubcommand(s=>s.setName('cancel').setDescription('Cancel a queued sponsorship').addIntegerOption(o=>o.setName('id').setDescription('Sponsorship ID').setRequired(true)))
 .addSubcommand(s=>s.setName('reschedule').setDescription('Set a fixed posting date or return a booking to automatic scheduling')
  .addIntegerOption(o=>o.setName('id').setDescription('Booking ID from /paid queue').setRequired(true))
  .addStringOption(o=>o.setName('date').setDescription('Exact date/time (Central), e.g. 12/10/2026 3 PM; auto restores cooldowns').setRequired(true)))
 .addSubcommand(s=>s.setName('link-ticket').setDescription('Link an existing booking to its buyer’s marketplace ticket')
  .addIntegerOption(o=>o.setName('id').setDescription('Booking ID').setRequired(true))
  .addChannelOption(o=>o.setName('ticket').setDescription('Buyer’s open marketplace ticket').addChannelTypes(ChannelType.GuildText).setRequired(true)))
 .addSubcommand(s=>s.setName('resolve').setDescription('Resolve a delivery requiring review after checking Discord')
  .addIntegerOption(o=>o.setName('id').setDescription('Sponsorship ID').setRequired(true))
  .addStringOption(o=>o.setName('result').setDescription('Verified delivery outcome').setRequired(true).addChoices({name:'Not posted - retry',value:'retry'},{name:'Remove from queue',value:'cancel'},{name:'Already posted - record cooldown',value:'posted'}))
  .addStringOption(o=>o.setName('message_url').setDescription('Discord message URL if already posted')));
module.exports={data,async execute(i){
 if(!isOwner(i))return i.reply({content:'Only Astra Customs ownership may manage paid sponsorships.',flags:MessageFlags.Ephemeral});
 const sub=i.options.getSubcommand(),guildId=i.guildId;
 if(sub==='queue'){
  const list=queue.schedule(queue.state(guildId)),pages=Math.max(1,Math.ceil(list.length/10)),page=Math.min(pages,i.options.getInteger('page')||1);
  return i.reply({content:'**Combined sponsorship queue · page '+page+'/'+pages+'**\n'+(list.slice((page-1)*10,page*10).map(x=>'#'+x.position+' | ID '+x.id+' | '+x.kind+' | '+(x.tier||'standard')+' | '+x.server.replace(/[@<>]/g,'').slice(0,80)+' | '+x.status+' | <t:'+Math.floor(x.due/1000)+':F>').join('\n')||'Empty'),flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
 }
 await i.deferReply({flags:MessageFlags.Ephemeral});
 if(sub==='backup'){const count=queue.state(guildId).items.length;return i.editReply('Sponsorship records: '+count+await queue.persist());}
 if(sub==='reschedule'){
  const id=i.options.getInteger('id',true),date=i.options.getString('date',true);
  let item;
  try{item=queue.reschedule(guildId,id,date,i.user.id);}catch(e){return i.editReply(e.message);}
  const entry=queue.schedule(queue.state(guildId)).find(x=>x.id===id);
  await i.editReply('Booking #'+id+' updated. Position #'+entry.position+' · '+(queue.manualDate(item)!==null?'fixed manual posting <t:'+Math.floor(entry.due/1000)+':F>':'automatic estimated posting <t:'+Math.floor(entry.due/1000)+':F>')+'. '+(queue.manualDate(item)!==null?'This booking bypasses the automatic cooldown.':'Automatic cooldowns restored.')+await queue.persist());
  await queue.tickGuild(i.client,guildId);return;
 }
 if(sub==='link-ticket'){
  const id=i.options.getInteger('id',true),item=queue.state(guildId).items.find(x=>x.id===id);
  if(!item||item.status!=='queued')return i.editReply('Select an existing queued sponsorship.');
  try{const ticketId=queue.ticketFor(guildId,item.buyerId,i.options.getChannel('ticket',true).id);const linked=queue.change(guildId,id,{ticketId});const saved=await queue.persist();const renamed=await renameTicket(i.client,guildId,linked);return i.editReply('Linked sponsorship #'+id+' to <#'+ticketId+'>. Future updates will be sent there.'+saved+renamed);}
  catch(e){return i.editReply(e.message);}
 }
 if(sub==='cancel'){
  if(!queue.cancel(guildId,i.options.getInteger('id',true)))return i.editReply('Only queued sponsorships can be cancelled.');
  const saved=await queue.persist();await queue.refresh(i.client,guildId);await queue.notifyPositions(i.client,guildId);return i.editReply('Sponsorship cancelled and queue updated.'+saved);
 }
 if(sub==='resolve'){
  const id=i.options.getInteger('id',true),x=queue.state(guildId).items.find(y=>y.id===id);
  if(!x||x.status!=='review')return i.editReply('Only sponsorships awaiting review can be resolved.');
  const result=i.options.getString('result',true);
  if(result==='posted'){
   const url=i.options.getString('message_url')||'';
   const m=url.match(/^https:\/\/discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)$/);
   if(!m||m[1]!==guildId)return i.editReply('Provide the actual Discord message URL.');
   const ch=await i.client.channels.fetch(m[2]).catch(()=>null),msg=await ch?.messages?.fetch(m[3]).catch(()=>null);
   if(!msg||msg.author.id!==i.client.user.id)return i.editReply('Cannot verify a bot-authored post.');
   if(x.giveawayId)giveaways.attachMessage(guildId,x.giveawayId,msg.id,ch.id);
   queue.markPosted(guildId,id,msg);
  }else{
   if(x.giveawayId)giveaways.setWinners(guildId,x.giveawayId,[]);
   queue.change(guildId,id,{status:result==='retry'?'queued':'cancelled',giveawayId:null,error:null});
  }
  const saved=await queue.persist();await queue.refresh(i.client,guildId);await queue.notifyPositions(i.client,guildId);return i.editReply('Review resolved.'+saved);
 }
 return executeBooking(i,sub);
}};
async function executeBooking(i,sub){
 const guildId=i.guildId;
 const buyer=i.options.getUser('buyer',true),invite=normalizeBookingInvite(i.options.getString('invite',true)),date=i.options.getString('date'),requestedAt=queue.parseDate(date);
 const ping=partner.pingOptions(i);
 const error=bookingError(buyer,invite,requestedAt,ping);
 if(error)return i.editReply(error);
 if(date&&!/^auto(?:matic)?$/i.test(date.trim())&&requestedAt<Date.now())return i.editReply('The posting date is in the past. Choose a future date or leave it blank for automatic scheduling.');
 const durationMs=sub==='giveaway'?giveaways.parseDuration(i.options.getString('duration',true)):null;
 if(sub==='giveaway'&&(!durationMs||durationMs>30*86400000))return i.editReply('Giveaway duration must be between 1 second and 30 days.');
 const tier=i.options.getString('tier')||'standard';
 let channelIdOverride=null;
 if(sub==='giveaway'){
  const target=i.options.getChannel('channel');
  if(target&&target.guildId!==guildId)return i.editReply('Choose a sponsored giveaway channel in this server.');
  channelIdOverride=target?.id||null;
  if(!channelIdOverride&&!queue.state(guildId).giveawayChannelId&&!config.getConfig(guildId).giveawayChannelId)
   return i.editReply('Choose the giveaway destination using channel, or configure it with /panel sponsorships giveaway_channel.');
 }
 let ticketId;try{ticketId=queue.ticketFor(guildId,buyer.id,i.options.getChannel('ticket')?.id,i.channelId);}catch(e){return i.editReply(e.message);}
 const price=i.options.getInteger('price');
 if(price!==null&&price!==undefined&&(!Number.isSafeInteger(price)||price<1))return i.editReply('Enter a positive whole Robux payment amount.');
 const item=queue.add(guildId,{ticketId,price:price??null,tier,kind:sub,buyerId:buyer.id,server:i.options.getString('server',true),body:i.options.getString(sub==='ad'?'ad':'prize',true),invite,requestedAt,pingType:i.options.getString('ping')||'none',pingRoleId:i.options.getRole('ping_role')?.id||null,durationMs,winnerCount:sub==='giveaway'?(i.options.getInteger('winners')||1):1,channelIdOverride});
 const entry=queue.schedule(queue.state(guildId)).find(x=>x.id===item.id);
 const saved=await queue.persist();
 const renamed=await renameTicket(i.client,guildId,item);
 await i.editReply('Sponsorship **#'+item.id+'** added at position **#'+entry.position+'**. Estimated publication <t:'+Math.floor(entry.due/1000)+':F>. '+(ticketId?'Ticket: <#'+ticketId+'>.':'No unique marketplace ticket found; use /paid link-ticket to link one.')+saved+renamed);
 await queue.tickGuild(i.client,guildId);
}
module.exports.giveawayOptions=giveawayOptions;
module.exports.executeBooking=executeBooking;
module.exports.bookingError=bookingError;
module.exports.normalizeBookingInvite=normalizeBookingInvite;
