const {SlashCommandBuilder,StringSelectMenuBuilder,ActionRowBuilder,MessageFlags}=require('discord.js');
const {makeCard}=require('../utils/visualSystem');
const config=require('../utils/config'),perms=require('../utils/permissions');
const {isOwner}=require('../utils/ownership'),{isExecutive}=require('../utils/env');
const templates=Object.freeze({
 report:{name:'Report A User',text:`# ⚠️ Report A User
**Username:**
**User ID:**
**Rank:**
**Date:**
**Reason:**
**Proof:** (Attach screenshots or other evidence)

-# Report ID: #____ (Staff will assign the next report ID.)`},
 appeal:{name:'Disciplinary Action Appeal',text:`# 🚨 Disciplinary Action Appeal
**Username:**
**User ID:**
**Previous Rank:**
**Current Rank:**
**Action:**
**Reason for action:**
**Reason of Appeal:**`},
 partnership:{name:'Partnership',text:`# Partnership
1. How many members does your server have?
2. What is your server's permanent invite link?
3. Does your server contain scams or promote NSFW content?
4. What rank are you in that server?`},
 fastpass:{name:'Fast Pass',text:`# ⚠️ Fast Pass
1. Why do you want to become a part of this role? (2+ sentences)
2. What past experience makes you qualified for this role? (2+ sentences)`},
 qc:{name:'Quality Control Team Application',text:`# ⚠️ | Quality Control Team Application
> Please fill out each question with effort. Although there is no sentence requirement, we will look for individuals who put forth effort.

1. **What's your age?**
2. **Why do you want to join the Quality Control Team at Astra Customs?**
3. **How active are you within our server? (1–10)**
4. **Do you have any past experience as a Quality Controller in any design servers? If yes, mention the servers.**
5. **Why should we select you over the other candidates?**
6. **What do you think your daily responsibilities would be as a Quality Controller?**
7. **If a designer tries to bribe you with Robux or anything else to approve their design work, what would you do?**
8. **Imagine you have worked at Astra Customs for three months. What improvements would you bring to Astra Customs?**
9. **Do you understand that lying or using AI in your application will result in immediate denial? (Yes/No)**
10. **Anything else you want to add?**

Please do not ping staff asking about results. They will be shared in 1–2 days.
-# Astra Customs | Quality Control Team Application`},
 intern:{name:'Trial Management Intern Application',text:`# ⚠️ | Trial Management Intern Application
> Please fill out each question with effort. Although there is no sentence requirement, we will look for individuals who put forth effort.

1. **What is your Discord username?**
2. **How old are you?**
3. **What is your time zone?**
4. **How active can you be each day? (1–10)**
5. **Why do you want to become a Management Intern?**
6. **Do you have any previous management experience? If yes, please mention it.**
7. **What skills can you bring to Astra Customs?**
8. **How would you handle disagreements between staff members?**
9. **How would you handle an unprofessional staff member?**
10. **Why should we choose you over other applicants?**
11. **Do you understand that lying or using AI in your application will result in immediate denial? (Yes/No)**

Please do not ping staff asking about results. They will be shared in 1–2 days.
-# Astra Customs | Trial Management Intern Application`}
});
function authorized(i,cfg){return !!i.member&&(isOwner(i)||isExecutive(i.member)||perms.isStaff(i.member,cfg)||perms.isManager(i.member,cfg));}
function menu(cfg,userId){
 const select=new StringSelectMenuBuilder().setCustomId('astra_format_'+userId).setPlaceholder('Select a format to send').addOptions(Object.entries(templates).map(([value,t])=>({label:t.name,value})));
 const card=makeCard(cfg,{title:'Formats',bannerKey:null,intro:'Select the appropriate **format** from the dropdown below to send it in this channel.',ephemeral:true});
 card.components.push(new ActionRowBuilder().addComponents(select));
 return card;
}
const consumed=new Set();
async function handleSelect(i){
 const cfg=config.getConfig(i.guildId);
 if(!authorized(i,cfg)||i.customId!=='astra_format_'+i.user.id)return i.reply({content:'Only the authorized staff member who opened this menu can use it.',flags:64});
 const key=i.values?.[0];
 if(!Object.hasOwn(templates,key))return i.reply({content:'Choose a valid format.',flags:64});
 if(!i.channel?.send)return i.reply({content:'This channel cannot receive a format.',flags:64});
 const keyId=i.message.id;
 if(consumed.has(keyId))return i.reply({content:'This format menu has already been used. Run /formats again.',flags:64});
 consumed.add(keyId);
 // The ephemeral selector expires after Discord's interaction lifetime.
 const timer=setTimeout(()=>consumed.delete(keyId),15*60*1000);timer.unref?.();
 await i.deferUpdate();
 // Remove the dropdown before sending so accidental double selection does not repost.
 await i.editReply({...makeCard(cfg,{title:'Formats',bannerKey:null,intro:'Selected: **'+templates[key].name+'**.',ephemeral:true}),allowedMentions:{parse:[]}});
 try{
  const msg=await i.channel.send({content:templates[key].text,allowedMentions:{parse:[],roles:[],users:[]}});
  return i.followUp({content:'Format sent: '+msg.url,flags:64});
 }catch(e){return i.followUp({content:'Could not send the format. Run /formats to retry.',flags:64});}
}
module.exports={templates,authorized,menu,handleSelect,data:new SlashCommandBuilder().setName('formats').setDescription('Send a standard Astra Customs staff format'),async execute(i){
 const cfg=config.getConfig(i.guildId);
 if(!authorized(i,cfg))return i.reply({content:'Only staff can send formats.',flags:MessageFlags.Ephemeral});
 return i.reply(menu(cfg,i.user.id));
}};
