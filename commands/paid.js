const {SlashCommandBuilder,MessageFlags,ChannelType}=require('discord.js');
const {isOwner}=require('../utils/ownership');
const partner=require('../utils/partnerPosts');
const queue=require('../utils/sponsoredQueue');
const giveaways=require('../utils/giveaways');
function common(sub,kind){
 return sub.setName(kind).setDescription('Schedule a sponsored '+(kind==='ad'?'advertisement':'giveaway'))
 .addUserOption(o=>o.setName('buyer').setDescription('Customer who purchased this sponsorship').setRequired(true))
 .addStringOption(o=>o.setName('server').setDescription('Sponsor or server name').setRequired(true).setMaxLength(100))
 .addStringOption(o=>o.setName(kind==='ad'?'ad':'prize').setDescription(kind==='ad'?'Advertisement text':'Giveaway prize').setRequired(true).setMaxLength(kind==='ad'?1500:500))
 .addStringOption(o=>o.setName('invite').setDescription('Discord server invite URL').setRequired(true).setMaxLength(200))
 ;
}
function pingOptions(sub){return sub.addStringOption(o=>o.setName('date').setDescription('Optional earliest posting date (ISO time with timezone); omit for automatic scheduling'))
 .addChannelOption(o=>o.setName('ticket').setDescription('Buyer’s open marketplace ticket (auto-detected when unique)').addChannelTypes(ChannelType.GuildText))
 .addStringOption(o=>o.setName('tier').setDescription('Confirmed purchased service level').addChoices(...queue.TIERS))
 .addStringOption(o=>o.setName('ping').setDescription('Notification type').addChoices(...partner.pingChoices))
 .addRoleOption(o=>o.setName('ping_role').setDescription('Only when ping is Selected role'));}
const data=new SlashCommandBuilder().setName('paid').setDescription('Manage the sponsored advertising and giveaway queue')
 .addSubcommand(s=>pingOptions(common(s,'ad')))
 .addSubcommand(s=>pingOptions(common(s,'giveaway')
  .addStringOption(o=>o.setName('duration').setDescription('Giveaway duration e.g. 2d').setRequired(true))
  .addIntegerOption(o=>o.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(10))))
 .addSubcommand(s=>s.setName('queue').setDescription('View all scheduled sponsorships privately').addIntegerOption(o=>o.setName('page').setDescription('Page number').setMinValue(1)))
 .addSubcommand(s=>s.setName('cancel').setDescription('Cancel a queued sponsorship').addIntegerOption(o=>o.setName('id').setDescription('Sponsorship ID').setRequired(true)))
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
 if(sub==='link-ticket'){
  const id=i.options.getInteger('id',true),item=queue.state(guildId).items.find(x=>x.id===id);
  if(!item||item.status!=='queued')return i.editReply('Select an existing queued sponsorship.');
  try{const ticketId=queue.ticketFor(guildId,item.buyerId,i.options.getChannel('ticket',true).id);queue.change(guildId,id,{ticketId});return i.editReply('Linked sponsorship #'+id+' to <#'+ticketId+'>. Future updates will be sent there.');}
  catch(e){return i.editReply(e.message);}
 }
 if(sub==='cancel'){
  if(!queue.cancel(guildId,i.options.getInteger('id',true)))return i.editReply('Only queued sponsorships can be cancelled.');
  await queue.refresh(i.client,guildId);await queue.notifyPositions(i.client,guildId);return i.editReply('Sponsorship cancelled and queue updated.');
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
  await queue.refresh(i.client,guildId);await queue.notifyPositions(i.client,guildId);return i.editReply('Review resolved.');
 }
 const buyer=i.options.getUser('buyer',true),invite=partner.normalizeInvite(i.options.getString('invite',true)),date=i.options.getString('date'),requestedAt=date?queue.parseDate(date):Date.now();
 const ping=partner.pingOptions(i);
 if(buyer.bot||!invite||requestedAt===null||ping.error)return i.editReply(ping.error||'Choose a human buyer and valid Discord invite. Leave date blank for automatic scheduling, or enter a valid ISO date/time with timezone.');
 const durationMs=sub==='giveaway'?giveaways.parseDuration(i.options.getString('duration',true)):null;
 if(sub==='giveaway'&&(!durationMs||durationMs>30*86400000))return i.editReply('Giveaway duration must be between 1 second and 30 days.');
 const tier=i.options.getString('tier')||'standard';
 let ticketId;try{ticketId=queue.ticketFor(guildId,buyer.id,i.options.getChannel('ticket')?.id,i.channelId);}catch(e){return i.editReply(e.message);}
 const item=queue.add(guildId,{ticketId,tier,kind:sub,buyerId:buyer.id,server:i.options.getString('server',true),body:i.options.getString(sub==='ad'?'ad':'prize',true),invite,requestedAt,pingType:i.options.getString('ping')||'none',pingRoleId:i.options.getRole('ping_role')?.id||null,durationMs,winnerCount:i.options.getInteger('winners')||1});
 const entry=queue.schedule(queue.state(guildId)).find(x=>x.id===item.id);
 await i.editReply('Sponsorship **#'+item.id+'** added at position **#'+entry.position+'**. Estimated publication <t:'+Math.floor(entry.due/1000)+':F>. '+(ticketId?'Ticket: <#'+ticketId+'>.':'No unique marketplace ticket found; use /paid link-ticket to link one.'));
 await queue.tickGuild(i.client,guildId);
}};
