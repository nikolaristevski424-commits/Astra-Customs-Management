const coc=require('./chainOfCommand');
const EXECUTIVE_PLUS=Object.freeze([...coc.ids('executive'),...coc.ids('ownership')]);
const DENIED='Only Executive Team or Ownership may close order tickets. Please ask an executive to review your order.';
const NO_AUTO='Order tickets cannot be closed through a timed request. An executive or owner must explicitly close the order.';
function isOrder(ticket){return !!ticket&&(ticket.type==='order'||ticket.orderId!=null);}
function canCloseOrder(i){
 return !!i?.member&&!!i.user?.id&&(i.guild?.ownerId===i.user.id||coc.has(i.member,EXECUTIVE_PLUS));
}
// Shared destructive-operation guard. Never trust cached interaction roles or
// the synthetic automatic-timeout actor. Fail closed if membership is unknown.
async function verifyActor(client,guildId,actorId){
 if(!/^\d{17,22}$/.test(String(actorId||'')))return false;
 try{
  const guild=client.guilds?.cache?.get(guildId)||await client.guilds?.fetch(guildId);
  if(!guild||guild.id!==guildId)return false;
  const member=await guild.members.fetch({user:actorId,force:true});
  return canCloseOrder({guild,member,user:{id:actorId}});
 }catch(e){return false;}
}
module.exports={EXECUTIVE_PLUS,DENIED,NO_AUTO,isOrder,canCloseOrder,verifyActor};
