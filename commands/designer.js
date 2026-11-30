const {SlashCommandBuilder,ChannelType,MessageFlags}=require('discord.js');
const config=require('../utils/config'),store=require('../utils/store'),feedback=require('../utils/feedback');
const {makeCard,COLORS,safe}=require('../utils/visualSystem');
const {DESIGNER_ROLE}=require('../utils/catalogRouting');
function reviewCard(cfg,r){
 const card=makeCard(cfg,{title:'Astra Customs Designer Review',subtitle:'REVIEW #'+r.id,bannerKey:'designer-review',accentColor:COLORS.blue,intro:'**Reviewed by** <@'+r.userId+'>\n**Designer:** <@'+r.designerId+'>\n**Product:** '+safe(r.product,100)+'\n**Rating:** '+('★'.repeat(r.rating)+'☆'.repeat(5-r.rating))+' ('+r.rating+'/5)',details:['**Additional comments**\n'+safe(r.comments||'No additional comments.',1400)],note:'Customer-submitted review · Astra Customs'});
 return card;
}
module.exports={reviewCard,data:new SlashCommandBuilder().setName('designer').setDescription('Review an Astra Customs designer')
 .addSubcommand(s=>s.setName('review').setDescription('Leave feedback for a designer').addUserOption(o=>o.setName('designer').setDescription('Designer who completed your work').setRequired(true)).addStringOption(o=>o.setName('product').setDescription('Product or service reviewed').setRequired(true).setMaxLength(100)).addIntegerOption(o=>o.setName('rating').setDescription('Rating from 1 to 5 stars').setRequired(true).setMinValue(1).setMaxValue(5)).addStringOption(o=>o.setName('comments').setDescription('Your feedback').setMaxLength(1400)))
 .addSubcommand(s=>s.setName('review-channel').setDescription('Set the public designer review channel').addChannelOption(o=>o.setName('channel').setDescription('Designer review text channel').addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement).setRequired(true))),
 async execute(i){
  const cfg=config.getConfig(i.guildId);
  if(i.options.getSubcommand()==='review-channel'){
   if(!feedback.canManage(i,cfg))return i.reply({content:'Only management can set the review channel.',flags:64});
   const ch=i.options.getChannel('channel',true);
   if(ch.guildId!==i.guildId)return i.reply({content:'Choose a channel in this server.',flags:64});
   store.update(feedback.NAME,i.guildId,{counter:1,items:[]},s=>{s.reviewChannelId=ch.id;return s;});
   return i.reply({content:'Designer reviews will be sent to <#'+ch.id+'>.',flags:64});
  }
  const designer=i.options.getUser('designer',true);
  if(designer.bot||designer.id===i.user.id)return i.reply({content:'Select another human designer.',flags:64});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  const member=await i.guild.members.fetch(designer.id).catch(()=>null);
  if(!member?.roles?.cache?.has(DESIGNER_ROLE))return i.editReply('Select a current Design Team member.');
  const channelId=feedback.state(i.guildId).reviewChannelId||process.env.DESIGNER_REVIEW_CHANNEL_ID;
  if(!channelId)return i.editReply('Management must first set the destination using /designer review-channel.');
  const ch=await i.client.channels.fetch(channelId).catch(()=>null);
  if(ch?.guildId!==i.guildId||!ch.send||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(ch.type))return i.editReply('The designer review channel is unavailable.');
  const rating=i.options.getInteger('rating',true),product=i.options.getString('product',true),comments=i.options.getString('comments')||'';
  if(!Number.isInteger(rating)||rating<1||rating>5)return i.editReply('Choose 1–5 stars.');
  if(feedback.state(i.guildId).items.some(r=>r.kind==='designer-review'&&r.userId===i.user.id&&r.designerId===designer.id&&r.product.toLowerCase()===product.toLowerCase()&&r.status!=='Submission failed'&&Date.now()-r.createdAt<86400000))return i.editReply('You already reviewed this designer for this product in the last 24 hours.');
  const r=feedback.create(i.guildId,{kind:'designer-review',userId:i.user.id,designerId:designer.id,rating,product,comments,status:'Publishing'});
  try{
   const payload=reviewCard(cfg,r);
   const msg=await ch.send(payload);
   feedback.update(i.guildId,r.id,{status:'Published',messageId:msg.id,channelId:ch.id});
   return i.editReply('Your review has been posted in <#'+ch.id+'>.');
  }catch(e){feedback.update(i.guildId,r.id,{status:'Submission failed'});return i.editReply('Review saved but could not be published: '+e.message);}
 }
};
