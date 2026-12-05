const {ChannelType,OverwriteType,PermissionsBitField}=require('discord.js');
const store=require('./store');
const STORE='ticketOverflowCategories';
const locks=new Map();
const CAP=50;
function registered(guildId,baseId){
 if(!guildId||!baseId)return [];
 const data=store.get(STORE,guildId,{});
 return Array.isArray(data[baseId])?data[baseId]:[];
}
function matchesParent(guildId,baseId,parentId){
 return !!baseId&&!!parentId&&(String(baseId)===String(parentId)||registered(guildId,baseId).includes(String(parentId)));
}
function isCategory(c,guildId){return c?.type===ChannelType.GuildCategory&&String(c.guildId||c.guild?.id)===String(guildId);}
function friendly(error){
 if(error?.code==='ASTRA_CAPACITY'||error?.code==='ASTRA_CATEGORY')return error.message;
 if(Number(error?.code)===30013)return 'Discord’s server channel limit has been reached. Please contact management to free up channel space.';
 if(Number(error?.code)===50013)return 'The bot lacks permission to create or manage ticket channels. Please contact management.';
 return 'Could not create the ticket channel. Please contact management to check channel capacity and bot permissions.';
}
function problem(code,message){return Object.assign(Error(message),{code});}
async function withParent(guild,baseId,operation){
 const key=guild.id;
 const prior=locks.get(key)||Promise.resolve();
 const next=prior.catch(()=>{}).then(async()=>{
  if(!baseId)throw problem('ASTRA_CATEGORY','The ticket category is not configured. Please contact management.');
  // Fetch current guild channels, not potentially stale category children.
  const all=await guild.channels.fetch();
  const base=all.get(baseId);
  if(!isCategory(base,guild.id))throw problem('ASTRA_CATEGORY','The configured ticket category is missing or inaccessible. Please contact management.');
  const candidates=[base,...registered(guild.id,baseId).map(id=>all.get(id)).filter(c=>isCategory(c,guild.id))];
  const counts=new Map();
  for(const c of all.values())if(c?.parentId)counts.set(c.parentId,(counts.get(c.parentId)||0)+1);
  let parent=candidates.find(c=>(counts.get(c.id)||0)<CAP);
  if(!parent){
   const categoryCount=[...all.values()].filter(c=>c?.type===ChannelType.GuildCategory).length;
   if(categoryCount>=50||all.size>=499)throw problem('ASTRA_CAPACITY','Discord’s category or server channel limit has been reached. Please contact management.');
   const botId=guild.client?.user?.id;
   if(!botId)throw problem('ASTRA_CATEGORY','Could not verify the bot identity to safely create a private overflow category.');
   const F=PermissionsBitField.Flags;
   parent=await guild.channels.create({name:(base.name.slice(0,75)+' • overflow '+(registered(guild.id,baseId).length+1)).slice(0,100),type:ChannelType.GuildCategory,
    permissionOverwrites:[{id:guild.roles.everyone.id,type:OverwriteType.Role,deny:[F.ViewChannel]},{id:botId,type:OverwriteType.Member,allow:[F.ViewChannel,F.ManageChannels,F.ReadMessageHistory]}],
    reason:'Astra ticket capacity: overflow for '+baseId});
   store.update(STORE,guild.id,{},s=>{s[baseId]=[...new Set([...(s[baseId]||[]),String(parent.id)])];return s;});
   // Persist the parent mapping before opening a customer channel. Local
   // storage is retained on cloud failure; do not open an untracked channel.
  }
  if(parent.id!==base.id)await store.flushStore(STORE);
  return operation(parent.id);
 });
 locks.set(key,next);
 try{return await next;}finally{if(locks.get(key)===next)locks.delete(key);}
}
async function create(guild,baseId,options){
 // Always carry forward explicit private channel overwrites; never inherit
 // category permissions or create a fallback public channel.
 if(!Array.isArray(options.permissionOverwrites)||!options.permissionOverwrites.length)throw Error('Private channel overwrites required');
 return withParent(guild,baseId,parent=>guild.channels.create({...options,parent}));
}
module.exports={CAP,STORE,registered,matchesParent,withParent,create,friendly};
