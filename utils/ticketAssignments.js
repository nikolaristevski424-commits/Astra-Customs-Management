const tickets=require('./tickets');
const orders=require('./orders');
const progress=require('./orderProgress');
const transfer=require('./ticketTransfer');
const special=require('./specialTickets');
const perms=require('./permissions');
const {isOwner}=require('./ownership');

function change(i,cfg,channelId,action){
 if(i.channelId!==channelId)throw Error('Use this control inside its own ticket.');
 const ticket=tickets.get(i.guildId,channelId);
 if(!ticket||ticket.closedAt||ticket.closingAt)throw Error('This ticket is no longer active.');
 if(i.user.id===ticket.userId)throw Error('Ticket customers cannot claim or unclaim their own ticket.');
 const order=ticket.orderId?orders.findOrder(i.guildId,ticket.orderId):null;
 if(ticket.orderId&&!order)throw Error('Linked order not found; no assignment was changed.');
 const assignee=order?.designerId||ticket.claimedBy;
 if(action==='claim'){
  const role=(ticket.staffRoleIds||[]).some(id=>i.member.roles?.cache?.has(id));
  if(!isOwner(i)&&!perms.isManager(i.member,cfg)&&!role&&!(ticket.type==='support'&&special.isSupportReviewer(i.member))&&
     !((ticket.type==='support'||ticket.type==='order')&&(perms.isTicketStaff(i.member,cfg)||perms.isStaff(i.member,cfg))))
   throw Error('Only authorized reviewers or designers can claim this ticket.');
  if(assignee)throw Error('This ticket is already claimed.');
 }else if(action==='unclaim'){
  if(!assignee)throw Error('This ticket is already unclaimed.');
  if(assignee!==i.user.id||(ticket.claimedBy&&ticket.claimedBy!==i.user.id))
   throw Error('Only the assigned reviewer can unclaim this ticket. Management can use Force Unclaim.');
 }else throw Error('Unknown assignment action.');
 const next=action==='claim'?i.user.id:null;
 // Recheck and persist synchronously; a stale button cannot overwrite a new claimant.
 const updated=tickets.update(i.guildId,channelId,{claimedBy:next,claimedAt:next?Date.now():null,...(!next?{unclaimedBy:i.user.id,unclaimedAt:Date.now(),previousAssignee:assignee}:{})});
 const updatedOrder=order?orders.updateOrder(i.guildId,order.id,{designerId:next}):null;
 return {ticket:updated,order:updatedOrder};
}
async function refresh(i,cfg,result){
 if(result.order){await progress.refresh(i.client,i.guildId,cfg,result.order);return true;}
 return transfer.refreshCard(i.channel,{...result.ticket,guildId:i.guildId},cfg,i.client.user.id);
}
module.exports={change,refresh};
