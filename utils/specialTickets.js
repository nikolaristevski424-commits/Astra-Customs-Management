const {
    ActionRowBuilder,ButtonBuilder,ButtonStyle,ChannelType,ModalBuilder,
    TextInputBuilder,TextInputStyle,OverwriteType,PermissionsBitField,MessageFlags
} = require('discord.js');
const cards=require('./ticketCards');
const tickets=require('./tickets');


const CATEGORY_ID='1565467577415639182';
const FOUNDER_ID='1255248600850497568';
const TYPES=Object.freeze({
    management:Object.freeze({
        label:'Management Ticket',prefix:'management',
        transcriptChannelId:'1531632265812119552',
        roleIds:['1538963485667500144','1565167658377158777'],
    }),
    marketplace:Object.freeze({
        label:'Marketplace Ticket',prefix:'marketplace',
        transcriptChannelId:'1531632265812119552',
        roleIds:['1538963485667500144','1565167658377158777'],
    }),
    report:Object.freeze({
        label:'Report a User',prefix:'report',
        transcriptChannelId:'1531632326834913322',
        roleIds:['1538963485667500144','1565167658377158777','1565198911662985336'],
    })
});

const coc=require('./chainOfCommand');
const SUPPORT_ROLE_IDS=Object.freeze([...new Set([...coc.SUPERVISORY,...TYPES.management.roleIds,...TYPES.report.roleIds,...coc.MANAGEMENT_PLUS])]);
function supportRoles(guild){return SUPPORT_ROLE_IDS.filter(id=>guild.roles?.cache?.has(id));}
function isSupportReviewer(member){return coc.has(member,SUPPORT_ROLE_IDS);}
function routing(type){return TYPES[type]||null;}
function authorizedRoles(guild,cfg,type){
    const data=routing(type);
    if(!data)return [];
    const configured=data.roleIds;
    return [...new Set(configured)].filter(id=>guild.roles?.cache?.has(id));
}
function form(type){
    const definition=routing(type);
    if(!definition)throw Error('Unknown ticket type');
    const modal=new ModalBuilder().setCustomId('special_ticket_'+type).setTitle(definition.label);
    if(type==='report'){
        modal.addComponents(
            new ActionRowBuilder().addComponents(new TextInputBuilder()
                .setCustomId('reported_user').setLabel('Discord username or user ID')
                .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100)),
            new ActionRowBuilder().addComponents(new TextInputBuilder()
                .setCustomId('reason').setLabel('What happened?')
                .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500)),
            new ActionRowBuilder().addComponents(new TextInputBuilder()
                .setCustomId('evidence').setLabel('Evidence or message links (optional)')
                .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(1000)),
        );
    }else{
        modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder()
            .setCustomId('reason').setLabel(type==='marketplace'?'Ad, giveaway or sponsorship request?':'What do you need management for?')
            .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500)));
    }
    return modal;
}
async function open(interaction,type){
    const definition=routing(type);
    if(!definition)return interaction.reply({content:'Unknown ticket type.',flags:MessageFlags.Ephemeral});
    const guild=interaction.guild,guildId=interaction.guildId;
    const parent=await guild.channels.fetch(CATEGORY_ID).catch(()=>null);
    if(!parent || parent.type!==ChannelType.GuildCategory || String(parent.guildId)!==String(guildId))
        return interaction.reply({content:'The private ticket category is not available. Please contact management.',flags:MessageFlags.Ephemeral});

    const reason=interaction.fields.getTextInputValue('reason').trim();
    const reportedUser=type==='report'?interaction.fields.getTextInputValue('reported_user').trim():null;
    const evidence=type==='report'?(interaction.fields.getTextInputValue('evidence')||'').trim():null;
    if(!reason || (type==='report' && !reportedUser))
        return interaction.reply({content:'Please fill in the required ticket fields.',flags:MessageFlags.Ephemeral});

    await interaction.deferReply({flags:MessageFlags.Ephemeral});
    const cfg=require('./config').getConfig(guildId);
    const roles=authorizedRoles(guild,cfg,type);
    // Only the opener, explicitly authorized roles, and founder can view.
    // Never inherit broad support-staff access for sensitive tickets.
    const allow=[PermissionsBitField.Flags.ViewChannel,PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory];
    const overrides=[
        {id:guild.roles.everyone.id,type:OverwriteType.Role,deny:[PermissionsBitField.Flags.ViewChannel]},
        {id:interaction.user.id,type:OverwriteType.Member,allow},
        ...roles.map(id=>({id,type:OverwriteType.Role,allow})),
        ...(interaction.user.id!==FOUNDER_ID?[{id:FOUNDER_ID,type:OverwriteType.Member,allow}]:[])
    ];
    let channel;
    try{
        channel=await guild.channels.create({
            name:(definition.prefix+'-'+interaction.user.username).toLowerCase()
                .replace(/[^a-z0-9-]/g,'-').slice(0,90),
            type:ChannelType.GuildText,parent:CATEGORY_ID,permissionOverwrites:overrides,
            topic:require('./ticketRecovery').topicFor({type,userId:interaction.user.id}),
            reason:'Astra Customs '+definition.label+' opened by '+interaction.user.id
        });
    }catch(error){
        console.error('[specialTickets] Could not create private '+type+' ticket:',error);
        return interaction.editReply('Could not create the private ticket. Check the bot’s Manage Channels and category permissions.');
    }
    const saved=tickets.createLimited(guildId,channel.id,{
        type,userId:interaction.user.id,reason,reportedUser,evidence,
        staffRoleIds:roles,transcriptChannelId:definition.transcriptChannelId,
    });
    if(!saved){
        console.error('[specialTickets] Ticket storage failed unexpectedly for '+channel.id);
        return interaction.editReply('Your channel was opened, but the bot could not track its ticket. Please contact management before proceeding.');
    }
    // Mention precisely the roles given access to this private ticket.
    // Management: configured manager/executive/ownership roles.
    // Report: only the three dedicated report reviewers.
    // Never ping generic ticket staff or unrelated server roles.
    const pingIds=roles;
    const roleMentions=pingIds.map(id=>'<@&'+id+'>').join(' ');
    const text='<@'+interaction.user.id+'> **'+(type==='report'?'Report review requested':type==='marketplace'?'Marketplace assistance requested':'Management assistance requested')+'**'+
        (roleMentions?'\n'+roleMentions:'');
    if(!pingIds.length){
        console.warn('[specialTickets] No valid '+type+' reviewer role IDs found in the guild. Ticket will be private to the opener and founder.');
    }
    try{
        // A plain message is the reliable role-notification surface; the
        // detailed Components V2 card remains unpinged, private and editable.
        await channel.send({content:text.trim(),
            allowedMentions:{parse:[],users:[interaction.user.id],roles:pingIds}});
        const card=await channel.send(cards.ticket(cfg,{
            type,channelId:channel.id,userId:interaction.user.id,reason,
            reportedUser,evidence
        }));
        if(card?.id)tickets.update(guildId,channel.id,{ticketCardMessageId:card.id});
    }catch(error){
        console.error('[specialTickets] Ticket created but introductory message failed '+channel.id,error);
        return interaction.editReply('Your ticket was created: <#'+channel.id+'>, but the bot could not post the introduction. Please notify management.');
    }
    return interaction.editReply('Your private '+definition.label.toLowerCase()+' is ready: <#'+channel.id+'>');
}

module.exports={SUPPORT_ROLE_IDS,supportRoles,isSupportReviewer,CATEGORY_ID,FOUNDER_ID,TYPES,routing,authorizedRoles,form,open};
