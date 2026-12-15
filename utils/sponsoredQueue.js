const store=require('./store');
const tickets=require('./tickets');
const config=require('./config');
const partner=require('./partnerPosts');
const giveaways=require('./giveaways');
const {asV2,editV2}=require('./componentMessages');
const {withFooter}=require('./footerBranding');
const {bannerUrl}=require('./visualSystem');
const {EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,MediaGalleryBuilder,MessageFlags,StringSelectMenuBuilder}=require('discord.js');
const DAY=86400000, NAME='sponsoredQueue';
const running=new Set();
const notifying=new Set();
function state(guildId){return store.get(NAME,guildId,{counter:1,items:[],panels:{},lastPostedAt:0,lastPing:null});}
function mutate(guildId,fn){
 return store.update(NAME,guildId,{counter:1,items:[],panels:{},lastPostedAt:0,lastPing:null},s=>{
  const now=Date.now();
  const before=schedule(s,now);
  const shape=JSON.stringify([s.lastPostedAt,s.lastPing,s.items.map(x=>[x.id,x.status,x.tier,x.requestedAt,x.pingType,x.manualAt])]);
  const result=fn(s)||s;
  const changed=shape!==JSON.stringify([result.lastPostedAt,result.lastPing,result.items.map(x=>[x.id,x.status,x.tier,x.requestedAt,x.pingType,x.manualAt])]);
  if(changed)captureChanges(result,before,schedule(result,now));
  return result;
 });
}
function captureChanges(s,before,after){
 for(const x of after.filter(x=>x.status==='queued')){
  const item=s.items.find(y=>y.id===x.id);
  const old=before.find(y=>y.id===x.id);
  const prev=item.queueSnapshot||(old?{position:old.position,due:old.due,tier:old.tier||'standard'}:null);
  const next={position:x.position,due:x.due,tier:x.tier||'standard'};
  if(prev&&prev.position===next.position&&prev.tier===next.tier&&Math.abs(prev.due-next.due)<60000)continue;
  item.queueSnapshot=next;
  item.queueNotices??=[];
  item.noticeCounter=(item.noticeCounter||0)+1;
  item.queueNotices.push({id:item.noticeCounter,previous:prev,current:next});
 }
}
async function persist(){
 try{
  const result=await store.flushStore(NAME);
  return result.saved?'\nDatabase: saved to Supabase.':'\nDatabase: local backup only; Supabase is not configured.';
 }catch(e){
  console.warn('[sponsoredQueue] Cloud confirmation pending:',e.message);
  return '\nDatabase: saved locally, cloud confirmation pending. Do not reset or wipe the bot yet. Use /paid backup to recheck.';
 }
}
function paidBanner(){return process.env.PAID_AD_BANNER_URL||'https://raw.githubusercontent.com/nikolaristevski424-commits/Astra-Customs-Management/main/assets/banners/paid-ad-banner.webp';}
// All automatic regular sponsorships share one 72-hour cooldown.
function gap(){return 3*DAY;}
const DATE_HELP='Use YYYY-MM-DD (e.g. 2026-12-10) or MM/DD/YYYY (e.g. 12/10/2026), optionally followed by a time like 3:30 PM. All plain dates use Central time; date-only bookings use noon. Leave blank or type auto for automatic scheduling.';
const localClock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function calendarValid(y,m,d){
 if(y<1970||y>9999||m<1||m>12||d<1||d>31)return false;
 const dt=new Date(Date.UTC(y,m-1,d));return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;
}
function clockParts(ms){return Object.fromEntries(localClock.formatToParts(ms).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));}
function localDate(y,m,d,h,min){
 if(!calendarValid(y,m,d)||h<0||h>23||min<0||min>59)return null;
 const wall=Date.UTC(y,m-1,d,h,min);
 // Chicago is UTC-5 or UTC-6. Match the actual calendar rather than assuming
 // the winter offset year-round. Reject nonexistent/ambiguous DST times.
 const matches=[5,6].map(offset=>wall+offset*3600000).filter(ms=>{const p=clockParts(ms);return p.year===y&&p.month===m&&p.day===d&&p.hour===h&&p.minute===min;});
 return matches.length===1?matches[0]:null;
}
function parseDate(value,now=Date.now()){
 const s=String(value??'').trim();
 if(!s||/^auto(?:matic)?$/i.test(s))return now;
 const iso=s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i);
 if(iso){
  if(!calendarValid(+iso[1],+iso[2],+iso[3])||+iso[4]>23||+iso[5]>59||+(iso[6]||0)>59)return null;
  const ms=Date.parse(s);return Number.isFinite(ms)?ms:null;
 }
 const match=s.match(/^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))(?:[ T,]+(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?)?$/i);
 if(!match)return null;
 const y=+(match[1]||match[6]),m=+(match[2]||match[4]),d=+(match[3]||match[5]);
 let h=match[7]===undefined?12:+match[7],min=+(match[8]||0);
 if(match[9]){if(h<1||h>12)return null;h=h%12+(match[9].toUpperCase()==='PM'?12:0);}
 return localDate(y,m,d,h,min);
}
const TIERS=[{name:'Standard',value:'standard'},{name:'Priority — 350 Robux',value:'priority'},{name:'Instant — 499 Robux',value:'instant'}];
const tz=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
function localDay(ms){return tz.format(ms);}
function nextDay(ms){
 let lo=ms,hi=ms+36*3600000;const day=localDay(ms);
 while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(localDay(mid)===day)lo=mid;else hi=mid;}
 return hi;
}
// Explicit ownership overrides are fixed reservations, including older
// reschedules where a future requested date was saved before manualAt existed.
function manualDate(x){
 if(Object.hasOwn(x,'manualAt'))return Number.isFinite(x.manualAt)&&x.manualAt>0?x.manualAt:null;
 return Number.isFinite(x.rescheduledAt)&&x.requestedAt>x.rescheduledAt+1000?x.requestedAt:null;
}
function reschedule(guildId,id,date,actor,now=Date.now()){
 const item=state(guildId).items.find(x=>x.id===Number(id));
 if(!item||item.status!=='queued')throw Error('Only queued bookings can be rescheduled.');
 const auto=/^auto(?:matic)?$/i.test(String(date).trim());
 const requestedAt=parseDate(date,now);
 if(requestedAt===null)throw Error(DATE_HELP);
 if(!auto&&requestedAt<now)throw Error('Choose a future posting date or type auto.');
 return change(guildId,id,{requestedAt,manualAt:auto?null:requestedAt,rescheduledBy:actor,rescheduledAt:now});
}
function schedule(s,now=Date.now()){
 const remaining=s.items.filter(x=>['queued','posting','review'].includes(x.status));
 const out=[];let last=s.lastPostedAt||0,ping=s.lastPing;
 while(remaining.length){
  const fixed=remaining.filter(x=>manualDate(x)!==null).map(x=>({x,due:manualDate(x)})).sort((a,b)=>a.due-b.due||a.x.id-b.x.id)[0];
  const regular=remaining.filter(x=>x.tier!=='instant'&&manualDate(x)===null);
  const base=Math.max(now,last?last+gap(ping):0);
  const regularTime=regular.length?Math.max(base,Math.min(...regular.map(x=>x.requestedAt))):Infinity;
  const eligible=regular.filter(x=>x.requestedAt<=regularTime).sort((a,b)=>(b.tier==='priority')-(a.tier==='priority')||a.requestedAt-b.requestedAt||a.id-b.id);
  const instants=remaining.filter(x=>x.tier==='instant'&&manualDate(x)===null).map(x=>{
   let due=Math.max(now,x.requestedAt,last);
   if(last&&localDay(due)===localDay(last))due=nextDay(last);
   return {x,due};
  }).sort((a,b)=>a.due-b.due||a.x.id-b.x.id);
  const instant=instants[0];
  const automatic=instant&&instant.due<=regularTime?instant:{x:eligible[0],due:regularTime};
  const chosen=fixed&&fixed.due<=automatic.due?fixed:automatic;
  if(!chosen.x)break;
  out.push({...chosen.x,position:out.length+1,due:chosen.due});
  remaining.splice(remaining.indexOf(chosen.x),1);last=Math.max(now,last,chosen.due);ping=chosen.x.pingType;
 }
 return out;
}
function ticketFor(guildId,buyerId,explicitId=null,currentId=null){
 const eligible=t=>t&&!t.closedAt&&!t.closingAt&&t.type==='marketplace'&&t.userId===buyerId;
 if(explicitId){
  if(!eligible(tickets.get(guildId,explicitId)))throw Error('Select an open marketplace ticket belonging to the buyer.');
  return explicitId;
 }
 if(currentId&&eligible(tickets.get(guildId,currentId)))return currentId;
 const matches=tickets.list(guildId).filter(eligible);
 return matches.length===1?matches[0].channelId:null;
}
function add(guildId,data){
 let item;mutate(guildId,s=>{item={...data,ticketId:ticketFor(guildId,data.buyerId,data.ticketId),id:s.counter++,status:'queued',createdAt:Date.now()};s.items.push(item);return s;});return item;
}
function change(guildId,id,patch){let item;mutate(guildId,s=>{item=s.items.find(x=>x.id===Number(id));if(item)Object.assign(item,patch);return s;});return item;}
function upgrade(guildId,id,tier,actor,now=Date.now()){
 const item=state(guildId).items.find(x=>x.id===Number(id));
 if(!item||item.status!=='queued')throw Error('Only queued sponsorships can be upgraded.');
 if(!['priority','instant'].includes(tier))throw Error('Invalid upgrade.');
 if(item.tier===tier||item.tier==='instant')throw Error('This booking already has this tier or a higher tier.');
 return change(guildId,id,{tier,requestedAt:manualDate(item)??Math.min(item.requestedAt,now),upgradedBy:actor,upgradedAt:now,upgradeHistory:[...(item.upgradeHistory||[]),{from:item.tier||'standard',to:tier,actor,at:now}]});
}
function cancel(guildId,id){const x=state(guildId).items.find(x=>x.id===Number(id));if(!x||x.status!=='queued')return false;change(guildId,id,{status:'cancelled',cancelledAt:Date.now()});return true;}
function recordPanel(guildId,type,channelId,messageId,giveawayChannelId){mutate(guildId,s=>{s.panels={shared:{channelId,messageId}};if(giveawayChannelId)s.giveawayChannelId=giveawayChannelId;return s;});}
function clean(s,max=100){return String(s||'').replace(/[@<>*_~`|]/g,'').slice(0,max);}
function panelPayload(cfg,guildId,type){
 const s=state(guildId),all=schedule(s);
 const blocked=all.some(x=>x.status==='posting'||x.status==='review');
 const box=new ContainerBuilder().setAccentColor(0x6178dc);
 const block=content=>box.addTextDisplayComponents(new TextDisplayBuilder().setContent(content));
 const divider=()=>box.addSeparatorComponents(new SeparatorBuilder());
 box.addMediaGalleryComponents(new MediaGalleryBuilder().addItems([{media:{url:paidBanner()}}]));
 block('## Paid Ads & Sponsored Giveaways\nPromote your community to Astra Customs. View the live schedule and compare posting options below.');
 divider();
 block('### Live queue\n**'+all.length+'** pending · **'+all.filter(x=>x.kind==='ad').length+'** ads · **'+all.filter(x=>x.kind==='giveaway').length+'** giveaways'+(blocked?'\n⚠️ Posting paused for delivery verification.':''));
 if(!all.length)block('No sponsorships are currently waiting. Your booking could be next.');
 else{
  const lines=all.slice(0,10).map(x=>'**#'+x.position+' — '+clean(x.server,70)+'**\n'+(x.kind==='ad'?'Advertisement':'Sponsored giveaway')+' · '+(x.tier||'standard').toUpperCase()+' · '+(x.pingType==='everyone'?'Everyone':x.pingType==='here'?'Here':x.pingType)+'\n'+(x.status==='queued'?(manualDate(x)!==null?'Manual date: <t:':'Estimated: <t:')+Math.floor(x.due/1000)+':F>':'Awaiting ownership review'));
  block(lines.join('\n\n')+(all.length>10?'\n\n-# '+(all.length-10)+' additional bookings.':''));
 }
 divider();
 block('### Posting options\n**Standard** — Regular queue.\n**Priority · 350 Robux** — Skip standard bookings and take the next regular slot.\n**Instant · 499 Robux** — Posts today, or the following available calendar day if today is occupied.');
 divider();
 block('### Scheduling rules\n**One paid ad or sponsored giveaway every 3 days** — regardless of ping type.\nInstant overrides the cooldown and shifts the remaining schedule. Ownership can set a fixed manual date that bypasses cooldowns. Automatic dates are estimates.');
 block('-# To purchase a sponsorship or upgrade, open a Marketplace ticket in the Support Center: <#1497580809752805456>.');
 const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('sponsor_calculator').setLabel('Queue Calculator').setEmoji('🧮').setStyle(ButtonStyle.Primary));
 return withFooter({flags:MessageFlags.IsComponentsV2,components:[box,row],allowedMentions:{parse:[]}},cfg);
}
function estimate(s,pingType,now=Date.now()){
 const id=Math.max(s.counter||1,1+Math.max(0,...s.items.map(x=>x.id)));
 return TIERS.map(t=>{const next={id,requestedAt:now,status:'queued',tier:t.value,pingType};const item=schedule({...s,items:[...s.items,next]},now).find(x=>x.id===id);return{tier:t.value,position:item.position,due:item.due};});
}
function calculatorPayload(guildId,ping='here'){
 const s=state(guildId),cfg=config.getConfig(guildId),results=estimate(s,ping);
 const box=new ContainerBuilder().setAccentColor(0x6178dc);
 const block=content=>box.addTextDisplayComponents(new TextDisplayBuilder().setContent(content));
 box.addMediaGalleryComponents(new MediaGalleryBuilder().addItems([{media:{url:paidBanner()}}]));
 block('## Queue Calculator\nCompare your estimated posting position and date if you purchase now.\n**Ping:** '+(ping==='everyone'?'Everyone':'Here'));
 box.addSeparatorComponents(new SeparatorBuilder());
 for(const r of results){const label=r.tier==='priority'?'Priority · 350 Robux':r.tier==='instant'?'Instant · 499 Robux':'Standard';block('**'+label+'**\nPosition #'+r.position+' · <t:'+Math.floor(r.due/1000)+':F>\n-# <t:'+Math.floor(r.due/1000)+':R>');}
 box.addSeparatorComponents(new SeparatorBuilder());
 block((s.items.some(x=>['review','posting'].includes(x.status))?'⚠️ The queue is paused; dates may change.\n':'')+'-# Estimates use the live shared queue and Chicago calendar days. This does not reserve a slot or charge Robux.');
 const row=new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('sponsor_calculator_ping').setPlaceholder('Select your ping type').addOptions({label:'Here ping',value:'here',default:ping==='here'},{label:'Everyone ping',value:'everyone',default:ping==='everyone'}));
 return withFooter({flags:MessageFlags.IsComponentsV2,components:[box,row],allowedMentions:{parse:[]}},cfg);
}
// Only forget the specific deleted panel, never bookings or a newer replacement
// registered while Discord's request was in flight.
function forgetPanel(guildId,kind,p){
 const current=state(guildId).panels?.[kind];
 if(!current||current.channelId!==p.channelId||current.messageId!==p.messageId)return false;
 mutate(guildId,s=>{delete s.panels[kind];return s;});
 return true;
}
async function refresh(client,guildId){
 const s=state(guildId),cfg=config.getConfig(guildId);
 for(const [kind,p] of Object.entries(s.panels||{})){
  try{
   const ch=await client.channels.fetch(p.channelId);
   if(ch?.guildId!==guildId||!ch.messages?.fetch)continue;
   // Bypass cached messages: Discord may have deleted the panel since last refresh.
   const msg=await ch.messages.fetch({message:p.messageId,force:true});
   if(msg.author.id!==client.user.id)continue;
   await msg.edit(editV2(panelPayload(cfg,guildId,kind),msg,cfg));
  }catch(e){
   // Discord API: 10008 Unknown Message, 10003 Unknown Channel.
   // Missing access, permissions, rate limits and network errors are not deletions.
   if([10008,10003].includes(Number(e?.code))){
    if(forgetPanel(guildId,kind,p))
     console.info('[sponsoredQueue] Removed deleted panel '+p.messageId+'. Use /panel sponsorships to publish a replacement.');
   }else console.warn('[sponsoredQueue] panel refresh:',e.message);
  }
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
function queueNoticePayload(cfg,item,event){
 const {previous:p,current:n}=event;
 const date=v=>v?'<t:'+Math.floor(v/1000)+':F>':'Not previously scheduled';
 const direction=!p?0:Math.sign(p.position-n.position);
 const embed=new EmbedBuilder().setColor(direction>0?0x28a88e:direction<0?0xde6571:0x6178dc)
  .setTitle(p?'Sponsorship Queue Updated':'Sponsorship Booking Confirmed')
  .setDescription((direction>0?'**Moved up in the queue!** ':direction<0?'**Moved down in the queue.** ':'')+'Your '+(item.kind==='giveaway'?'sponsored giveaway':'advertisement')+' position and estimated posting time have been updated by Astra Customs.\n\n**Queue interval:** One paid ad or sponsored giveaway every 3 days, regardless of ping type.\n**Priority:** 350 Robux — next regular slot.\n**Instant:** 499 Robux — today or the next available calendar day.')
  .addFields(
   {name:'Previous position',value:p?'#'+p.position:'New booking',inline:true},
   {name:'New position',value:'#'+n.position,inline:true},
   {name:'Service level',value:n.tier,inline:true},
   {name:'Previous scheduled date',value:date(p?.due)},
   {name:'Current scheduled date (estimated)',value:date(n.due)},
   {name:'Server',value:clean(item.server)+'\n'+item.invite},
   {name:'Booking ID',value:'#'+item.id}
  ).setFooter({text:'Astra Customs | Automated sponsorship updates'}).setTimestamp();
 return withFooter({embeds:[new EmbedBuilder().setImage(paidBanner()),embed],allowedMentions:{parse:[]}},cfg);
}
function reconcileCadence(guildId,now=Date.now()){
 const s=state(guildId);
 if(!s.items.some(x=>x.status==='queued'))return false;
 const migration=s.cadenceVersion!==2;
 const missing=s.items.some(x=>x.status==='queued'&&!x.queueSnapshot);
 if(!migration&&!missing)return false;
 mutate(guildId,v=>{
  const scheduled=schedule(v,now);
  const candidates=migration?scheduled:scheduled.filter(x=>!x.queueSnapshot);
  captureChanges(v,[],candidates);
  v.cadenceVersion=2;
  return v;
 });
 return true;
}
async function notifyPositions(client,guildId){
 if(notifying.has(guildId))return;notifying.add(guildId);
 try{
 const cfg=config.getConfig(guildId);
 // Reconcile stored estimates once after the new cadence is deployed.
 // Do not generate recurring notices from ordinary clock drift.
 reconcileCadence(guildId);
 for(const entry of state(guildId).items){
  for(const event of [...(entry.queueNotices||[])]){
   const current=state(guildId).items.find(x=>x.id===entry.id);
   const pending=current?.queueNotices?.find(x=>x.id===event.id);
   if(!pending)continue;
   const saveEvent=patch=>mutate(guildId,s=>{const e=s.items.find(x=>x.id===entry.id)?.queueNotices?.find(x=>x.id===event.id);if(e)Object.assign(e,patch);return s;});
   const due=at=>!at||Date.now()-at>=6*3600000;
   if(!pending.dmSent&&due(pending.attemptAt)){
    saveEvent({attemptAt:Date.now()});
    try{const user=await client.users.fetch(entry.buyerId);await user.send(asV2(queueNoticePayload(cfg,entry,event),cfg));saveEvent({dmSent:true});}
    catch(e){console.warn('[sponsoredQueue] Buyer DM unavailable for #'+entry.id+': '+e.message);}
   }
   if(!pending.ticketSent&&due(pending.ticketAttemptAt)){
    const id=entry.ticketId||ticketFor(guildId,entry.buyerId);
    const record=id?tickets.get(guildId,id):null;
    if(!record||record.closedAt||record.closingAt||record.userId!==entry.buyerId||record.type!=='marketplace')saveEvent({ticketSent:true});
    else{
     saveEvent({ticketAttemptAt:Date.now()});
     try{
      const channel=await client.channels.fetch(id);
      if(channel?.guildId!==guildId||!channel.send||channel.parentId!==require('./specialTickets').CATEGORY_ID)throw Error('Invalid marketplace ticket destination');
      const latest=tickets.get(guildId,id);
      if(!latest||latest.closedAt||latest.closingAt||latest.userId!==entry.buyerId||latest.type!=='marketplace')throw Error('Ticket is no longer open');
      await channel.send(asV2({...queueNoticePayload(cfg,entry,event),content:'<@'+entry.buyerId+'>',allowedMentions:{parse:[],users:[entry.buyerId]}},cfg));
      saveEvent({ticketSent:true});
     }catch(e){console.warn('[sponsoredQueue] Ticket update unavailable for #'+entry.id+': '+e.message);}
    }
   }
   const done=state(guildId).items.find(x=>x.id===entry.id)?.queueNotices?.find(x=>x.id===event.id);
   if(done?.dmSent&&done?.ticketSent)mutate(guildId,s=>{const x=s.items.find(y=>y.id===entry.id);if(x)x.queueNotices=x.queueNotices.filter(e=>e.id!==event.id);return s;});

  }
 }
 for(const x of state(guildId).items.filter(x=>['posted','cancelled','review'].includes(x.status))){
  await notify(client,guildId,x,x.status==='posted'?'Your Astra Customs sponsorship #'+x.id+' has been posted: '+x.url:x.status==='cancelled'?'Your Astra Customs sponsorship #'+x.id+' was removed from the queue. Contact ownership with questions.':'Your Astra Customs sponsorship #'+x.id+' is awaiting delivery verification. Ownership will review it before continuing.','status:'+x.status);
 }
 }finally{notifying.delete(guildId);}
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
 reconcileCadence(guildId);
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
   const current=schedule(state(guildId))[0];
   if(canPost&&current?.id===x.id&&current.due<=Date.now()&&state(guildId).items.find(y=>y.id===x.id)?.status==='queued'&&!state(guildId).items.some(y=>['review','posting'].includes(y.status))){
    change(guildId,x.id,{status:'posting',attemptAt:Date.now()});
    // Confirm the posting marker before contacting Discord, so a host reset
    // cannot silently restore a queued booking that was already delivered.
    try{await store.flushStore(NAME);}catch(e){
     change(guildId,x.id,{status:'queued',error:'Cloud confirmation pending; publication deferred.'});
     console.warn('[sponsoredQueue] Publication deferred until database sync:',e.message);return;
    }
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
      await store.flushStore('giveaways');await store.flushStore(NAME);
      payload={...pingFor(x),embeds:[command.buildEmbed(cfg,giveaway)],components:[command.buildRow(giveaway)]};
     }
     const sent=await channel.send(asV2(payload,cfg));
     // Record successful delivery before ancillary giveaway bookkeeping.
     markPosted(guildId,x.id,sent);
     if(giveaway)giveaways.attachMessage(guildId,giveaway.id,sent.id,sent.channelId);
     if(giveaway)await store.flushStore('giveaways');
     await store.flushStore(NAME);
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
module.exports={state,schedule,gap,reconcileCadence,manualDate,reschedule,persist,DATE_HELP,estimate,calculatorPayload,ticketFor,upgrade,captureChanges,queueNoticePayload,TIERS,localDay,nextDay,paidBanner,parseDate,add,change,cancel,markPosted,recordPanel,panelPayload,refresh,notifyPositions,tickGuild,start};
