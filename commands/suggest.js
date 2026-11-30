const {SlashCommandBuilder}=require('discord.js');
const feedback=require('../utils/feedback');
module.exports={data:feedback.options(new SlashCommandBuilder().setName('suggest').setDescription('Suggest an improvement to Astra Customs')),execute:i=>feedback.submit(i,'general')};
