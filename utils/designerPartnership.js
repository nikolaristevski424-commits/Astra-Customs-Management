const {ChannelType,MessageFlags}=require('discord.js');
const {makeCard}=require('./visualSystem');
const {isOwner}=require('./ownership'),{isExecutive}=require('./env'),perms=require('./permissions');
const {DESIGNER_ROLE}=require('./catalogRouting');
const {normalizeBookingInvite}=require('../commands/paid');
const {TextDisplayBuilder}=require('discord.js');
const store=require('./store');
const CHANNEL='1554858358765392012',ASTRA_INVITE='https://discord.gg/pap89wQJpk',NAME='designerPartnerships';
function options(s){return s.setName('partnership').setDescription('Announce an official designer partnership').addStringOption(o=>o.setName('server').setDescription('Partner server name').setRequired(true).setMaxLength(100)).addStringOption(o=>o.setName('invite').setDescription('Permanent partner Discord invite').setRequired(true).setMaxLength(200));}
function allowed(i,cfg){
 const roles=Array.isArray(cfg.partnershipApplicationAcceptRoleId)?cfg.partnershipApplicationAcceptRoleId:[cfg.partnershipApplicationAcceptRoleId].filter(Boolean);
 return !!i.member&&(isOwner(i)||isExecutive(i.member)||perms.isManager(i.member,cfg)||roles.some(id=>i.member.roles?.cache?.has(id)));
}
function cleanName(s){return String(s||'').replace(/[\r\n<>@]/g,' ').replace(/[\\*_~`|#[\]()]/g,'').replace(/\s+/g,' ').trim().slice(0,100);}
function announcement(cfg,server,invite){
 const card=makeCard(cfg,{title:server+' X Astra Customs',bannerKey:null,intro:'Greetings! We have the honour to announce that **'+server+'** and **Astra Customs** have officiated a designer partnership.\n\nThis server offers a wide range of orders, positive community engagement and activity, and countless opportunities.\n\n-# To claim your roles, open a ticket within their server and attach some of your past work.',details:['**Links:**\n'+invite+'\n\n'+ASTRA_INVITE]});
 card.components.unshift(new TextDisplayBuilder().setContent('<@&'+DESIGNER_ROLE+'>'));
 card.allowedMentions={parse:[],roles:[DESIGNER_ROLE],users:[],repliedUser:false};
 return card;
}
async function execute(i,cfg){
 if(!allowed(i,cfg))return i.reply({content:'Only the Partnership Team, management or ownership may announce designer partnerships.',flags:64});
 const server=cleanName(i.options.getString('server',true)),invite=normalizeBookingInvite(i.options.getString('invite',true));
 if(!server||!invite||invite.toLowerCase()===ASTRA_INVITE.toLowerCase())return i.reply({content:'Enter the other server’s name and a valid Discord invite (not Astra’s own invite).',flags:64});
 await i.deferReply({flags:MessageFlags.Ephemeral});
 const channel=await i.client.channels.fetch(CHANNEL).catch(()=>null);
 if(channel?.guildId!==i.guildId||!channel.send||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(channel.type))return i.editReply('Designer partnership channel is unavailable.');
 const records=store.get(NAME,i.guildId,{items:[]});
 if(records.items.some(r=>r.invite===invite&&['publishing','published','review'].includes(r.status)))return i.editReply('This invite already has a designer partnership announcement or is awaiting verification.');
 const entry={server,invite,postedBy:i.user.id,createdAt:Date.now(),status:'publishing'};
 const save=patch=>store.update(NAME,i.guildId,{items:[]},s=>{Object.assign(entry,patch);if(!s.items.includes(entry))s.items.push(entry);return s;});
 save({});
 try{await store.flushStore(NAME);}catch(e){save({status:'failed'});return i.editReply('Database confirmation pending. No announcement was sent.');}
 let message;
 try{message=await channel.send(announcement(cfg,server,invite));}
 catch(e){save({status:'review',error:String(e.message).slice(0,300)});return i.editReply('Could not confirm publication. Check the destination before retrying.');}
 save({status:'published',messageId:message.id,channelId:CHANNEL,messageUrl:message.url});
 let note='';try{await store.flushStore(NAME);}catch(e){note=' Database synchronization pending.';}
 return i.editReply('Designer partnership published: '+message.url+note);
}
module.exports={CHANNEL,ASTRA_INVITE,NAME,options,allowed,cleanName,announcement,execute};
