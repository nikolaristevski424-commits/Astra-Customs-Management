const { withFooter } = require('../utils/footerBranding');
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../utils/config');
const access = require('../utils/paymentAccess');
const pool = require('../utils/paymentPool');
const roblox = require('../utils/roblox');
const discounts = require('../utils/discounts');
const packages = require('../utils/packages');
const delivery=require('../utils/packageDelivery');
const orders=require('../utils/orders');
const { baseEmbed } = require('../utils/embeds');

function formatSince(ts) {
    return `<t:${Math.floor(ts / 1000)}:R>`;
}

function buildOwnershipEmbed(cfg, { username, assetType, assetId, owned, link }) {
    const title = owned ? 'Asset Ownership Confirmed' : 'Ownership Check Result';
    const color = owned ? 0x2ecc71 : 0xe74c3c;
    return baseEmbed(cfg, {
        color,
        title: `${cfg.brandName || 'Astra Customs'} | ${title}`,
        description: owned ? `**${username}** owns this ${assetType === 'gamepass' ? 'Game Pass' : 'Shirt'}.` : `**${username}** does not currently own this ${assetType === 'gamepass' ? 'Game Pass' : 'Shirt'}.`,
        fields: [
            { name: 'Username', value: username, inline: true },
            { name: 'Asset Type', value: assetType === 'gamepass' ? 'Game Pass' : 'Shirt', inline: true },
            { name: 'Asset ID', value: String(assetId), inline: true },
        ],
        footer: 'Ownership verification',
    }).setURL(link);
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('payment')
        .setDescription('Get a payment link with an auto-picked game pass from the pool.')
        .addSubcommand((sub) =>
            sub
                .setName('create')
                .setDescription('Create a payment link and reserve a game pass')
                .addIntegerOption((o) => o.setName('price').setDescription('Price in Robux').setRequired(true).setMinValue(1))
                .addIntegerOption((o) => o.setName('package_id').setDescription('Approved package to deliver after payment').setAutocomplete(true))
                .addUserOption((o) => o.setName('customer').setDescription('Discord customer who should receive the files'))
                .addIntegerOption((o)=>o.setName('order_id').setDescription('Optional tracked order ID to link this Roblox payment').setMinValue(1))
                .addStringOption((o) => o.setName('discount_code').setDescription('Optional discount code').setMaxLength(32))
                .addStringOption((o) => o.setName('note').setDescription('What this payment is for (shown in /payment status)'))
        )
        .addSubcommand((sub) =>
            sub
                .setName('release')
                .setDescription('Free up a reserved game pass so it goes back in the pool')
                .addStringOption((o) => o.setName('gamepass_id').setDescription('Game pass ID').setRequired(true).setAutocomplete(true))
        )
        .addSubcommand((sub) => sub.setName('status').setDescription('View payment game pass availability'))
        .addSubcommandGroup((group) =>
            group
                .setName('verify')
                .setDescription('Open or verify Roblox payment assets')
                .addSubcommand((sub) =>
                    sub
                        .setName('link')
                        .setDescription('Open a configured payment game pass link')
                        .addStringOption((o) => o.setName('gamepass_id').setDescription('Game pass ID').setRequired(true).setAutocomplete(true))
                )
                .addSubcommand((sub) =>
                    sub
                        .setName('ownership')
                        .setDescription('Publicly verify whether a Roblox user owns an asset')
                        .addStringOption((o) => o.setName('asset_type').setDescription('Roblox asset type').setRequired(true).addChoices({ name: 'Game Pass', value: 'gamepass' }, { name: 'Shirt', value: 'shirt' }))
                        .addStringOption((o) => o.setName('asset_id').setDescription('Game Pass or Shirt asset ID').setRequired(true).setMaxLength(20))
                        .addStringOption((o) => o.setName('username').setDescription('Roblox username to check').setRequired(true).setMaxLength(20))
                )
        ),

    async autocomplete(interaction) {
        const guildId = interaction.guildId;
        const cfg = config.getConfig(guildId);
        const group = interaction.options.getSubcommandGroup(false);
        const sub = interaction.options.getSubcommand();
        if (group === 'verify' && sub === 'ownership') return interaction.respond([]);
        if (!access.canUse(interaction,cfg,sub,group)) return interaction.respond([]);
        const manager=access.manager(interaction,cfg);

        const focused = String(interaction.options.getFocused()).toLowerCase();
        if (sub === 'create' && interaction.options.getFocused(true).name === 'package_id') {
            if(!manager)return interaction.respond([]);
            const approved = packages.list(guildId, 'approved')
                .filter((pkg) => delivery.hasDelivery(pkg) && (`${pkg.id}`.includes(focused) || pkg.name.toLowerCase().includes(focused)))
                .slice(0, 25);
            return interaction.respond(approved.map((pkg) => ({ name: `#${pkg.id} ${pkg.name} (${delivery.summary(pkg)})`.slice(0,100), value: pkg.id })));
        }
        const statuses = pool.listStatus(guildId);
        const relevant = (sub === 'release' ? statuses.filter((s) => s.reserved) : statuses).filter(s=>manager||access.canViewSlot(interaction,cfg,s));
        const filtered = relevant.filter((s) => s.gamePassId.includes(focused)).slice(0, 25);
        await interaction.respond(
            filtered.map((s) => ({ name: `${s.gamePassId}${s.reserved ? ` (reserved${s.note ? `: ${s.note}` : ''})` : ' (free)'}`.slice(0,100), value: s.gamePassId }))
        );
    },

    async execute(interaction) {
        const guildId = interaction.guildId;
        const cfg = config.getConfig(guildId);

        const sub = interaction.options.getSubcommand();
        const group = interaction.options.getSubcommandGroup(false);
        const isOwnershipCheck = group === 'verify' && sub === 'ownership';
        if (!access.canUse(interaction,cfg,sub,group)) {
            return interaction.reply({ content: sub==='release'?'Only Management Team and above can release payment reservations.':'This payment command requires the Designer Team or authorized management role.', ephemeral: true });
        }
        const manager=access.manager(interaction,cfg);

        if (isOwnershipCheck) {
            const assetType = interaction.options.getString('asset_type', true);
            const assetId = interaction.options.getString('asset_id', true).trim();
            const username = interaction.options.getString('username', true).trim();
            await interaction.deferReply();
            if (!/^\d+$/.test(assetId)) return interaction.editReply('Asset ID must contain numbers only.');

            const user = await roblox.resolveUsername(username);
            if (!user.success) return interaction.editReply({ content: user.reason === 'user_not_found' ? `No Roblox user was found for **${username}**.` : 'Roblox could not resolve that username right now. Try again shortly.', allowedMentions: { parse: [] } });

            const ownership = await roblox.checkAssetOwnership({ userId: user.id, assetId, assetType });
            if (!ownership.success) {
                return interaction.editReply({ content: ownership.reason === 'inventory_private' ? `Roblox did not allow an ownership check for **${user.name}**. The inventory may be private.` : 'Roblox could not complete the ownership check right now. Try again shortly.', allowedMentions: { parse: [] } });
            }

            const link = roblox.assetLink(assetId, assetType);
            const embed = buildOwnershipEmbed(cfg, { username: user.name, assetType, assetId, owned: ownership.owned, link });
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setLabel(assetType === 'gamepass' ? 'Open Game Pass' : 'Open Asset').setStyle(ButtonStyle.Link).setURL(link)
            );
            return interaction.editReply(withFooter({ embeds: [embed], components: [row], allowedMentions: { parse: [] } }));
        }

        if (!pool.getPoolIds().length) {
            return interaction.reply({ content: 'No payment game passes are configured. Add `PAYMENT_GAMEPASS_IDS=id1,id2,...` to `.env` and restart the bot.', ephemeral: true });
        }

        if (sub === 'status') {
            const statuses = pool.listStatus(guildId);
            const lines = statuses.map((s) => (s.reserved ? `🔒 \`${s.gamePassId}\` — reserved ${formatSince(s.reservedAt)}${s.note && access.canViewSlot(interaction,cfg,s) ? ` — ${s.note}` : ''}` : `🟢 \`${s.gamePassId}\` — free`));
            const text=lines.join('\n');
            return interaction.reply({ content: text.length<=1900?text:'Payment pool: '+statuses.filter(s=>!s.reserved).length+' free / '+statuses.length+' total. Use /payment verify link to find an accessible reservation.', ephemeral: true, allowedMentions:{parse:[]} });
        }

        if (sub === 'release') {
            const id = interaction.options.getString('gamepass_id', true);
            if(!pool.getPoolIds().includes(id))return interaction.reply({content:'That game pass is not in the configured payment pool.',ephemeral:true});
            const released = pool.release(guildId, id);
            return interaction.reply({ content: released ? `Released \`${id}\` back into the pool.` : `\`${id}\` wasn't reserved.`, ephemeral: true });
        }

        if (group === 'verify' && sub === 'link') {
            const id = interaction.options.getString('gamepass_id', true);
            const slot=pool.listStatus(guildId).find(s=>s.gamePassId===id);
            if(!slot||!access.canViewSlot(interaction,cfg,slot))return interaction.reply({content:'You can only retrieve payment links you created. Ask management for other reservations.',ephemeral:true});
            return interaction.reply(withFooter({ content: buildLinkMessage(cfg, id), components: [buildLinkButtons(cfg, id)],allowedMentions:{parse:[]} }));
        }

        if (sub === 'create') {
            if (!cfg.robloxUniverseId) {
                return interaction.reply({ content: 'No Roblox universe ID is configured. Set `ROBLOX_UNIVERSE_ID` in `.env` first (this is the game ID that owns your game passes).', ephemeral: true });
            }
            if (!process.env.ROBLOX_API_KEY && !process.env.ROBLOX_COOKIE) {
                return interaction.reply({ content: 'Neither `ROBLOX_API_KEY` nor `ROBLOX_COOKIE` is set in `.env`, so payment prices can\'t be changed.', ephemeral: true });
            }

            const price = interaction.options.getInteger('price', true);
            const packageId = interaction.options.getInteger('package_id');
            const customer = interaction.options.getUser('customer');
            const orderId = interaction.options.getInteger('order_id');
            const orderRecord=orderId?orders.findOrder(guildId,orderId):null;
            if(orderId && !orderRecord)return interaction.reply({content:'That tracked order ID does not exist.',flags:64});
            if(!Number.isSafeInteger(price)||price<1)return interaction.reply({content:'Payment price must be at least R$1.',ephemeral:true});
            if(!manager&&packageId)return interaction.reply({content:'Automatic package delivery links require management approval. You can still create normal customer payment links.',ephemeral:true});
            if(orderRecord && !access.canLinkOrder(interaction,cfg,orderRecord))return interaction.reply({content:'You can only link a payment to an order assigned to you.',ephemeral:true});
            if(orderRecord && orderRecord.status!=='Not Paid')return interaction.reply({content:'That order is not awaiting payment.',flags:64});
            if(orderRecord && customer && customer.id!==orderRecord.customerId)return interaction.reply({content:'Customer does not match the tracked order.',flags:64});
            if(!manager&&orderRecord&&Number.isFinite(orderRecord.price)&&orderRecord.price>0&&price!==orderRecord.price)return interaction.reply({content:'Use the tracked order price or ask management to update the quote first.',ephemeral:true});
            let packageRecord = null;
            if (packageId) {
                packageRecord = packages.find(guildId, packageId);
                if (!packageRecord || packageRecord.status !== 'approved') {
                    return interaction.reply({ content: 'That package does not exist or is not approved yet.', ephemeral: true });
                }
                if (!delivery.hasDelivery(packageRecord)) {
                    return interaction.reply({ content: 'That package has no deliverable files, text or links. Add delivery content before creating a payment link.', ephemeral: true });
                }
            }
            const discountCode = interaction.options.getString('discount_code');
            const note = interaction.options.getString('note') || `Requested by ${interaction.user.tag}`;

            let discount = null;
            let finalPrice = price;
            if (discountCode) {
                discount = discounts.preview(guildId, discountCode, price);
                if (!discount.success) {
                    const messages = { invalid: 'That discount code does not exist.', expired: 'That discount code has expired.', used_up: 'That discount code has reached its usage limit.' };
                    return interaction.reply({ content: messages[discount.reason] || 'That discount code cannot be used.', ephemeral: true });
                }
                finalPrice = discount.total;
                if (finalPrice < 1) return interaction.reply({ content: 'That discount makes the payment price less than R$1. Use a smaller discount or a higher subtotal.', ephemeral: true });
            }

            const gamePassId = pool.pickAvailable(guildId, note, undefined, {
                createdBy:interaction.user.id,
                requestedPrice:finalPrice,
                packageId: packageRecord?.id || null,
                customerDiscordId: customer?.id || orderRecord?.customerId || null,
                orderId: orderRecord?.id || null,
            });
            if (!gamePassId) {
                return interaction.reply({ content: 'Every payment game pass is currently reserved. Ask management to release an unused reservation, or check `/payment status`.', ephemeral: true });
            }

            await interaction.deferReply();
            const result = await roblox.updateGamePassPrice({ universeId: cfg.robloxUniverseId, gamePassId, price: finalPrice });

            if (!result.success) {
                pool.release(guildId, gamePassId); // don't hold a slot hostage for a failed update
                const reasons = {
                    no_credentials: 'No Roblox credentials configured.',
                    request_failed: `Roblox rejected the request${result.status ? ` (HTTP ${result.status})` : ''}: ${result.message || 'unknown error'}`,
                };
                return interaction.editReply(reasons[result.reason] || 'Failed to update the price. Check the bot console for details.');
            }

            if (discount) {
                const redeemed = discounts.redeem(guildId, discount.code, interaction.user.id, price);
                if (!redeemed.success) {
                    return interaction.editReply('The payment link was created, but the discount could not be recorded because it was redeemed by someone else or reached its limit. Ask an executive to verify the order.');
                }
            }

            return interaction.editReply(withFooter({ content: buildLinkMessage(cfg, gamePassId, finalPrice, discount ? { original: price, savings: discount.savings, code: discount.code } : null), components: [buildLinkButtons(cfg, gamePassId)],allowedMentions:{parse:[]} }));
        }
    },
};

