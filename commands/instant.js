const {SlashCommandBuilder}=require('discord.js');
const upgrade=require('../utils/sponsorshipUpgrade');
module.exports={
 data:new SlashCommandBuilder().setName('instant').setDescription('Manage instant sponsorship posting.')
  .addSubcommand(s=>upgrade.option(s.setName('post').setDescription('Upgrade a queued sponsorship to Instant (499 Robux).'))),
 autocomplete:i=>upgrade.autocomplete(i,'instant'),
 execute:i=>upgrade.execute(i,'instant')
};
