const {SlashCommandBuilder}=require('discord.js');
const feedback=require('../utils/feedback');
module.exports={data:new SlashCommandBuilder().setName('suggest-refresh').setDescription('Update the original suggestion card in this thread'),execute:feedback.refresh};
