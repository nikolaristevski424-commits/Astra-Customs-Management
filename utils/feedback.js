const {ActionRowBuilder,ButtonBuilder,ButtonStyle,TextDisplayBuilder,MessageFlags}=require('discord.js');
const store=require('./store'),config=require('./config'),perms=require('./permissions');
const {isOwner,ids}=require('./ownership');
const {makeCard,COLORS,safe}=require('./visualSystem');
const routing=require('./catalogRouting');
const DEST={general:'1497065670389665833',package:'1543051045918216222'};
const MANAGEMENT=['1583158551260692590','1565167658377158777'];
const NAME='feedback';
const PACKAGE_STAFF=['1497415634915561603','1583158551260692590','1543008897537802281'];
const CATEGORY_ROLES=Object.freeze({
 uniform:'1497420622840725616',livery:'1497420527789412462',graphics:'1497420719015989439',
 photography:'1510707552202129469',discord:'1497420575583502397',els:'1497420666729922620'
});
function packageOptions(s){
 return options(s).addStringOption(o=>o.setName('category').setDescription('Which design department should receive this idea?').setRequired(true).addChoices(...routing.choices));
}
function notificationRoles(guild,kind,category){
 const roles=kind==='package'?[...PACKAGE_STAFF,CATEGORY_ROLES[category]]:MANAGEMENT;
 return [...new Set(roles.filter(id=>id&&guild.roles.cache.has(id)))];
}
function state(guildId){return store.get(NAME,guildId,{counter:1,items:[],reviewChannelId:null});}
function options(s){return s.addStringOption(o=>o.setName('title').setDescription('Short title for your suggestion').setRequired(true).setMaxLength(90)).addStringOption(o=>o.setName('details').setDescription('Describe your idea and why it would help').setRequired(true).setMaxLength(1600));}
function canManage(i,cfg){return isOwner(i)||perms.isManager(i.member,cfg)||MANAGEMENT.some(id=>i.member?.roles?.cache?.has(id));}
function update(guildId,id,patch){let r;store.update(NAME,guildId,{counter:1,items:[],reviewChannelId:null},s=>{r=s.items.find(x=>x.id===id);if(r)Object.assign(r,patch);return s;});return r;}
function create(guildId,data){let r;store.update(NAME,guildId,{counter:1,items:[],reviewChannelId:null},s=>{r={id:s.counter++,status:'Pending',createdAt:Date.now(),...data};s.items.push(r);return s;});return r;}
const OPEN=new Set(['Pending','Escalated','Planned']);
const isSuggestion=r=>r&&['general','package'].includes(r.kind);
function totals(r){
 const values=Object.values(r.votes||{});
 return {up:values.filter(v=>v==='up').length,down:values.filter(v=>v==='down').length};
}
function castVote(guildId,id,userId,direction){
 if(!/^\d{17,22}$/.test(userId)||!['up','down'].includes(direction))throw Error('Invalid vote.');
 const r=state(guildId).items.find(x=>x.id===id);
 if(!isSuggestion(r)||!OPEN.has(r.status))throw Error('Voting is closed for this suggestion.');
 const votes={...r.votes};
 const removed=votes[userId]===direction;
 if(removed)delete votes[userId];else votes[userId]=direction;
 return {record:update(guildId,id,{votes}),removed,direction};
}
function voteRow(r){
 const {up,down}=totals(r),closed=!OPEN.has(r.status);
 return new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('feedback_up_'+r.id).setLabel('Upvote · '+up).setEmoji('👍').setStyle(ButtonStyle.Success).setDisabled(closed),
  new ButtonBuilder().setCustomId('feedback_down_'+r.id).setLabel('Downvote · '+down).setEmoji('👎').setStyle(ButtonStyle.Danger).setDisabled(closed)
 );
}
// Serialize all edits for one suggestion, including votes and staff decisions.
const edits=new Map();
async function serial(key,fn){
 const prior=edits.get(key)||Promise.resolve();
 const next=prior.catch(()=>{}).then(fn);
 edits.set(key,next);
 try{return await next;}finally{if(edits.get(key)===next)edits.delete(key);}
}
async function editCard(message,cfg,r){
 const p=payload(cfg,r);
 await message.edit({...p,...(p.files?.length?{attachments:[]}:{}),content:null,embeds:[],allowedMentions:{parse:[],users:[],roles:[],repliedUser:false}});
}
function payload(cfg,r,ping=[]){
 const buttons=r.status==='Denied'||r.status==='Implemented'?[]:[
  ...(r.status==='Escalated'?[]:[new ButtonBuilder().setCustomId('feedback_escalate_'+r.id).setLabel('Send to Ownership').setStyle(ButtonStyle.Primary)]),
  ...(r.status==='Planned'?[]:[new ButtonBuilder().setCustomId('feedback_planned_'+r.id).setLabel('Planned').setStyle(ButtonStyle.Success)]),
  new ButtonBuilder().setCustomId('feedback_deny_'+r.id).setLabel('Deny').setStyle(ButtonStyle.Danger),
  new ButtonBuilder().setCustomId('feedback_implemented_'+r.id).setLabel('Implemented').setStyle(ButtonStyle.Secondary)
 ];
 const card=makeCard(cfg,{title:r.kind==='package'?'Package Suggestion':'Community Suggestion',subtitle:'SUGGESTION #'+r.id+' · '+r.status.toUpperCase(),bannerKey:'suggestion',accentColor:r.status==='Denied'?COLORS.red:r.status==='Planned'||r.status==='Implemented'?COLORS.teal:COLORS.primary,
 intro:'**'+safe(r.title,90)+'**\nSubmitted by <@'+r.userId+'>'+(r.kind==='package'?'\n**Category:** '+(routing.CATEGORIES[r.category]?.name||'Not specified'):''),details:[safe(r.details,1600),'**Community vote**\n'+(totals(r).up+totals(r).down)+' vote(s) · Score: '+(totals(r).up-totals(r).down)+(OPEN.has(r.status)?'\n-# Click again to remove your vote, or choose the other button to change it.':'\n-# Voting closed.')],note:r.decidedBy?'Last updated by <@'+r.decidedBy+'>':'Awaiting management review.',rows:[voteRow(r),...(buttons.length?[new ActionRowBuilder().addComponents(buttons)]:[])]});
 if(ping.length){card.components.unshift(new TextDisplayBuilder().setContent(ping.map(id=>'<@&'+id+'>').join(' ')));card.allowedMentions={parse:[],roles:ping,users:[]};}
 return card;
}
const SUGGESTION_COOLDOWN=5*60*60*1000;
function nextSubmissionAt(guildId,userId,kind,now=Date.now()){
 let next=0;
 for(const item of state(guildId).items){
  if(item.userId!==userId||item.kind!==kind)continue;
  // A failed Discord response may still have created a thread or sent pings.
  // Count every accepted submission attempt, not just successful publications.
  const at=Number(item.createdAt);
  if(Number.isFinite(at))next=Math.max(next,at+SUGGESTION_COOLDOWN);
 }
 return next>now?next:0;
}
function reserveSubmission(guildId,data,now=Date.now()){
 const next=nextSubmissionAt(guildId,data.userId,data.kind,now);
 if(next)return {next};
 // Both the check and durable reservation run synchronously before any
 // Discord fetch or send, preventing simultaneous submissions from bypassing it.
 return {record:create(guildId,{...data,createdAt:now})};
}
async function submit(i,kind){
 await i.deferReply({flags:MessageFlags.Ephemeral});
 const cfg=config.getConfig(i.guildId);
 const title=i.options.getString('title',true).trim(),details=i.options.getString('details',true).trim();
 if(!title||!details)return i.editReply('Please provide a title and details.');
 const category=kind==='package'?i.options.getString('category',true):null;
 if(kind==='package'&&!Object.hasOwn(CATEGORY_ROLES,category))return i.editReply('Choose a valid package category.');
 const reservation=reserveSubmission(i.guildId,{kind,title,details,userId:i.user.id,...(category?{category}:{})});
 if(reservation.next)return i.editReply('You can submit one '+(kind==='package'?'package':'general')+' suggestion every 5 hours. Your next submission is available <t:'+Math.ceil(reservation.next/1000)+':R> (<t:'+Math.ceil(reservation.next/1000)+':f>).');
 const r=reservation.record;
 // When cloud storage is enabled, do not send any notification until the
 // cooldown reservation is acknowledged remotely (survives a fresh host).
 try{await store.flushStore(NAME);}catch(e){
  update(i.guildId,r.id,{status:'Submission failed',submissionError:'Cloud confirmation pending'});
  return i.editReply('Suggestion saved locally, but database confirmation is pending. No thread or notification was sent. Contact staff if needed.');
 }
 try{
  const channel=await routing.destination(i.client,i.guildId,DEST[kind]);
  const ping=notificationRoles(i.guild,kind,category);
  const post=await routing.strictThread(channel,title+' · #'+r.id,payload(cfg,r,ping));
  update(i.guildId,r.id,{threadId:post.id,messageId:post.messageId});
  return i.editReply('Suggestion #'+r.id+' submitted in <#'+post.id+'>.');
 }catch(e){update(i.guildId,r.id,{status:'Submission failed'});return i.editReply('Suggestion saved but the thread could not be created: '+e.message);}
}
async function decide(i,cfg){
 const match=i.customId.match(/^feedback_(up|down|escalate|planned|deny|implemented)_(\d+)$/);
 if(!match)return;
 const action=match[1],id=Number(match[2]),voting=action==='up'||action==='down';
 if(voting&&(!i.guildId||i.user.bot))return i.reply({content:'Only server members can vote.',flags:64});
 if(!voting&&!canManage(i,cfg))return i.reply({content:'Only management or ownership can review suggestions.',flags:64});
 await i.deferReply({flags:64});
 return serial(i.guildId+':'+id,async()=>{
  const r=state(i.guildId).items.find(x=>x.id===id);
  if(!isSuggestion(r)||r.threadId!==i.channelId||r.messageId!==i.message.id)return i.editReply('This suggestion control is no longer valid.');
  if(!OPEN.has(r.status))return i.editReply('This suggestion has already been closed.');
  if(voting){
   const result=castVote(i.guildId,id,i.user.id,action);
   try{await editCard(i.message,cfg,result.record);}
   catch(e){return i.editReply('Vote saved, but the card could not be refreshed: '+e.message);}
   return i.editReply(result.removed?'Your vote was removed.':action==='up'?'Your upvote was recorded.':'Your downvote was recorded.');
  }
  const next={escalate:'Escalated',planned:'Planned',deny:'Denied',implemented:'Implemented'}[action];
  if(next===r.status)return i.editReply('Already '+next.toLowerCase()+'.');
  const owners=require('./chainOfCommand').normalizeRoleIds(ids(process.env.OWNERSHIP_ROLE_IDS||'1538963559986372719')).filter(id=>i.guild.roles.cache.has(id));
  if(action==='escalate'&&!owners.length)return i.editReply('Ownership role is unavailable. Check OWNERSHIP_ROLE_IDS.');
  const updated=update(i.guildId,id,{status:next,decidedBy:i.user.id,decidedAt:Date.now()});
  try{
   await editCard(i.message,cfg,updated);
   if(action==='escalate')await i.channel.send({content:owners.map(id=>'<@&'+id+'>').join(' ')+' — Management has escalated suggestion #'+r.id+' for ownership review.',allowedMentions:{parse:[],roles:owners,users:[]}});
   await i.editReply('Suggestion marked '+next+'.');
  }catch(e){await i.editReply('Status saved, but the Discord update failed: '+e.message);}
 });
}
async function refresh(i){
 const cfg=config.getConfig(i.guildId);
 if(!canManage(i,cfg))return i.reply({content:'Only management or ownership can refresh suggestion cards.',flags:64});
 const r=state(i.guildId).items.find(x=>isSuggestion(x)&&x.threadId===i.channelId&&x.messageId);
 if(!r)return i.reply({content:'Use this command in an existing suggestion thread.',flags:64});
 await i.deferReply({flags:64});
 return serial(i.guildId+':'+r.id,async()=>{
  try{
   const latest=state(i.guildId).items.find(x=>x.id===r.id);
   const message=await i.channel.messages.fetch(latest.messageId);
   if(message.author.id!==i.client.user.id)throw Error('The original card is not bot-authored.');
   await editCard(message,cfg,latest);
   return i.editReply('Original suggestion card refreshed.');
  }catch(e){return i.editReply('Could not refresh the original suggestion card: '+e.message);}
 });
}
module.exports={DEST,MANAGEMENT,NAME,state,options,create,update,payload,submit,decide,canManage,totals,castVote,refresh,packageOptions,notificationRoles,PACKAGE_STAFF,CATEGORY_ROLES,SUGGESTION_COOLDOWN,nextSubmissionAt,reserveSubmission};
