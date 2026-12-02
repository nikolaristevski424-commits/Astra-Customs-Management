const {SlashCommandBuilder,ChannelType,MessageFlags,TextDisplayBuilder}=require('discord.js');
const config=require('../utils/config'),feedback=require('../utils/feedback');
const partnership=require('../utils/designerPartnership');
const REVIEW_CHANNEL_ID='1577099135058710610';
const {makeCard,COLORS,safe}=require('../utils/visualSystem');
const {DESIGNER_ROLE}=require('../utils/catalogRouting');
function reviewCard(cfg,r){
 const card=makeCard(cfg,{title:'Astra Customs Designer Review',subtitle:'REVIEW #'+r.id,bannerKey:'designer-review',accentColor:COLORS.blue,intro:'**Reviewed by** <@'+r.userId+'>\n**Designer:** <@'+r.designerId+'>\n**Product:** '+safe(r.product,100)+'\n**Rating:** '+('★'.repeat(r.rating)+'☆'.repeat(5-r.rating))+' ('+r.rating+'/5)',details:['**Additional comments**\n'+safe(r.comments||'No additional comments.',1400)],note:'Customer-submitted review · Astra Customs'});
 return card;
}
module.exports={reviewCard,REVIEW_CHANNEL_ID,data:new SlashCommandBuilder().setName('designer').setDescription('Review designers or announce designer partnerships')
 .addSubcommand(s=>s.setName('review').setDescription('Leave feedback for a designer').addUserOption(o=>o.setName('designer').setDescription('Designer who completed your work').setRequired(true)).addStringOption(o=>o.setName('product').setDescription('Product or service reviewed').setRequired(true).setMaxLength(100)).addIntegerOption(o=>o.setName('rating').setDescription('Rating from 1 to 5 stars').setRequired(true).setMinValue(1).setMaxValue(5)).addStringOption(o=>o.setName('comments').setDescription('Your feedback').setMaxLength(1400)))
 .addSubcommand(partnership.options),
 async execute(i){
  const cfg=config.getConfig(i.guildId);
  if(i.options.getSubcommand?.()==='partnership')return partnership.execute(i,cfg);
  const designer=i.options.getUser('designer',true);
  if(designer.bot||designer.id===i.user.id)return i.reply({content:'Select another human designer.',flags:64});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  const member=await i.guild.members.fetch(designer.id).catch(()=>null);
  if(!member?.roles?.cache?.has(DESIGNER_ROLE))return i.editReply('Select a current Design Team member.');
  const channelId=REVIEW_CHANNEL_ID;
  const ch=await i.client.channels.fetch(channelId).catch(()=>null);
  if(ch?.guildId!==i.guildId||!ch.send||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(ch.type))return i.editReply('The designer review channel is unavailable.');
  const rating=i.options.getInteger('rating',true),product=i.options.getString('product',true),comments=i.options.getString('comments')||'';
  if(!Number.isInteger(rating)||rating<1||rating>5)return i.editReply('Choose 1–5 stars.');
  if(feedback.state(i.guildId).items.some(r=>r.kind==='designer-review'&&r.userId===i.user.id&&r.designerId===designer.id&&r.product.toLowerCase()===product.toLowerCase()&&r.status!=='Submission failed'&&Date.now()-r.createdAt<86400000))return i.editReply('You already reviewed this designer for this product in the last 24 hours.');
  const r=feedback.create(i.guildId,{kind:'designer-review',userId:i.user.id,designerId:designer.id,rating,product,comments,status:'Publishing'});
  try{
   const payload=reviewCard(cfg,r);
   payload.components.unshift(new TextDisplayBuilder().setContent('<@'+designer.id+'>'));
   payload.allowedMentions={parse:[],users:[designer.id],roles:[],repliedUser:false};
   const msg=await ch.send(payload);
   feedback.update(i.guildId,r.id,{status:'Published',messageId:msg.id,channelId:ch.id});
   return i.editReply('Your review has been posted in <#'+ch.id+'>.');
  }catch(e){feedback.update(i.guildId,r.id,{status:'Submission failed'});return i.editReply('Review saved but could not be published: '+e.message);}
 }
};
