const {asV2,editV2,isV2}=require('../utils/componentMessages');
const {isOwner}=require('../utils/ownership');
const perms=require('../utils/permissions');
const { withFooter } = require('../utils/footerBranding');
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const config = require('../utils/config');
const { isExecutive } = require('../utils/env');
const activity = require('../utils/activity');
const store=require('../utils/store');
const { baseEmbed } = require('../utils/embeds');

async function roleMembers(guild, roleId) {
    const members = await guild.members.fetch();
    return [...members.values()].filter((member) => !member.user.bot && member.roles.cache.has(roleId));
}

function buildEmbed(cfg, record, memberCount) {
    return baseEmbed(cfg, {
        color: 0x2d8cff,
        image: 'https://raw.githubusercontent.com/nikolaristevski424-commits/Astra-Customs-Management/main/assets/banners/activity-check-banner.webp',
        title: `${cfg.brandName} | Activity Check`,
        description: `Click the activity confirmation button below to save your response. This check is for members of the role shown below.`,
        fields: [
            { name: 'Role', value: `<@&${record.roleId}>`, inline: true },
            { name: 'Members with role', value: `${memberCount}`, inline: true },
            { name: 'Reacted', value: `${record.voterIds.length}`, inline: true },
            { name: 'Participation', value: memberCount ? `${Math.round((record.voterIds.length / memberCount) * 100)}%` : '0%', inline: true },
            { name: 'Infraction notices', value: `<t:${Math.floor((record.deadlineAt || record.createdAt + activity.CHECK_DURATION_MS) / 1000)}:R>`, inline: true },
            { name: 'How it works', value: 'Members who had the selected role when this was posted have 24 hours to react. Non-responders receive a Notice infraction.' },
        ],
        footer: `Activity Check #${record.id}`,
        timestamp: record.createdAt,
    });
}

function mentionOptions(record){return {trustedFieldMentions:{Role:'<@&'+record.roleId+'>'}};}
function publicationPayload(cfg,record,memberCount,guildId){
    const mayPing=typeof record.roleId==='string'&&/^\d{17,20}$/.test(record.roleId)&&record.roleId!==guildId;
    const payload=asV2({embeds:[buildEmbed(cfg,record,memberCount)],components:[buildRow(record)],
        allowedMentions:{parse:[],roles:mayPing?[record.roleId]:[]}},cfg,mentionOptions(record));
    if(mayPing&&!isV2(payload))payload.content='<@&'+record.roleId+'>';
    return payload;
}
function buildRow(record) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`activity_react_${record.id}`)
            .setLabel(record.status === 'completed' ? 'Check Closed' : `Confirm Activity · ${record.voterIds.length}`)
            .setStyle(ButtonStyle.Primary)
            .setEmoji('✅')
            .setDisabled(record.status === 'completed'),
        new ButtonBuilder().setCustomId('activity_roster_'+record.id).setLabel('View Responses').setEmoji('📋').setStyle(ButtonStyle.Secondary)
    );
}

