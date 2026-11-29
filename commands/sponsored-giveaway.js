const {SlashCommandBuilder,MessageFlags}=require('discord.js');
const {isOwner}=require('../utils/ownership');
const paid=require('./paid');
module.exports={
 data:paid.giveawayOptions(new SlashCommandBuilder(),'sponsored-giveaway'),
 async execute(i){
  if(!isOwner(i))return i.reply({content:'Only Astra Customs ownership may manage paid sponsorships.',flags:MessageFlags.Ephemeral});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  return paid.executeBooking(i,'giveaway');
 }
};
