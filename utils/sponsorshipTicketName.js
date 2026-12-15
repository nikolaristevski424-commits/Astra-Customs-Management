const {ChannelType}=require('discord.js');
const tickets=require('./tickets');
function slug(value){
 return String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function priceLabel(price){
 if(!Number.isSafeInteger(price)||price<1)return '';
 // Compact only when the decimal represents the exact amount.
 return price>=1000&&price%1000===0?String(price/1000)+'k-robux':price+'-robux';
}
function ticketName(item,openerName){
 const ping=({everyone:'e-ping',here:'h-ping',role:'role-ping',none:'no-ping'})[item.pingType]||'no-ping';
 const amount=priceLabel(item.price);
 const opener=slug(openerName)||'customer';
 return [ping,amount,opener].filter(Boolean).join('-').slice(0,100).replace(/-+$/,'');
}
function eligible(guildId,item){
 const record=tickets.get(guildId,item.ticketId);
 return !!record&&!record.closedAt&&!record.closingAt&&record.type==='marketplace'&&record.userId===item.buyerId;
}
// Best effort only: a Discord rename failure must never discard or duplicate
// an already recorded sponsorship. Never rename arbitrary channels.
async function renameTicket(client,guildId,item){
 if(!item.ticketId)return '';
 if(!eligible(guildId,item))return ' Ticket rename skipped: no matching open marketplace ticket.';
 try{
  const opener=await client.users.fetch(item.buyerId);
  if(opener?.id!==item.buyerId||!slug(opener.username))return ' Ticket rename skipped: opener username unavailable. Booking remains saved.';
  const name=ticketName(item,opener.username);
  const channel=await client.channels.fetch(item.ticketId);
  if(channel?.guildId!==guildId||channel.type!==ChannelType.GuildText||!eligible(guildId,item))return ' Ticket rename skipped: channel is no longer an eligible marketplace ticket.';
  if(channel.name!==name){
   const updated=await channel.setName(name,'Astra sponsorship booking #'+item.id);
   if(updated?.name!==name)return ' Ticket rename was not confirmed; booking remains saved.';
  }
  return ' Ticket name: '+name+'.';
 }catch{
  return ' Ticket could not be renamed (check Manage Channels permission or Discord rate limits). Booking remains saved.';
 }
}
module.exports={ticketName,renameTicket,priceLabel};
