const {ActionRowBuilder,ButtonBuilder,ButtonStyle,TextDisplayBuilder,MessageFlags}=require('discord.js');
const store=require('./store'),config=require('./config'),perms=require('./permissions');
const {isOwner,ids}=require('./ownership');
const {makeCard,COLORS,safe}=require('./visualSystem');
const routing=require('./catalogRouting');
const DEST={general:'1497065670389665833',package:'1543051045918216222'};
const MANAGEMENT=['1538963485667500144','1565167658377158777'];
const NAME='feedback';
function state(guildId){return store.get(NAME,guildId,{counter:1,items:[],reviewChannelId:null});}
function options(s){return s.addStringOption(o=>o.setName('title').setDescription('Short title for your suggestion').setRequired(true).setMaxLength(90)).addStringOption(o=>o.setName('details').setDescription('Describe your idea and why it would help').setRequired(true).setMaxLength(1600));}
function canManage(i,cfg){return isOwner(i)||perms.isManager(i.member,cfg)||MANAGEMENT.some(id=>i.member?.roles?.cache?.has(id));}
function update(guildId,id,patch){let r;store.update(NAME,guildId,{counter:1,items:[],reviewChannelId:null},s=>{r=s.items.find(x=>x.id===id);if(r)Object.assign(r,patch);return s;});return r;}
function create(guildId,data){let r;store.update(NAME,guildId,{counter:1,items:[],reviewChannelId:null},s=>{r={id:s.counter++,status:'Pending',createdAt:Date.now(),...data};s.items.push(r);return s;});return r;}
function payload(cfg,r,ping=[]){
 const buttons=r.status==='Denied'||r.status==='Implemented'?[]:[
  ...(r.status==='Escalated'?[]:[new ButtonBuilder().setCustomId('feedback_escalate_'+r.id).setLabel('Send to Ownership').setStyle(ButtonStyle.Primary)]),
  ...(r.status==='Planned'?[]:[new ButtonBuilder().setCustomId('feedback_planned_'+r.id).setLabel('Planned').setStyle(ButtonStyle.Success)]),
  new ButtonBuilder().setCustomId('feedback_deny_'+r.id).setLabel('Deny').setStyle(ButtonStyle.Danger),
  new ButtonBuilder().setCustomId('feedback_implemented_'+r.id).setLabel('Implemented').setStyle(ButtonStyle.Secondary)
 ];
 const card=makeCard(cfg,{title:r.kind==='package'?'Package Suggestion':'Community Suggestion',subtitle:'SUGGESTION #'+r.id+' · '+r.status.toUpperCase(),bannerKey:'suggestion',accentColor:r.status==='Denied'?COLORS.red:r.status==='Planned'||r.status==='Implemented'?COLORS.teal:COLORS.primary,
 intro:'**'+safe(r.title,90)+'**\nSubmitted by <@'+r.userId+'>',details:[safe(r.details,1600)],note:r.decidedBy?'Last updated by <@'+r.decidedBy+'>':'Awaiting management review.',rows:buttons.length?[new ActionRowBuilder().addComponents(buttons)]:[]});
 if(ping.length){card.components.unshift(new TextDisplayBuilder().setContent(ping.map(id=>'<@&'+id+'>').join(' ')));card.allowedMentions={parse:[],roles:ping,users:[]};}
 return card;
}
async function submit(i,kind){
 await i.deferReply({flags:MessageFlags.Ephemeral});
 const cfg=config.getConfig(i.guildId);
 const title=i.options.getString('title',true).trim(),details=i.options.getString('details',true).trim();
 if(!title||!details)return i.editReply('Please provide a title and details.');
 const r=create(i.guildId,{kind,title,details,userId:i.user.id});
 try{
  const channel=await routing.destination(i.client,i.guildId,DEST[kind]);
  const ping=MANAGEMENT.filter(id=>i.guild.roles.cache.has(id));
  const post=await routing.strictThread(channel,title+' · #'+r.id,payload(cfg,r,ping));
  update(i.guildId,r.id,{threadId:post.id,messageId:post.messageId});
  return i.editReply('Suggestion #'+r.id+' submitted in <#'+post.id+'>.');
 }catch(e){update(i.guildId,r.id,{status:'Submission failed'});return i.editReply('Suggestion saved but the thread could not be created: '+e.message);}
}
async function decide(i,cfg){
 if(!canManage(i,cfg))return i.reply({content:'Only management or ownership can review suggestions.',flags:64});
 const match=i.customId.match(/^feedback_(escalate|planned|deny|implemented)_(\d+)$/);
 if(!match)return;
 const r=state(i.guildId).items.find(x=>x.id===Number(match[2]));
 if(!r||r.threadId!==i.channelId||r.messageId!==i.message.id)return i.reply({content:'This suggestion control is no longer valid.',flags:64});
 if(['Denied','Implemented','Submission failed'].includes(r.status))return i.reply({content:'This suggestion has already been closed.',flags:64});
 const action=match[1],next={escalate:'Escalated',planned:'Planned',deny:'Denied',implemented:'Implemented'}[action];
 if(next===r.status)return i.reply({content:'Already '+next.toLowerCase()+'.',flags:64});
 const owners=ids(process.env.OWNERSHIP_ROLE_IDS||'1538963559986372719').filter(id=>i.guild.roles.cache.has(id));
 if(action==='escalate'&&!owners.length)return i.reply({content:'Ownership role is unavailable. Check OWNERSHIP_ROLE_IDS.',flags:64});
 const updated=update(i.guildId,r.id,{status:next,decidedBy:i.user.id,decidedAt:Date.now()});
 await i.deferReply({flags:64});
 try{
  await i.message.edit({...payload(cfg,updated),content:null,embeds:[],allowedMentions:{parse:[]}});
  if(action==='escalate')await i.channel.send({content:owners.map(id=>'<@&'+id+'>').join(' ')+' — Management has escalated suggestion #'+r.id+' for ownership review.',allowedMentions:{parse:[],roles:owners,users:[]}});
  await i.editReply('Suggestion marked '+next+'.');
 }catch(e){await i.editReply('Status saved, but the Discord update failed: '+e.message);}
}
module.exports={DEST,MANAGEMENT,NAME,state,options,create,update,payload,submit,decide,canManage};
