const store=require('./store');
const config=require('./config');
const partner=require('./partnerPosts');
const giveaways=require('./giveaways');
const {withFooter}=require('./footerBranding');
const {bannerUrl}=require('./visualSystem');
const {EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle}=require('discord.js');
const DAY=86400000, NAME='sponsoredQueue';
const running=new Set();
function state(guildId){return store.get(NAME,guildId,{counter:1,items:[],panels:{},lastPostedAt:0,lastPing:null});}
function mutate(guildId,fn){return store.update(NAME,guildId,{counter:1,items:[],panels:{},lastPostedAt:0,lastPing:null},fn);}
function paidBanner(){return process.env.PAID_AD_BANNER_URL||bannerUrl('promotion');}
function gap(ping){return (ping==='everyone'?5:3)*DAY;}
function parseDate(value){
 const s=String(value||'').trim();
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/i.test(s))return null;
 const ms=Date.parse(s);return Number.isFinite(ms)?ms:null;
}
const TIERS=[{name:'Standard',value:'standard'},{name:'Priority — next regular slot',value:'priority'},{name:'Instant — 499 Robux',value:'instant'}];
const tz=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
function localDay(ms){return tz.format(ms);}
function nextDay(ms){
 let lo=ms,hi=ms+36*3600000;const day=localDay(ms);
 while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(localDay(mid)===day)lo=mid;else hi=mid;}
 return hi;
}
function schedule(s,now=Date.now()){
 const remaining=s.items.filter(x=>['queued','posting','review'].includes(x.status));
 const out=[];let last=s.lastPostedAt||0,ping=s.lastPing;
 while(remaining.length){
  const regular=remaining.filter(x=>x.tier!=='instant');
  const base=Math.max(now,last?last+gap(ping):0);
  const regularTime=regular.length?Math.max(base,Math.min(...regular.map(x=>x.requestedAt))):Infinity;
  const eligible=regular.filter(x=>x.requestedAt<=regularTime).sort((a,b)=>(b.tier==='priority')-(a.tier==='priority')||a.requestedAt-b.requestedAt||a.id-b.id);
  const instants=remaining.filter(x=>x.tier==='instant').map(x=>{
   let due=Math.max(now,x.requestedAt,last);
   if(last&&localDay(due)===localDay(last))due=nextDay(last);
   return {x,due};
  }).sort((a,b)=>a.due-b.due||a.x.id-b.x.id);
  const instant=instants[0];
  const chosen=instant&&instant.due<=regularTime?instant:{x:eligible[0],due:regularTime};
  if(!chosen.x)break;
  out.push({...chosen.x,position:out.length+1,due:chosen.due});
  remaining.splice(remaining.indexOf(chosen.x),1);last=chosen.due;ping=chosen.x.pingType;
 }
 return out;
}
function add(guildId,data){
 let item;mutate(guildId,s=>{item={...data,id:s.counter++,status:'queued',createdAt:Date.now()};s.items.push(item);return s;});return item;
}
function change(guildId,id,patch){let item;mutate(guildId,s=>{item=s.items.find(x=>x.id===Number(id));if(item)Object.assign(item,patch);return s;});return item;}
function cancel(guildId,id){const x=state(guildId).items.find(x=>x.id===Number(id));if(!x||x.status!=='queued')return false;change(guildId,id,{status:'cancelled',cancelledAt:Date.now()});return true;}
function recordPanel(guildId,type,channelId,messageId,giveawayChannelId){mutate(guildId,s=>{s.panels={shared:{channelId,messageId}};if(giveawayChannelId)s.giveawayChannelId=giveawayChannelId;return s;});}
function clean(s,max=100){return String(s||'').replace(/[@<>*_~`|]/g,'').slice(0,max);}
function panelPayload(cfg,guildId,type){
 const s=state(guildId),all=schedule(s),entries=all;
 const blocked=all.some(x=>x.status==='posting'||x.status==='review');
 const title='Paid Ads & Sponsored Giveaways';
 const lines=entries.slice(0,10).map(x=>'**#'+x.position+' · '+clean(x.server)+'** · '+(x.kind==='ad'?'Ad':'Giveaway')+' · '+(x.tier||'standard')+' — '+(x.status==='queued'?'<t:'+Math.floor(x.due/1000)+':F>':'Awaiting ownership review')+' · '+(x.pingType==='everyone'?'Everyone':x.pingType==='here'?'Here':x.pingType));
 const embed=new EmbedBuilder().setTitle(title).setColor(0x6178dc)
  .setDescription('**'+entries.length+' pending in the shared queue**\n\n'+(lines.join('\n')||'No scheduled sponsorships.')+
    (entries.length>10?'\n… and '+(entries.length-10)+' more.':'')+
    '\n\n**Posting schedule**\n5 days after @everyone; 3 days after @here or other pings. Priority takes the next regular slot. Instant (499 Robux) bypasses the regular cooldown, but never posts twice on the same Chicago calendar day. Dates are estimates.'+(blocked?'\nQueue paused for delivery verification.':''))
  .setImage(paidBanner()).setFooter({text:'Astra Customs | Sponsorships'});
 return withFooter({embeds:[embed],allowedMentions:{parse:[]}},cfg);
}
async function refresh(client,guildId){
 const s=state(guildId),cfg=config.getConfig(guildId);
 for(const [kind,p] of Object.entries(s.panels)){
  try{const ch=await client.channels.fetch(p.channelId);if(ch?.guildId!==guildId)continue;
   const msg=await ch.messages.fetch(p.messageId);if(msg.author.id!==client.user.id)continue;
   await msg.edit(panelPayload(cfg,guildId,kind));
  }catch(e){console.warn('[sponsoredQueue] panel refresh:',e.message);}
 }
}
async function notify(client,guildId,item,text,key){
 const now=Date.now();
 const current=state(guildId).items.find(x=>x.id===item.id);
 if(!current||current.noticeKey===key||(current.noticeAttemptKey===key&&now-(current.noticeAttemptAt||0)<6*3600000))return;
 change(guildId,item.id,{noticeAttemptKey:key,noticeAttemptAt:now});
 try{const user=await client.users.fetch(item.buyerId);await user.send({content:text,allowedMentions:{parse:[]}});change(guildId,item.id,{noticeKey:key});}
 catch(e){console.warn('[sponsoredQueue] Buyer DM unavailable for #'+item.id+': '+e.message);}
}
async function notifyPositions(client,guildId){
 for(const x of schedule(state(guildId))){
  if(x.status!=='queued')continue;
  const day=Math.floor(x.due/DAY);
  await notify(client,guildId,x,'Astra Customs sponsorship #'+x.id+' ('+clean(x.server)+'): your position is **#'+x.position+'** in the combined queue. Estimated publication: <t:'+Math.floor(x.due/1000)+':F>.','queue:'+x.position+':'+day);
 }
 for(const x of state(guildId).items.filter(x=>['posted','cancelled','review'].includes(x.status))){
  await notify(client,guildId,x,x.status==='posted'?'Your Astra Customs sponsorship #'+x.id+' has been posted: '+x.url:x.status==='cancelled'?'Your Astra Customs sponsorship #'+x.id+' was removed from the queue. Contact ownership with questions.':'Your Astra Customs sponsorship #'+x.id+' is awaiting delivery verification. Ownership will review it before continuing.','status:'+x.status);
 }
}
function markPosted(guildId,id,sent){
 mutate(guildId,v=>{const entry=v.items.find(y=>y.id===id);Object.assign(entry,{status:'posted',postedAt:Date.now(),url:sent.url,messageId:sent.id,channelId:sent.channelId});v.lastPostedAt=entry.postedAt;v.lastPing=entry.pingType;return v;});
}
function pingFor(x){
 if(x.pingType==='everyone'||x.pingType==='here')return {content:'@'+x.pingType,allowedMentions:{parse:['everyone']}};
 if(x.pingType==='role')return {content:'<@&'+x.pingRoleId+'>',allowedMentions:{parse:[],roles:[x.pingRoleId]}};
 return {allowedMentions:{parse:[]}};
}
async function tickGuild(client,guildId){
 if(running.has(guildId))return;running.add(guildId);
 try{
 const s=state(guildId);
 // An interrupted send may already have been delivered: never blindly repost.
 for(const x of s.items.filter(x=>x.status==='posting'))change(guildId,x.id,{status:'review',error:'Interrupted publication; verify Discord before retrying.'});
 const entries=schedule(state(guildId)),x=entries[0];
 if(x&&x.status==='queued'&&!entries.some(y=>y.status==='review'||y.status==='posting')&&x.due<=Date.now()){
  const cfg=config.getConfig(guildId);
  const channelId=x.kind==='ad'?(process.env.PAID_AD_CHANNEL_ID||partner.PARTNER_CHANNEL_ID):(x.channelIdOverride||state(guildId).giveawayChannelId||cfg.giveawayChannelId);
  let channel;
  try{channel=await client.channels.fetch(channelId);}catch(e){console.warn('[sponsoredQueue] Destination lookup:',e.message);}
  if(channel?.guildId===guildId&&channel.send){
   const permissions=channel.permissionsFor?.(client.user.id);
   const canPost=!permissions||(permissions.has('SendMessages')&&permissions.has('EmbedLinks')&&(!['everyone','here'].includes(x.pingType)||permissions.has('MentionEveryone')));
   if(canPost&&schedule(state(guildId))[0]?.id===x.id&&state(guildId).items.find(y=>y.id===x.id)?.status==='queued'&&!state(guildId).items.some(y=>['review','posting'].includes(y.status))){
    change(guildId,x.id,{status:'posting',attemptAt:Date.now()});
    let giveaway=null;
    try{
     let payload;
     if(x.kind==='ad'){
      const embed=new EmbedBuilder().setTitle('Astra Customs | Sponsored Advertisement').setDescription('**'+x.server+'**\n\n'+x.body+'\n\n*Paid promotion · provided by the sponsor.*').setImage(paidBanner()).setFooter({text:'Sponsorship #'+x.id});
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Join Server').setURL(x.invite));
      payload={...pingFor(x),embeds:[embed],components:[row]};
     }else{
      const command=require('../commands/giveaway');
      giveaway=giveaways.create(guildId,{prize:x.body,winnerCount:x.winnerCount,hostedBy:x.buyerId,endsAt:Date.now()+x.durationMs,sponsor:x.server,sponsorInvite:x.invite,pingType:x.pingType,pingRoleId:x.pingRoleId});
      change(guildId,x.id,{giveawayId:giveaway.id});
      payload={...pingFor(x),embeds:[command.buildEmbed(cfg,giveaway)],components:[command.buildRow(giveaway)]};
     }
     const sent=await channel.send(withFooter(payload,cfg));
     // Record successful delivery before ancillary giveaway bookkeeping.
     markPosted(guildId,x.id,sent);
     if(giveaway)giveaways.attachMessage(guildId,giveaway.id,sent.id,sent.channelId);
    }catch(e){const current=state(guildId).items.find(y=>y.id===x.id);if(current?.status!=='posted')change(guildId,x.id,{status:'review',error:String(e.message).slice(0,300)});console.error('[sponsoredQueue] publication needs review:',e.message);}
   }else console.warn('[sponsoredQueue] Missing post permissions in '+channelId);
  }
 }
 await refresh(client,guildId);
 await notifyPositions(client,guildId);
 }finally{running.delete(guildId);}
}
function start(client){
 const run=async()=>{for(const id of client.guilds.cache.keys())try{await tickGuild(client,id);}catch(e){console.error('[sponsoredQueue]',e.message);}};
 run();const timer=setInterval(run,60000);timer.unref?.();
}
module.exports={state,schedule,gap,TIERS,localDay,nextDay,paidBanner,parseDate,add,change,cancel,markPosted,recordPanel,panelPayload,refresh,notifyPositions,tickGuild,start};
