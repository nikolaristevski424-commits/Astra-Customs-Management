const {ChannelType,ActionRowBuilder,ButtonBuilder,ButtonStyle,MediaGalleryBuilder}=require('discord.js');
const perms=require('./permissions');
const {isOwner}=require('./ownership');
const {makeCard,COLORS,safe}=require('./visualSystem');
const bundles=require('./bundles'),packages=require('./packages');
const store=require('./store');
const {collectAttachmentFiles}=require('./respond');
const {withFooter}=require('./footerBranding');
const REVIEW_CHANNEL='1565123660514336860';
const DESIGNER_ROLE='1566227474688381088';
const CATEGORIES=Object.freeze({
 uniform:{name:'Uniforms',id:'1543048269238763672'},
 livery:{name:'Liveries',id:'1543048294635143168'},
 graphics:{name:'Graphics',id:'1543048658088497192'},
 photography:{name:'Photography',id:'1543048612957659226'},
 discord:{name:'Discord',id:'1543048826992992276'},
 els:{name:'ELS',id:'1546502128544129085'}
});
const choices=Object.entries(CATEGORIES).map(([value,c])=>({name:c.name,value}));
function canCreate(i,cfg){return isOwner(i)||perms.isStaff(i.member,cfg)||!!i.member?.roles?.cache?.has(DESIGNER_ROLE);}
function infer(value){
 const s=String(value||'').toLowerCase();
 const matches=Object.entries({uniform:/uniform|clothing/,livery:/liver(?:y|ies)/,graphics:/graphic|logo|banner/,photography:/photograph|photo/,discord:/discord|bot code/,els:/\bels\b|emergency light/}).filter(([,r])=>r.test(s));
 return matches.length===1?matches[0][0]:null;
}
function category(record){return CATEGORIES[record.category]?record.category:infer(record.bundleType||record.name);}
async function destination(client,guildId,id){
 const ch=await client.channels.fetch(id);
 if(ch?.guildId!==guildId||![ChannelType.GuildText,ChannelType.GuildAnnouncement,ChannelType.GuildForum,ChannelType.GuildMedia].includes(ch.type)||!ch.threads?.create)throw Error('Configured thread destination <#'+id+'> is unavailable or unsupported.');
 return ch;
}
async function strictThread(channel,name,payload){
 const title=String(name).replace(/[\r\n]/g,' ').slice(0,100);
 payload=withFooter(payload);const files=collectAttachmentFiles(payload.components||[]);if(files.length)payload={...payload,files};
 if([ChannelType.GuildForum,ChannelType.GuildMedia].includes(channel.type)){
  const tags=(channel.availableTags||[]).filter(t=>!t.moderated);
  const required=channel.flags?.has?.(16);
  if(required&&!tags.length)throw Error('Forum requires a tag but no usable tag exists.');
  const match=tags.find(t=>title.toLowerCase().includes(t.name.toLowerCase()));
  const thread=await channel.threads.create({name:title,message:payload,...(required?{appliedTags:[(match||tags[0]).id]}:{})});
  return {id:thread.id,channelId:thread.id,messageId:thread.id,url:thread.url};
 }
 const thread=await channel.threads.create({name:title,type:ChannelType.PublicThread,autoArchiveDuration:1440});
 const msg=await thread.send(payload);
 return {id:thread.id,channelId:thread.id,messageId:msg.id,url:msg.url};
}
function listing(cfg,kind,r,cat){
 const bundle=kind==='bundle';
 const card=makeCard(cfg,{title:safe(bundle?r.bundleType:r.name,100),subtitle:CATEGORIES[cat].name.toUpperCase()+'  ·  APPROVED '+kind.toUpperCase(),
 bannerKey:'bundle',accentColor:COLORS.teal,intro:'**Price:** R$'+(bundle?r.totalAfterTax:r.price)+'\n**Designer:** <@'+(bundle?r.designerId:r.createdBy)+'>',
 // Bundle notes may contain internal information; do not publish them.
 details:bundle?[]:[safe(r.description,1400)],note:'Catalog '+kind+' #'+r.id+' · Open an order or support ticket to purchase.'});
 if(!bundle&&r.images?.length){const urls=r.images.filter(url=>/^https:\/\//i.test(url)).slice(0,5);if(urls.length){const box=card.components[0];const raw=box.toJSON();raw.components.splice(-1,0,new MediaGalleryBuilder().addItems(urls.map(url=>({media:{url}}))).toJSON());card.components[0]=new (require('discord.js').ContainerBuilder)(raw);}}
 return card;
}
const locks=new Set();
async function approve(i,cfg,kind,id){
 const db=kind==='bundle'?bundles:packages,pending=kind==='bundle'?'Pending':'pending',approved=kind==='bundle'?'Approved':'approved';
 const key=i.guildId+':'+kind+':'+id;
 if(locks.has(key))throw Error('This approval is already processing.');
 locks.add(key);
 try{
  const r=db.find(i.guildId,id);
  if(!r||r.status!==pending)throw Error('This request is no longer pending.');
  if(r.publishState==='publishing'||r.publishState==='review')throw Error('Publication requires verification; check the catalog before retrying.');
  const cat=category(r);
  if(!cat)throw Error('Choose a category first with /'+kind+' category.');
  const ch=await destination(i.client,i.guildId,CATEGORIES[cat].id);
  const latest=db.find(i.guildId,id);
  if(latest?.status!==pending||latest.publishState||category(latest)!==cat)throw Error('Review changed while checking its destination. Retry.');
  db.updateStatus(i.guildId,id,pending,{category:cat,publishState:'publishing'});
  try{await store.flushStore(kind==='bundle'?'bundles':'packages');}catch(e){db.updateStatus(i.guildId,id,pending,{publishState:null});throw Error('Database save pending; retry after sync.');}
  let post;
  try{post=await strictThread(ch,(kind==='bundle'?r.bundleType:r.name)+' · #'+r.id,listing(cfg,kind,r,cat));}
  catch(e){db.updateStatus(i.guildId,id,pending,{publishState:'review',publishError:String(e.message).slice(0,300)});throw Error('Catalog publication could not be confirmed. Check destination before retrying: '+e.message);}
  const updated=db.updateStatus(i.guildId,id,approved,{category:cat,publishState:'published',catalogThreadId:post.id,catalogMessageId:post.messageId,decidedBy:i.user.id,decidedAt:Date.now()});
  try{await store.flushStore(kind==='bundle'?'bundles':'packages');}catch(e){console.warn('[catalog] Approval saved locally; cloud sync pending:',e.message);}
  return updated;
 }finally{locks.delete(key);}
}
module.exports={REVIEW_CHANNEL,DESIGNER_ROLE,CATEGORIES,choices,canCreate,infer,category,destination,strictThread,listing,approve};
