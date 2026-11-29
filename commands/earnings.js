const { SlashCommandBuilder } = require('discord.js');
const config = require('../utils/config');
const perms = require('../utils/permissions');
const orders = require('../utils/orders');
const {makeCard,COLORS}=require('../utils/visualSystem');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('earnings')
        .setDescription('View a designer\'s total logged earnings.')
        .addUserOption((o) => o.setName('designer').setDescription('Designer (defaults to you)')),

    async execute(interaction) {
        const cfg = config.getConfig(interaction.guildId);
        const designer = interaction.options.getUser('designer') || interaction.user;

        if (designer.id !== interaction.user.id && !perms.isManager(interaction.member, cfg) && !perms.isPayoutManager(interaction.member, cfg)) {
            return interaction.reply({ content: "You don't have permission to view someone else's earnings.", ephemeral: true });
        }

        const total = orders.totalEarnings(interaction.guildId, designer.id);
        return interaction.reply(makeCard(cfg,{title:'Designer Earnings',
            subtitle:'PRIVATE SALES SUMMARY',bannerKey:'order',
            intro:'**Designer**  <@'+designer.id+'>',
            details:['**Total logged earnings**  R$'+Number(total).toLocaleString('en-US')],
            note:'Amounts are calculated from logged orders. This is not confirmation of a Roblox payout.',
            accentColor:COLORS.teal,ephemeral:true}));
    },
};