// Serialize public card edits; render from the latest durable record rather
// than a stale copy captured before another member responded.
const panelEdits=new Map();
async function refreshPanel(message,guildId,id,cfg,legacyCount=0){
 const key=guildId+':'+id;
 const prior=panelEdits.get(key)||Promise.resolve();
 const next=prior.catch(()=>{}).then(async()=>{
  const latest=activity.find(guildId,id);
  if(!latest)throw Error('Activity check no longer exists.');
  await message.edit(editV2({embeds:[buildEmbed(cfg,latest,latest.targetIds?.length??legacyCount)],components:[buildRow(latest)]},message,cfg,mentionOptions(latest)));
 });
 panelEdits.set(key,next);
 try{await next;}finally{if(panelEdits.get(key)===next)panelEdits.delete(key);}
}
async function handleResponse(i,cfg){
 const id=i.customId.match(/^activity_react_(\d+)$/)?.[1];
 const record=id&&activity.find(i.guildId,id);
 if(!record||record.messageId!==i.message.id||record.channelId!==i.channelId)return i.reply({content:'This activity check control is no longer valid.',flags:64});
 if(i.user.bot||!(Array.isArray(record.targetIds)?record.targetIds.includes(i.user.id):i.member?.roles?.cache?.has(record.roleId)))return i.reply({content:'Only eligible members can confirm activity on this check.',flags:64});
 await i.deferReply({flags:64});
 // Recheck and save after acknowledging the interaction. addVote is
 // synchronous and deduplicates IDs, even if two clicks arrive together.
 let updated;
 try{updated=activity.addVote(i.guildId,id,i.user.id);}catch(e){
  console.error('[activity] Response storage failed:',e.message);
  return i.editReply('Your response could not be confirmed. Please retry or contact management.');
 }
 if(!updated)return i.editReply('This activity check is closed.');
 let confirmation;
 try{
  const sync=await store.flushStore('activityChecks');
  confirmation=sync.saved?'✅ Your activity response is saved to Supabase.':'✅ Your activity response is saved locally. Cloud storage is not configured.';
 }catch(e){
  console.warn('[activity] Response cloud confirmation pending:',e.message);
  confirmation='Your response is recorded locally, but database confirmation is pending. Please notify management if this persists.';
 }
 try{await refreshPanel(i.message,i.guildId,id,cfg);}
 catch(e){console.warn('[activity] Response panel refresh failed:',e.message);confirmation+=' The public card could not refresh; management can use /activity refresh.';}
 return i.editReply(confirmation);
}
function canView(i,cfg){
 return !!i.member&&(isOwner(i)||isExecutive(i.member)||perms.isManager(i.member,cfg));
}
function roster(record){
 const valid=ids=>[...new Set((Array.isArray(ids)?ids:[]).filter(id=>typeof id==='string'&&/^\d{17,22}$/.test(id)))];
 const targets=Array.isArray(record.targetIds)?valid(record.targetIds):null;
 const voters=valid(record.voterIds);
 const eligible=targets?new Set(targets):null;
 const reacted=eligible?voters.filter(id=>eligible.has(id)):voters;
 const seen=new Set(reacted),exemptSet=new Set(valid(record.loaExemptUserIds));
 const exempt=targets?targets.filter(id=>!seen.has(id)&&exemptSet.has(id)):[];
 const pending=targets?targets.filter(id=>!seen.has(id)&&!exemptSet.has(id)):null;
 return {reacted,pending,exempt,total:targets?.length??null};
}
const PAGE_SIZE=15;
function rosterPayload(record,userId,page=0){
 const {reacted,pending,exempt,total}=roster(record);
 const pages=Math.max(1,Math.ceil(Math.max(reacted.length,pending?.length||0,exempt.length)/PAGE_SIZE));
 page=Math.max(0,Math.min(pages-1,Number.isInteger(page)?page:0));
 const list=ids=>ids.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(id=>'<@'+id+'>').join('\n')||'—';
 const closed=record.status==='completed'||Date.now()>=(record.deadlineAt||record.createdAt+activity.CHECK_DURATION_MS);
 const missing=closed?'Did not respond by deadline':'Still needs to respond';
 const content=['**Activity Check #'+record.id+' · '+(closed?'Closed':'Open')+'**','Role: <@&'+record.roleId+'> · Target members: '+(total??'Unknown'),'**✅ Reacted ('+reacted.length+')**',list(reacted),'**⏳ '+missing+' ('+(pending?.length??'Unknown')+')**',pending?list(pending):'Original target roster was not saved for this older check.',...(exempt.length?['**Recorded LOA exemptions ('+exempt.length+')**',list(exempt)]:[]),'-# Page '+(page+1)+' of '+pages+' · Based on saved responses and the original target roster.'].join('\n');
 const components=pages>1?[new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('activity_roster_page_'+record.id+'_'+Math.max(0,page-1)+'_'+userId+'_prev').setLabel('Previous').setStyle(ButtonStyle.Secondary).setDisabled(page===0),
  new ButtonBuilder().setCustomId('activity_roster_page_'+record.id+'_'+Math.min(pages-1,page+1)+'_'+userId+'_next').setLabel('Next').setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1))]:[];
 return {content,components,allowedMentions:{parse:[],users:[],roles:[],repliedUser:false}};
}
async function handleRoster(i,cfg){
 if(!canView(i,cfg))return i.reply({content:'Only management, executives or ownership can view individual activity responses.',flags:64});
 const pageMatch=i.customId.match(/^activity_roster_page_(\d+)_(\d+)_(\d{17,22})_(?:prev|next)$/);
 const initial=i.customId.match(/^activity_roster_(\d+)$/);
 if(!pageMatch&&!initial)return i.reply({content:'Invalid activity check control.',flags:64});
 if(pageMatch&&pageMatch[3]!==i.user.id)return i.reply({content:'Open your own response list.',flags:64});
 const record=activity.find(i.guildId,(pageMatch||initial)[1]);
 if(!record||record.channelId!==i.channelId||(!pageMatch&&record.messageId!==i.message.id))return i.reply({content:'This activity check control is no longer valid.',flags:64});
 const payload=rosterPayload(record,i.user.id,pageMatch?Number(pageMatch[2]):0);
 return pageMatch?i.update(payload):i.reply({...payload,flags:MessageFlags.Ephemeral});
}
module.exports = {
    roster,rosterPayload,handleRoster,canView,handleResponse,refreshPanel,
    buildEmbed,
    publicationPayload,
    buildRow,
    roleMembers,
    data: new SlashCommandBuilder()
        .setName('activity')
        .setDescription('Create a live role activity check.')
        .addSubcommand((sub) => sub.setName('check').setDescription('Post a live activity check for a role.').addRoleOption((option) => option.setName('role').setDescription('Role whose members should react').setRequired(true)))
        .addSubcommand(s=>s.setName('refresh').setDescription('Add current controls to an existing activity check').addIntegerOption(o=>o.setName('id').setDescription('Activity check ID').setRequired(true).setMinValue(1))),

    async execute(interaction) {
        const cfg = config.getConfig(interaction.guildId);
        if(interaction.options.getSubcommand?.()==='refresh'){
            if(!canView(interaction,cfg))return interaction.reply({content:'Only management, executives or ownership can refresh activity checks.',flags:64});
            const record=activity.find(interaction.guildId,interaction.options.getInteger('id',true));
            if(!record?.messageId||!record.channelId)return interaction.reply({content:'No published activity check found with that ID.',flags:64});
            await interaction.deferReply({flags:64});
            try{
                const channel=await interaction.client.channels.fetch(record.channelId);
                if(channel?.guildId!==interaction.guildId)throw Error('Invalid activity check channel.');
                const message=await channel.messages.fetch(record.messageId);
                if(message.author.id!==interaction.client.user.id)throw Error('Original check is not bot-authored.');
                await refreshPanel(message,interaction.guildId,record.id,cfg);
                return interaction.editReply('Original activity check updated: '+message.url);
            }catch(e){return interaction.editReply('Could not refresh the original activity check: '+e.message);}
        }
        if (!isExecutive(interaction.member)) return interaction.reply({ content: 'Only configured executives can create activity checks.', ephemeral: true });

        const role = interaction.options.getRole('role', true);
        await interaction.deferReply({ ephemeral: true });
        let members;
        try {
            members = await roleMembers(interaction.guild, role.id);
        } catch (error) {
            console.error('[activity] Failed to fetch role members:', error.message);
            return interaction.editReply('Could not load the role members for this activity check. No check was created; please try again.');
        }

        const record = activity.create(interaction.guildId, {
            roleId: role.id,
            targetIds: members.map((member) => member.id),
        });
        const memberCount = members.length;
        let message;
        try {
            await store.flushStore('activityChecks');
            message = await interaction.channel.send(publicationPayload(cfg,record,memberCount,interaction.guildId));
        } catch (error) {
            activity.cancel(interaction.guildId, record.id);
            console.error(`[activity] Could not post activity check #${record.id}:`, error.message);
            return interaction.editReply('The activity check could not be posted. No infraction will be issued for this check.');
        }
        activity.attachMessage(interaction.guildId, record.id, message.id, message.channelId, message.createdTimestamp);
        let note='';
        try{await store.flushStore('activityChecks');}catch(e){note=' Database sync pending; do not wipe local data.';}
        return interaction.editReply(`Activity check #${record.id} posted for ${role}.`+note);
    },
};