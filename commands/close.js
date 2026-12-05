const {MessageFlags,SlashCommandBuilder} = require('discord.js');
const config=require('../utils/config');
const tickets=require('../utils/tickets');
const perms=require('../utils/permissions');
const orderClosure=require('../utils/orderClosure');
const {closeTicket}=require('../utils/ticketClosing');
function canClose(member,cfg,ticket,interaction){
 if(orderClosure.isOrder(ticket))return orderClosure.canCloseOrder(interaction);
 return Boolean(member) && (perms.isTicketStaff(member,cfg)||perms.isManager(member,cfg)||(ticket?.type==='support'&&require('../utils/specialTickets').isSupportReviewer(member)));
}
module.exports={
  canClose,
  data:new SlashCommandBuilder().setName('close')
    .setDescription('Close this ticket now and archive its transcript (staff only)'),
  async execute(interaction){
    const cfg=config.getConfig(interaction.guildId);
    const ticket=await tickets.getOrRecover(interaction.guildId,interaction.channelId,interaction.client,cfg,interaction.channel);
    if(!ticket||ticket.closedAt) return interaction.reply({content:'This is not an open, tracked ticket.',flags:MessageFlags.Ephemeral});
    if(orderClosure.isOrder(ticket)&&!orderClosure.canCloseOrder(interaction))return interaction.reply({content:orderClosure.DENIED,flags:MessageFlags.Ephemeral});
    if(!canClose(interaction.member,cfg,ticket,interaction))
      return interaction.reply({content:'Only ticket staff or managers can instantly close tickets. Customers may use /close-request.',flags:MessageFlags.Ephemeral});
    if(ticket.closingAt)return interaction.reply({content:'This ticket is already closing.',flags:MessageFlags.Ephemeral});
    await interaction.deferReply({flags:MessageFlags.Ephemeral});
    const success=await closeTicket(interaction.client,interaction.guildId,cfg,interaction.channelId,interaction.user.id);
    try{await interaction.editReply(success?'Ticket closed. A transcript was prepared and archived where configured.':'The ticket could not be closed. Check the bot permissions and logs.');}
    catch(error){console.warn('[close] Could not update acknowledgement after channel close:',error.message);}
  }
};
