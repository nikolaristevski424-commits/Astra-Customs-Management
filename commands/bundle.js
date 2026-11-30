const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, userMention } = require('discord.js');
const config = require('../utils/config');
const perms = require('../utils/permissions');
const bundles = require('../utils/bundles');
const { createCatalogThread } = require('../utils/catalogThreads');
const routing=require('../utils/catalogRouting');
const {makeCard,COLORS,safe}=require('../utils/visualSystem');
const { baseEmbed } = require('../utils/embeds');

function buildEmbed(cfg, record) {
    return baseEmbed(cfg, {
        title: 'Astra Customs | Bundle #'+record.id+' — '+record.status,
        bannerKey: 'bundle',
        color: record.status==='Approved'?0x2caa80:record.status==='Denied'?0xe05252:0x526aaf,
        fields: [
            { name: 'Bundle type', value: record.bundleType },
            { name: 'Designer', value: userMention(record.designerId) },
            { name: 'Total after tax', value: `${record.totalAfterTax}` },
            { name: 'Notes', value: record.notes || 'None' },
            { name: 'Status', value: record.status==='Pending'?'🟠 Pending review':record.status==='Approved'?'✅ Approved':'❌ Denied' },
            ...(record.decidedBy?[{name:'Reviewed by',value:userMention(record.decidedBy),inline:true}]:[]),
        ],
        footer: `Bundle request #${record.id}`,
    });
}

function buildButtons(record) {
    if (record.status !== 'Pending') return [];
    return [
        new ButtonBuilder().setCustomId(`bundle_approve_${record.id}`).setLabel('Approve Bundle').setEmoji('✅').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`bundle_deny_${record.id}`).setLabel('Deny Bundle').setEmoji('❌').setStyle(ButtonStyle.Danger),
    ];
}

