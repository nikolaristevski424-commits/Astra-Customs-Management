const {SlashCommandBuilder}=require('discord.js');
const config=require('../utils/config');
const {makeCard,COLORS}=require('../utils/visualSystem');
module.exports={
  data:new SlashCommandBuilder().setName('ping').setDescription('Check Astra Customs bot response and Discord gateway latency.'),
  async execute(interaction){
    const latency=Date.now()-(interaction.createdTimestamp||Date.now());
    const ws=Math.round(interaction.client?.ws?.ping??-1);
    return interaction.reply(makeCard(config.getConfig(interaction.guildId),{
      title:'Connection Check',subtitle:'BOT  /  LIVE STATUS',bannerKey:'dashboard',
      intro:'**Status**  Online and responding to commands.',
      details:[
        '**Response delay**  '+Math.max(0,latency)+' ms (approximate)',
        '**Discord gateway**  '+(ws>=0?ws+' ms':'Measuring...'),
        '**Connected servers**  '+(interaction.client.guilds?.cache?.size??'Unknown')
      ],
      note:'For database and purchase monitoring, authorized staff can use /health.',
      accentColor:COLORS.teal
    }));
  }
};
