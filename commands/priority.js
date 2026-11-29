const {SlashCommandBuilder}=require('discord.js');
const upgrade=require('../utils/sponsorshipUpgrade');
module.exports={
 data:upgrade.option(new SlashCommandBuilder().setName('priority').setDescription('Upgrade a paid sponsorship to Priority (350 Robux).')),
 autocomplete:i=>upgrade.autocomplete(i,'priority'),
 execute:i=>upgrade.execute(i,'priority')
};
