const {ChannelType,OverwriteType,PermissionsBitField,MessageFlags}=require('discord.js');
const tickets=require('./tickets');
const special=require('./specialTickets');
const recovery=require('./ticketRecovery');
const cards=require('./ticketCards');
const queue=require('./sponsoredQueue');
const perms=require('./permissions');
const {isOwner}=require('./ownership');
const SUPPORT_ROLE='1497415634915561603';
const TYPES={support:'General Support',management:'Management',marketplace:'Marketplace',report:'Report a User'};
const transferring=new Set();
function route(guild,cfg,type){
 if(type==='support')return {parent:cfg.ticketCategoryId,prefix:'ticket',roles:special.supportRoles(guild),transcriptChannelId:cfg.transcriptChannelId||null};
 const definition=special.routing(type);
 if(!definition)return null;
 return {parent:special.CATEGORY_ID,prefix:definition.prefix,roles:special.authorizedRoles(guild,cfg,type),transcriptChannelId:definition.transcriptChannelId};
}
function authorized(i,cfg,ticket){
 if(isOwner(i)||perms.isManager(i.member,cfg))return true;
 if(ticket.type==='support')return special.isSupportReviewer(i.member)||perms.isTicketStaff(i.member,cfg)||(ticket.staffRoleIds||[]).some(id=>i.member.roles.cache.has(id));
 return (ticket.staffRoleIds||[]).some(id=>i.member.roles.cache.has(id));
}
function validate(ticket,target,bookings=[]){
 if(!ticket||ticket.closedAt||ticket.closingAt)return 'Only active, open tickets can be transferred.';
 if(ticket.orderId||ticket.type==='order')return 'Order tickets must remain linked to their order and cannot be transferred.';
 if(!Object.hasOwn(TYPES,ticket.type)||!Object.hasOwn(TYPES,target))return 'Unknown ticket department.';
 if(ticket.type===target)return 'This ticket is already in '+TYPES[target]+'.';
 if(ticket.type==='report')return 'Confidential report tickets cannot be transferred to another department.';
 if(ticket.type!=='support'&&target==='support')return 'Private ticket history cannot be exposed to General Support. Open a new support ticket instead.';
 if(ticket.type==='marketplace'&&bookings.some(x=>['queued','posting','review'].includes(x.status)&&(x.ticketId===ticket.channelId||(!x.ticketId&&x.buyerId===ticket.userId))))return 'This ticket has a pending sponsorship. Keep it in Marketplace until the booking is resolved.';
 return null;
}
function overwrites(guild,botId,ticket,dest){
 const F=PermissionsBitField.Flags,allow=[F.ViewChannel,F.SendMessages,F.ReadMessageHistory];
 const entries=[
  {id:guild.roles.everyone.id,type:OverwriteType.Role,deny:[F.ViewChannel]},
  {id:ticket.userId,type:OverwriteType.Member,allow:ticket.locked?[F.ViewChannel,F.ReadMessageHistory]:allow,...(ticket.locked?{deny:[F.SendMessages]}:{})},
  ...dest.roles.map(id=>({id,type:OverwriteType.Role,allow})),
 ];
 for(const id of new Set([special.FOUNDER_ID,botId]))if(id&&id!==ticket.userId)entries.push({id,type:OverwriteType.Member,allow});
 return entries;
}
// Find the current bot-authored ticket card without posting a duplicate.
function matchesCard(message,ticket,botId){
 const meta=recovery.botCard([message],ticket.channelId,botId);
 return meta&&meta.userId===ticket.userId&&meta.type!=='order';
}
async function findCard(channel,ticket,botId){
 if(!channel.messages?.fetch)return null;
 if(ticket.ticketCardMessageId){
  try{
   const msg=await channel.messages.fetch(ticket.ticketCardMessageId);
   if(matchesCard(msg,ticket,botId))return msg;
  }catch(e){if(Number(e.code)!==10008)console.warn('[ticketTransfer] Card lookup:',e.message);}
 }
 let before;
 while(true){
  const page=await channel.messages.fetch({limit:100,...(before?{before}:{})});
  const list=[...page.values()];
  const match=list.find(msg=>matchesCard(msg,ticket,botId));
  if(match)return match;
  if(list.length<100||list.at(-1)?.id===before)return null;
  before=list.at(-1).id;
 }
}
async function refreshCard(channel,ticket,cfg,botId){
 const msg=await findCard(channel,ticket,botId);
 if(!msg)return false;
 const payload=cards.ticket(cfg,ticket);
 await msg.edit({...payload,flags:MessageFlags.IsComponentsV2,content:null,embeds:[],allowedMentions:{parse:[]}});
 tickets.update(channel.guildId||channel.guild?.id||ticket.guildId,channel.id,{ticketCardMessageId:msg.id});
 return true;
}
async function transfer(i,cfg,target,reason){
 const guildId=i.guildId,channel=i.channel,key=guildId+':'+channel.id;
 if(transferring.has(key))throw Error('Another transfer is in progress.');
 transferring.add(key);
 try{
  const ticket=tickets.get(guildId,channel.id);
  const problem=validate(ticket,target,queue.state(guildId).items);
  if(problem)throw Error(problem);
  if(!authorized(i,cfg,ticket))throw Error('Only authorized ticket reviewers or management may transfer this ticket.');
  const dest=route(i.guild,cfg,target);
  if(!dest?.parent||!dest.roles.length)throw Error('Destination category or reviewer roles are not configured. Ticket unchanged.');
  const parent=await i.guild.channels.fetch(dest.parent);
  if(parent?.type!==ChannelType.GuildCategory||parent.guildId!==guildId)throw Error('Destination category is unavailable. Ticket unchanged.');
  const opener=await i.client.users.fetch(ticket.userId).catch(()=>null);
  const suffix=String(opener?.username||ticket.userId).toLowerCase().replace(/[^a-z0-9-]/g,'-').slice(0,65)||ticket.userId;
  const name=dest.prefix+'-'+suffix;
  const source=ticket.type;
  const audit={from:source,to:target,by:i.user.id,at:Date.now(),reason:String(reason||'Routed to the correct department').slice(0,500),previousAssignee:ticket.claimedBy||null};
  const latest=tickets.get(guildId,channel.id);
  const changed=validate(latest,target,queue.state(guildId).items);
  if(changed||latest.type!==source)throw Error(changed||'Ticket department changed during transfer.');
  // Single Discord channel edit; never inherit the destination category's
  // permissions or preserve unrelated role/member grants from the old team.
  await channel.edit({name,parent:dest.parent,topic:recovery.topicFor({type:target,userId:ticket.userId}),permissionOverwrites:overwrites(i.guild,i.client.user.id,latest,dest),reason:'Astra ticket transfer '+source+' -> '+target+' by '+i.user.id});
  const updated=tickets.update(guildId,channel.id,{type:target,staffRoleIds:dest.roles,transcriptChannelId:dest.transcriptChannelId,claimedBy:null,claimedAt:null,customName:null,transferHistory:[...(latest.transferHistory||[]),audit]});
  let notified=true,cardUpdated=false;
  try{cardUpdated=await refreshCard(channel,{...updated,guildId},cfg,i.client.user.id);}
  catch(e){console.warn('[ticketTransfer] Existing card could not be edited:',e.message);}
  try{
   await channel.send({content:'<@'+updated.userId+'> Your ticket has been transferred to **'+TYPES[target]+'**.',allowedMentions:{parse:[],users:[updated.userId],roles:[],repliedUser:false}});
  }catch(e){notified=false;console.warn('[ticketTransfer] Transfer saved but notification failed:',e.message);}
  return {updated,notified,cardUpdated,source,target};
 }finally{transferring.delete(key);}
}
// Existing general channels only; share transfer lock to prevent exposing a
// channel that is concurrently being moved into a confidential department.
async function syncSupport(client,guild,cfg){
 const result={updated:0,unchanged:0,skipped:0,failed:0};
 for(const record of tickets.list(guild.id)){
  if(record.type!=='support'||record.closedAt||record.closingAt||record.orderId)continue;
  const key=guild.id+':'+record.channelId;
  if(transferring.has(key)){result.skipped++;continue;}
  transferring.add(key);
  try{
   const channel=await client.channels.fetch(record.channelId,{force:true});
   const latest=tickets.get(guild.id,record.channelId);
   const meta=recovery.parseTopic(channel?.topic);
   if(!latest||latest.type!=='support'||latest.closedAt||latest.closingAt||latest.orderId||channel?.guildId!==guild.id||channel.type!==ChannelType.GuildText||!cfg.ticketCategoryId||channel.parentId!==cfg.ticketCategoryId||(meta&&(meta.type!=='support'||meta.userId!==latest.userId))){result.skipped++;continue;}
   if(!meta){
    const card=await findCard(channel,latest,client.user.id);
    if(!card||recovery.botCard([card],channel.id,client.user.id)?.type!=='support'){result.skipped++;continue;}
   }
   const roles=special.supportRoles(guild),F=PermissionsBitField.Flags;
   let changed=false;
   for(const id of roles){
    const existing=channel.permissionOverwrites.cache.get(id);
    if(existing?.allow.has([F.ViewChannel,F.SendMessages,F.ReadMessageHistory])&&!existing.deny.any([F.ViewChannel,F.SendMessages,F.ReadMessageHistory]))continue;
    await channel.permissionOverwrites.edit(id,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true},{reason:'Astra general ticket reviewer access'});
    changed=true;
   }
   const merged=[...new Set([...(latest.staffRoleIds||[]),...roles])];
   if(merged.length!==(latest.staffRoleIds||[]).length){tickets.update(guild.id,latest.channelId,{staffRoleIds:merged});changed=true;}
   result[changed?'updated':'unchanged']++;
  }catch(e){result.failed++;console.warn('[ticketAccess] Support sync failed for '+record.channelId+': '+e.message);}
  finally{transferring.delete(key);}
 }
 return result;
}
// Repair active confidential tickets that explicitly recorded a deleted role.
// Never widen the permitted reviewer team, touch unrelated overwrites or
// reconstruct a missing channel. The replacement must exist, the old role
// must be absent, and the replacement must be an authorized current reviewer.
async function syncRetiredPrivateRoles(client,guild,cfg){
 const coc=require('./chainOfCommand');
 const result={updated:0,skipped:0,failed:0};
 for(const record of tickets.list(guild.id)){
  const definition=special.routing(record.type);
  if(!definition||record.closedAt||record.closingAt||record.orderId||!record.staffRoleIds?.length)continue;
  const candidates=record.staffRoleIds.map(id=>[id,coc.replacementFor(id)]).filter(([old,next])=>next&&definition.roleIds.includes(next)&&!guild.roles.cache.has(old)&&guild.roles.cache.has(next));
  if(!candidates.length)continue;
  const key=guild.id+':'+record.channelId;
  if(transferring.has(key)){result.skipped++;continue;}
  transferring.add(key);
  try{
   const channel=await client.channels.fetch(record.channelId,{force:true});
   const latest=tickets.get(guild.id,record.channelId),meta=recovery.parseTopic(channel?.topic);
   if(!latest||latest.closedAt||latest.closingAt||latest.type!==record.type||latest.orderId||channel?.guildId!==guild.id||channel.type!==ChannelType.GuildText||channel.parentId!==special.CATEGORY_ID||!meta||meta.type!==latest.type||meta.userId!==latest.userId){result.skipped++;continue;}
   let roles=[...latest.staffRoleIds],changed=false;
   for(const [old,next] of candidates){
    if(!roles.includes(old))continue;
    // Do not replace explicit custom permissions for an already configured
    // replacement role. Management can review those channels manually.
    const existing=channel.permissionOverwrites.cache.get(next);
    if(existing){
     const F=PermissionsBitField.Flags, required=[F.ViewChannel,F.SendMessages,F.ReadMessageHistory];
     if(!existing.allow.has(required)||existing.deny.any(required))continue;
    }else await channel.permissionOverwrites.edit(next,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true},{reason:'Astra same-rank reviewer role replacement'});
    roles=[...new Set(roles.map(id=>id===old?next:id))];
    tickets.update(guild.id,record.channelId,{staffRoleIds:roles});changed=true;
   }
   result[changed?'updated':'skipped']++;
  }catch(error){result.failed++;console.warn('[ticketAccess] Private role replacement failed:',error.message);}
  finally{transferring.delete(key);}
 }
 return result;
}
module.exports={syncSupport,syncRetiredPrivateRoles,TYPES,route,authorized,validate,overwrites,transfer,findCard,refreshCard};