function buildCard(cfg,record){
 const buttons=buildButtons(record);
 return makeCard(cfg,{title:'Bundle #'+record.id,subtitle:record.status.toUpperCase()+' · BUNDLE REVIEW',bannerKey:'bundle',
 accentColor:record.status==='Approved'?COLORS.teal:record.status==='Denied'?COLORS.red:COLORS.primary,
 intro:'**'+safe(record.bundleType,120)+'**\n**Designer:** <@'+record.designerId+'>\n**Total after tax:** R
    buildEmbed,
    buildButtons,
    buildCard,

    data: new SlashCommandBuilder()
        .setName('bundle')
        .setDescription('Request a bundle.')
        .addSubcommand((sub) =>
            sub
                .setName('request')
                .setDescription('Request a bundle for approval')
                .addStringOption((o) => o.setName('bundle_type').setDescription('e.g. "Discord Bot Code"').setRequired(true))
                .addIntegerOption((o) => o.setName('total_after_tax').setDescription('Total after tax, in Robux').setRequired(true).setMinValue(0))
                .addStringOption((o) => o.setName('notes').setDescription('Notes about the bundle').setRequired(true).setMaxLength(1400))
                .addStringOption(o=>o.setName('category').setDescription('Catalog department').addChoices(...routing.choices).setRequired(true))
        )
        .addSubcommand(s=>s.setName('category').setDescription('Set category for an existing pending bundle').addIntegerOption(o=>o.setName('id').setDescription('Bundle ID').setRequired(true)).addStringOption(o=>o.setName('category').setDescription('Catalog department').addChoices(...routing.choices).setRequired(true))),

    async execute(interaction) {
        const guildId = interaction.guildId;
        const cfg = config.getConfig(guildId);

        if(interaction.options.getSubcommand()==='category'){
          if(!perms.isManager(interaction.member,cfg))return interaction.reply({content:'Only managers can change the review category.',flags:64});
          const id=interaction.options.getInteger('id'),r=bundles.find(guildId,id);
          if(!r||r.status!=='Pending'||r.publishState)return interaction.reply({content:'Choose a pending bundle that has not begun publication.',flags:64});
          bundles.updateStatus(guildId,id,'Pending',{category:interaction.options.getString('category')});return interaction.reply({content:'Category updated. Approve from the original review thread.',flags:64});
        }
        if (!routing.canCreate(interaction, cfg)) {
            return interaction.reply({ content: 'You do not have permission to request bundles.', ephemeral: true });
        }

        const bundleType = interaction.options.getString('bundle_type', true);
        const totalAfterTax = interaction.options.getInteger('total_after_tax', true);
        const notes = interaction.options.getString('notes', true);

        await interaction.deferReply({flags:64});
        const record = bundles.create(guildId, { bundleType, designerId: interaction.user.id, totalAfterTax, notes,category:interaction.options.getString('category') });

        try{
            const channel=await routing.destination(interaction.client,guildId,routing.REVIEW_CHANNEL);
            const review=await routing.strictThread(channel,'Bundle '+record.id+' - '+bundleType,buildCard(cfg,record));
            bundles.updateStatus(guildId,record.id,'Pending',{reviewThreadId:review.id,reviewMessageId:review.messageId});
            return interaction.editReply('Bundle request #'+record.id+' submitted in <#'+review.id+'>.');
        }catch(error){
            bundles.updateStatus(guildId,record.id,'Submission failed',{submissionError:String(error.message).slice(0,300)});
            return interaction.editReply('Bundle saved, but review thread could not be created: '+error.message);
        }
    },
};
+record.totalAfterTax+'\n**Category:** '+(routing.CATEGORIES[routing.category(record)]?.name||'Not selected'),
 details:['**Notes**\n'+safe(record.notes,1400),...(record.catalogThreadId?['**Catalog listing:** <#'+record.catalogThreadId+'>']:[])],
 rows:buttons.length?[new ActionRowBuilder().addComponents(buttons)]:[],note:record.decidedBy?'Reviewed by <@'+record.decidedBy+'>':'Awaiting management review.'});
}
module.exports = {
    buildEmbed,
    buildButtons,
    buildCard,

    data: new SlashCommandBuilder()
        .setName('bundle')
        .setDescription('Request a bundle.')
        .addSubcommand((sub) =>
            sub
                .setName('request')
                .setDescription('Request a bundle for approval')
                .addStringOption((o) => o.setName('bundle_type').setDescription('e.g. "Discord Bot Code"').setRequired(true))
                .addIntegerOption((o) => o.setName('total_after_tax').setDescription('Total after tax, in Robux').setRequired(true).setMinValue(0))
                .addStringOption((o) => o.setName('notes').setDescription('Notes about the bundle').setRequired(true).setMaxLength(1400))
                .addStringOption(o=>o.setName('category').setDescription('Catalog department').addChoices(...routing.choices).setRequired(true))
        )
        .addSubcommand(s=>s.setName('category').setDescription('Set category for an existing pending bundle').addIntegerOption(o=>o.setName('id').setDescription('Bundle ID').setRequired(true)).addStringOption(o=>o.setName('category').setDescription('Catalog department').addChoices(...routing.choices).setRequired(true))),

    async execute(interaction) {
        const guildId = interaction.guildId;
        const cfg = config.getConfig(guildId);

        if(interaction.options.getSubcommand()==='category'){
          if(!perms.isManager(interaction.member,cfg))return interaction.reply({content:'Only managers can change the review category.',flags:64});
          const id=interaction.options.getInteger('id'),r=bundles.find(guildId,id);
          if(!r||r.status!=='Pending'||r.publishState)return interaction.reply({content:'Choose a pending bundle that has not begun publication.',flags:64});
          bundles.updateStatus(guildId,id,'Pending',{category:interaction.options.getString('category')});return interaction.reply({content:'Category updated. Approve from the original review thread.',flags:64});
        }
        if (!routing.canCreate(interaction, cfg)) {
            return interaction.reply({ content: 'You do not have permission to request bundles.', ephemeral: true });
        }

        const bundleType = interaction.options.getString('bundle_type', true);
        const totalAfterTax = interaction.options.getInteger('total_after_tax', true);
        const notes = interaction.options.getString('notes', true);

        await interaction.deferReply({flags:64});
        const record = bundles.create(guildId, { bundleType, designerId: interaction.user.id, totalAfterTax, notes,category:interaction.options.getString('category') });

        try{
            const channel=await routing.destination(interaction.client,guildId,routing.REVIEW_CHANNEL);
            const review=await routing.strictThread(channel,'Bundle '+record.id+' - '+bundleType,buildCard(cfg,record));
            bundles.updateStatus(guildId,record.id,'Pending',{reviewThreadId:review.id,reviewMessageId:review.messageId});
            return interaction.editReply('Bundle request #'+record.id+' submitted in <#'+review.id+'>.');
        }catch(error){
            bundles.updateStatus(guildId,record.id,'Submission failed',{submissionError:String(error.message).slice(0,300)});
            return interaction.editReply('Bundle saved, but review thread could not be created: '+error.message);
        }
    },
};