function buildLinkMessage(cfg, gamePassId, price, discount = null) {
    const lines = [
        price !== undefined ? `Payment link ready — price set to **R$${price}**.` : `Payment link for \`${gamePassId}\`:`,
        discount ? `Discount **${discount.code}** applied: R$${discount.original} → R$${price} (saved R$${discount.savings}).` : null,
        roblox.gamePassLink(gamePassId),
    ].filter(Boolean);
    lines.push('', '**Need another way to purchase?** [Astra Customs Shop](https://www.roblox.com/games/102262993580557/Astra-Customs-Shop).');
    lines.push('For under-13 users: if Roblox restricts a purchase, contact staff and a parent or guardian to request a permitted purchasing option. Do not bypass age restrictions.');
    return lines.join('\n');
}

function buildLinkButtons(cfg, gamePassId) {
    const buttons = [
        new ButtonBuilder().setLabel('Payment Link').setStyle(ButtonStyle.Link).setURL(roblox.gamePassLink(gamePassId)),
        new ButtonBuilder().setLabel('Astra Customs Shop').setStyle(ButtonStyle.Link).setURL('https://www.roblox.com/games/102262993580557/Astra-Customs-Shop'),
        new ButtonBuilder().setCustomId('payment_friend_help').setLabel('How to Add a Roblox Friend').setStyle(ButtonStyle.Secondary)
    ];
    return new ActionRowBuilder().addComponents(buttons);
}
