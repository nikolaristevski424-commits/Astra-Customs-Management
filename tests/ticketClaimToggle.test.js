const test=require('node:test');
const assert=require('node:assert/strict');
const {buttons}=require('../utils/ticketCards');
const progress=require('../utils/orderProgress');
const assignments=require('../utils/ticketAssignments');
const tickets=require('../utils/tickets');
const opener='123456789012345678',reviewer='123456789012345679',other='123456789012345680',channelId='123456789012345681';
function interaction(guildId,userId,role='reviewer'){
 return {guildId,channelId,guild:{ownerId:'owner'},user:{id:userId},member:{permissions:{has:()=>false},roles:{cache:new Map([[role,{}]])}}};
}
function checkButton(row,claimed){
 const button=row.toJSON().components[0];
 assert.equal(button.custom_id,'ticket_'+(claimed?'unclaim':'claim')+'_'+channelId);
 assert.equal(!!button.disabled,false);
 assert.equal(button.label,claimed?'Unclaim':'Claim Ticket');
}
test('ticket card toggles between enabled claim and enabled unclaim and retains force unclaim',()=>{
 checkButton(buttons(channelId),false);
 checkButton(buttons(channelId,{claimedBy:reviewer}),true);
 assert.ok(buttons(channelId,{claimedBy:reviewer}).toJSON().components.some(c=>c.custom_id==='ticket_force_unclaim_'+channelId));
 const order={id:1,status:'Paid',ticketChannelId:channelId,designerId:reviewer};
 assert.equal(progress.controls(order)[1].toJSON().components[0].custom_id,'ticket_unclaim_'+channelId);
 assert.equal(progress.controls({...order,designerId:null})[1].toJSON().components[0].custom_id,'ticket_claim_'+channelId);
});
test('only current assignee can self-unclaim and stale clicks cannot steal an assignment',()=>{
 const guildId='claim-toggle-test',cfg={};
 tickets.create(guildId,channelId,{type:'marketplace',userId:opener,staffRoleIds:['reviewer']});
 assert.throws(()=>assignments.change(interaction(guildId,opener),cfg,channelId,'claim'),/customers/);
 const claimed=assignments.change(interaction(guildId,reviewer),cfg,channelId,'claim');
 assert.equal(claimed.ticket.claimedBy,reviewer);
 assert.throws(()=>assignments.change(interaction(guildId,other),cfg,channelId,'claim'),/already claimed/);
 assert.throws(()=>assignments.change(interaction(guildId,other),cfg,channelId,'unclaim'),/Only the assigned reviewer/);
 const released=assignments.change(interaction(guildId,reviewer),cfg,channelId,'unclaim');
 assert.equal(released.ticket.claimedBy,null);
 assert.equal(released.ticket.previousAssignee,reviewer);
 assert.equal(assignments.change(interaction(guildId,other),cfg,channelId,'claim').ticket.claimedBy,other);
 assert.throws(()=>assignments.change(interaction(guildId,reviewer),cfg,channelId,'unclaim'),/Only the assigned reviewer/);
 tickets.update(guildId,channelId,{closingAt:Date.now()});
 assert.throws(()=>assignments.change(interaction(guildId,other),cfg,channelId,'unclaim'),/no longer active/);
});
