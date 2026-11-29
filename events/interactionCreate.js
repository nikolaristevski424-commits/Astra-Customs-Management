const {editV2,asV2}=require('../utils/componentMessages');
const { withFooter } = require('../utils/footerBranding');
const {
    Events,
    MessageFlags,
    EmbedBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
    PermissionsBitField,
    AttachmentBuilder,
    OverwriteType,
} = require('discord.js');

const config = require('../utils/config');
const serverScope = require('../utils/serverScope');
const perms = require('../utils/permissions');
const orders = require('../utils/orders');
const jobsUtil = require('../utils/jobs');
const bundlesUtil = require('../utils/bundles');
const loaUtil = require('../utils/loa');
const tickets = require('../utils/tickets');
const { closeTicket } = require('../utils/ticketClosing');
const specialTickets = require('../utils/specialTickets');
const {isTicketPanel}=require('../utils/ticketEntryGuard');
const ticketCards = require('../utils/ticketCards');
const ticketTransfer = require('../utils/ticketTransfer');
const {isOwner}=require('../utils/ownership');
const orderCategories = require('../utils/orderCategories');
const SUPPORT_REVIEW_ROLE_ID='1497415634915561603';
const packagesUtil = require('../utils/packages');
const payoutRequestsUtil = require('../utils/payoutRequests');
const releasesUtil = require('../utils/releases');
const giveawaysUtil = require('../utils/giveaways');
const qualityControlUtil = require('../utils/qualityControl');
const { isExecutive } = require('../utils/env');
const { disableAllButtons } = require('../utils/components');

const orderCmd = require('../commands/order');
const orderFlow = require('../utils/orderFlow');
const orderProgress=require('../utils/orderProgress');
const bundleCmd = require('../commands/bundle');
const packageCmd = require('../commands/package');
const qcCmd = require('../commands/qc');
const payoutCmd = require('../commands/payout');
const releaseCmd = require('../commands/release');
const giveawayCmd = require('../commands/giveaway');
const loaCmd = require('../commands/loa');
const quoteCmd = require('../commands/quote');
const textCmd = require('../commands/text');
const activityUtil = require('../utils/activity');
const activityCmd = require('../commands/activity');
const deadchatCmd = require('../commands/deadchat');
const applicationStatus = require('../utils/applicationStatus');
const {questionsFor}=require('../utils/applicationQuestions');

module.exports = {
    name: Events.InteractionCreate,
    async execute(interaction) {
        try {
            // Stop ALL shop commands, old buttons, and modals in non-Astra guilds.
            // The /servers command is available only inside the official guild.
            if (interaction.guildId && !serverScope.isAstraGuild(interaction.guildId)) {
                if (interaction.isRepliable?.()) {
                    await interaction.reply({
                        content:'Astra Customs Management is only available in the official Astra Customs server.',
                        flags:MessageFlags.Ephemeral
                    }).catch(()=>{});
                }
                return;
            }
            if (interaction.customId?.startsWith('hb:') && (interaction.isButton() || interaction.isStringSelectMenu() || interaction.isModalSubmit())) return await require('../commands/handbook').handle(interaction);
            if (interaction.isChatInputCommand()) return await handleSlash(interaction);
            if (interaction.isAutocomplete()) return await handleAutocomplete(interaction);
            if (interaction.isButton()) return await handleButton(interaction);
            if (interaction.isStringSelectMenu()) return await handleSelect(interaction);
            if (interaction.isModalSubmit()) return await handleModal(interaction);
        } catch (err) {
            if(err?.code===10062 || err?.code===40060){console.warn('[interactionCreate] Interaction expired or already acknowledged:',interaction.customId||interaction.commandName);return;}
            console.error('[interactionCreate] Unhandled error:', {code:err?.code,status:err?.status,message:String(err?.message||'Unknown error').replace(/https?:\/\/\S+/g,'[redacted URL]').slice(0,600)});
            const payload = { content: 'Something went wrong handling that. Check the bot console.', flags: MessageFlags.Ephemeral };
            if (interaction.deferred || interaction.replied) {
                await interaction.followUp(payload).catch(() => {});
            } else if (interaction.isRepliable?.()) {
                await interaction.reply(payload).catch(() => {});
            }
        }
    },
};

async function handleSlash(interaction) {
    const command = interaction.client.commands.get(interaction.commandName);
    if (!command) return;
    await command.execute(interaction);
}

async function handleAutocomplete(interaction) {
    const command = interaction.client.commands.get(interaction.commandName);
    if (!command?.autocomplete) return;
    await command.autocomplete(interaction);
}

function supportTicketModal(){
    const modal=new ModalBuilder().setCustomId('ticket_open_modal').setTitle('Support Ticket');
    const reason=new TextInputBuilder().setCustomId('reason')
        .setLabel('What do you need help with?')
        .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000);
    modal.addComponents(new ActionRowBuilder().addComponents(reason));
    return modal;
}

async function handleSelect(interaction) {
    if(interaction.customId==='sponsor_calculator_ping'){
        const ping=interaction.values?.[0];
        if(!['here','everyone'].includes(ping))return interaction.reply({content:'Choose a valid ping.',flags:MessageFlags.Ephemeral});
        return interaction.update(require('../utils/sponsoredQueue').calculatorPayload(interaction.guildId,ping));
    }
    if(interaction.customId==='astra_ticket_type'){
        if(!isTicketPanel(interaction.message,interaction.client?.user?.id))
            return interaction.reply({
                content:'Please open tickets using the dedicated **Tickets** panel in <#1497580809752805456>. Ticket options on older order or status posts are no longer available.',
                flags:MessageFlags.Ephemeral
            });
        const selected=interaction.values?.[0];
        if(selected==='support')return interaction.showModal(supportTicketModal());
        if(selected==='management')return interaction.showModal(specialTickets.form('management'));
        if(selected==='report')return interaction.showModal(specialTickets.form('report'));
        if(selected==='marketplace')return interaction.showModal(specialTickets.form('marketplace'));
        return interaction.reply({content:'Unknown ticket type. Please choose a listed option.',flags:MessageFlags.Ephemeral});
    }
    if(interaction.customId==='astra_order_type')return orderFlow.category(interaction);
    if(interaction.customId.startsWith('astra_order_item_'))return orderFlow.item(interaction);
    const { customId } = interaction;

    if (customId.startsWith('quote_sel_')) {
        return quoteCmd.handleSelect(interaction);
    }
}

async function handleButton(interaction) {
    const { customId } = interaction;
    if(customId==='sponsor_calculator')return interaction.reply({...require('../utils/sponsoredQueue').calculatorPayload(interaction.guildId),flags:MessageFlags.IsComponentsV2|MessageFlags.Ephemeral});
    if(customId.startsWith('academy:')) return require('../commands/training').handleAnswer(interaction);
    if(customId.startsWith('deadchat_vote_')||customId.startsWith('community_vote_')) return deadchatCmd.handleVote(interaction);

    const guildId = interaction.guildId;
    const cfg = config.getConfig(guildId);

    if (customId.startsWith('activity_react_')) {
        const id = customId.replace('activity_react_', '');
        const record = activityUtil.find(guildId, id);
        if (!record) return interaction.reply({ content: 'This activity check no longer exists.', ephemeral: true });
        if (record.status === 'completed' || Date.now() >= (record.deadlineAt || record.createdAt + activityUtil.CHECK_DURATION_MS)) {
            return interaction.reply({ content: 'This activity check is closed. Responses were due within 24 hours of posting.', ephemeral: true });
        }
        const isEligible = record.targetIds
            ? record.targetIds.includes(interaction.user.id)
            : interaction.member.roles.cache.has(record.roleId);
        if (!isEligible) return interaction.reply({ content: 'Only members who had the selected role when this check was posted can react.', ephemeral: true });
        if (record.voterIds.includes(interaction.user.id)) return interaction.reply({ content: 'You have already counted your activity on this check.', ephemeral: true });

        const updated = activityUtil.addVote(guildId, id, interaction.user.id);
        if (!updated) return interaction.reply({ content: 'This activity check is closed.', ephemeral: true });
        const memberCount = record.targetIds?.length || 0;
        await interaction.update(editV2({ embeds: [activityCmd.buildEmbed(cfg, updated, memberCount)], components: [activityCmd.buildRow(updated)] },interaction.message,cfg));
        return;
    }

    if(customId.startsWith('order_stage_')){
      const match=customId.match(/^order_stage_(\d+)_(paid|working|completed|delivered|cancelled)$/);
      if(!match)return interaction.reply({content:'Invalid order action.',flags:MessageFlags.Ephemeral});
      const order=orders.findOrder(guildId,match[1]),target=orderProgress.TARGETS[match[2]];
      if(!order)return interaction.reply({content:'This order no longer exists.',flags:MessageFlags.Ephemeral});
      if(!orderProgress.authorized(interaction.member,cfg,target,order))return interaction.reply({content:'You do not have permission to make this status change.',flags:MessageFlags.Ephemeral});
      if(!orderProgress.canTransition(order.status,target))return interaction.reply({content:'This action is no longer available. Order status is '+order.status,flags:MessageFlags.Ephemeral});
      await interaction.deferReply({flags:MessageFlags.Ephemeral});
      try{
        await orderProgress.setStatus(interaction.client,guildId,cfg,order,target,{actorId:interaction.user.id,note:'Updated through staff order controls'});
        return interaction.editReply('Order **#'+order.id+'** moved to **'+target+'**. Customer and order panel updated.');
      }catch(error){return interaction.editReply('Failed to update order: '+error.message);}
    }
    // ---- Order paid/void/unvoid ----
    if (customId.startsWith('order_paid_') || customId.startsWith('order_void_') || customId.startsWith('order_unvoid_')) {
        if (!perms.isManager(interaction.member, cfg)) return interaction.reply({ content: 'Only managers can change payment/void states.',flags:MessageFlags.Ephemeral });

        const id = customId.split('_').pop();
        const order = orders.findOrder(guildId, id);
        if (!order) return interaction.reply({ content: 'That order no longer exists.', ephemeral: true });

        const newStatus = customId.startsWith('order_paid_') ? 'Paid' : customId.startsWith('order_void_') ? 'Void' : 'Not Paid';
        const updated = orders.updateOrder(guildId, id, { status: newStatus,statusUpdatedAt:Date.now() });
        await orderProgress.refresh(interaction.client,guildId,cfg,updated);

        await interaction.update(withFooter({ embeds: [orderCmd.orderEmbed(cfg, updated)], components: [new ActionRowBuilder().addComponents(orderCmd.orderButtons(updated))] }));
        if (newStatus === 'Void') await interaction.followUp({ content: `Order **#${id}** has been marked **VOIDED** by <@${interaction.user.id}>.`, allowedMentions: { users: [interaction.user.id] } });
        return;
    }

    // ---- Job queue: Send Images / Request / Delete ----
    if (customId.startsWith('job_sendimages_') || customId.startsWith('job_request_') || customId.startsWith('job_delete_')) {
        const parts = customId.split('_');
        const instanceNum = parts.pop();
        const orderNumber = parts.pop();
        const found = jobsUtil.findInstance(guildId, orderNumber, instanceNum);
        if (!found) return interaction.reply({ content: 'That job instance no longer exists.', ephemeral: true });
        const { job, instance } = found;

        if (customId.startsWith('job_sendimages_')) {
            if (!perms.isStaff(interaction.member, cfg)) return interaction.reply({ content: 'You do not have permission to do that.', ephemeral: true });
            if (!job.images.length) return interaction.reply({ content: 'No reference images were attached to this order.', ephemeral: true });
            return interaction.reply({ content: `Reference images for Order ${job.orderNumber}:\n${job.images.join('\n')}`, ephemeral: true });
        }

        if (customId.startsWith('job_delete_')) {
            if (!perms.isStaff(interaction.member, cfg) && interaction.user.id !== job.addedBy) {
                return interaction.reply({ content: 'You do not have permission to delete this.', ephemeral: true });
            }
            jobsUtil.deleteInstance(guildId, orderNumber, instanceNum);
            return interaction.update(withFooter({ content: `Instance ${instanceNum} of Order ${orderNumber} deleted.`, embeds: [], components: [] }));
        }

        if (customId.startsWith('job_request_')) {
            if (job.designerRoleId && !interaction.member.roles.cache.has(job.designerRoleId)) {
                return interaction.reply({ content: `Only <@&${job.designerRoleId}>s can request this order.`, ephemeral: true });
            }
            if (instance.status !== 'open') {
                return interaction.reply({ content: 'This instance is no longer open — someone else may have just requested it.', ephemeral: true });
            }

            jobsUtil.updateInstance(guildId, orderNumber, instanceNum, { status: 'pending', requesterId: interaction.user.id });

            const targetChannelId = cfg.orderRequestsChannelId || interaction.channelId;
            const reviewChannel = await interaction.client.channels.fetch(targetChannelId).catch(() => null);
            if (reviewChannel) {
                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId(`jobreq_accept_${orderNumber}_${instanceNum}`).setLabel('Assign Designer').setEmoji('✅').setStyle(ButtonStyle.Success),
                    new ButtonBuilder().setCustomId(`jobreq_deny_${orderNumber}_${instanceNum}`).setLabel('Deny').setStyle(ButtonStyle.Danger),
                );
                await reviewChannel.send(withFooter({
                    content: `<@${interaction.user.id}> is requesting Order ${orderNumber} (instance ${instanceNum}/${job.instances.length}, **${job.type}**).`,
                    components: [row],
                    allowedMentions: { parse: [] },
                }));
            }

            return interaction.reply({ content: `Request sent for Order ${orderNumber}. A supervisor will review it shortly.`, ephemeral: true });
        }
    }

    // ---- Job queue: supervisor accept/deny a request ----
    if (customId.startsWith('jobreq_accept_') || customId.startsWith('jobreq_deny_')) {
        if (!perms.isStaff(interaction.member, cfg)) return interaction.reply({ content: 'You do not have permission to do that.', ephemeral: true });

        const parts = customId.split('_');
        const instanceNum = parts.pop();
        const orderNumber = parts.pop();
        const found = jobsUtil.findInstance(guildId, orderNumber, instanceNum);
        if (!found) {
            const disabled = disableAllButtons(interaction.message.components);
            await interaction.update(withFooter({ components: disabled }));
            return interaction.followUp({ content: 'That job instance no longer exists.', ephemeral: true });
        }

        const { instance } = found;
        const approve = customId.startsWith('jobreq_accept_');
        const requesterId = instance.requesterId;

        jobsUtil.updateInstance(guildId, orderNumber, instanceNum, approve ? { status: 'claimed', designerId: requesterId } : { status: 'open', requesterId: null });

        const disabled = disableAllButtons(interaction.message.components);
        const e=new EmbedBuilder().setColor(approve?0x2caa80:0xe05252)
          .setTitle('Astra Customs | Designer Request '+(approve?'Approved':'Denied'))
          .setDescription('**Order #'+orderNumber+' · Instance '+instanceNum+'**\n'+(approve?'✅ The designer has been assigned.':'❌ The request was declined; the job is open for other designers.'))
          .addFields({name:'Requested by',value:'<@'+requesterId+'>',inline:true},{name:'Reviewed by',value:'<@'+interaction.user.id+'>',inline:true})
          .setTimestamp();
        await interaction.update(withFooter({content:null,embeds:[e],components:disabled,allowedMentions:{parse:[]}}));
        return;
    }

    // ---- Bundle approve/deny ----
    if (customId.startsWith('bundle_approve_') || customId.startsWith('bundle_deny_')) {
        if (!perms.isManager(interaction.member, cfg)) return interaction.reply({ content: 'You do not have permission to do that.', ephemeral: true });

        const id = customId.split('_').pop();
        const record = bundlesUtil.find(guildId, id);
        if (!record) return interaction.reply({ content: 'That bundle request no longer exists.', ephemeral: true });

        const approve = customId.startsWith('bundle_approve_');
        if(record.status!=='Pending')return interaction.reply({content:'This bundle was already reviewed.',flags:MessageFlags.Ephemeral});
        const updated = bundlesUtil.updateStatus(guildId, id, approve ? 'Approved' : 'Denied',{decidedBy:interaction.user.id,decidedAt:Date.now()});

        const embed = bundleCmd.buildEmbed(cfg, updated);
        const buttons = bundleCmd.buildButtons(updated);
        await interaction.update(withFooter({ embeds: [embed], components: buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [] }));

        return;
    }

    // ---- Package approve/deny ----
    if (customId.startsWith('package_approve_') || customId.startsWith('package_deny_')) {
        if (!perms.isManager(interaction.member, cfg)) return interaction.reply({ content: 'You do not have permission to do that.', ephemeral: true });

        const id = customId.split('_').pop();
        const pkg = packagesUtil.find(guildId, id);
        if (!pkg) return interaction.reply({ content: 'That package no longer exists.', ephemeral: true });

        const approve = customId.startsWith('package_approve_');
        if(pkg.status!=='pending')return interaction.reply({content:'This package was already reviewed.',flags:MessageFlags.Ephemeral});
        const updated = packagesUtil.updateStatus(guildId, id, approve ? 'approved' : 'denied', { decidedBy: interaction.user.id,decidedAt:Date.now() });

        const container = packageCmd.buildPackageContainer(cfg, updated);
        const buttons = packageCmd.buildReviewButtons(updated);
        await interaction.update(withFooter({ components: buttons.length ? [container, new ActionRowBuilder().addComponents(buttons)] : [container] }));
        return;
    }

    // ---- Package: executive-only price edit (opens a modal) ----
    if (customId.startsWith('package_editprice_')) {
        if (!isExecutive(interaction.member)) {
            return interaction.reply({ content: 'Changing a package price is restricted to the executive team.', ephemeral: true });
        }
        const id = customId.replace('package_editprice_', '');
        const pkg = packagesUtil.find(guildId, id);
        if (!pkg) return interaction.reply({ content: 'That package no longer exists.', ephemeral: true });

        const modal = new ModalBuilder().setCustomId(`package_editprice_modal_${id}_${interaction.message.channelId}_${interaction.message.id}`).setTitle(`Edit price — ${pkg.name}`.slice(0, 45));
        const priceInput = new TextInputBuilder().setCustomId('price').setLabel('New price (Robux)').setStyle(TextInputStyle.Short).setRequired(true).setValue(`${pkg.price}`);
        modal.addComponents(new ActionRowBuilder().addComponents(priceInput));
        return interaction.showModal(modal);
    }

    // ---- Payout request: decide / try auto-send ----
    if (customId.startsWith('payout_markpaid_') || customId.startsWith('payout_deny_')) {
        if (!isExecutive(interaction.member)) {
            return interaction.reply({ content: 'This is restricted to the executive team.', ephemeral: true });
        }

        const id = customId.split('_').pop();
        const record = payoutRequestsUtil.find(guildId, id);
        if (!record) return interaction.reply({ content: 'That payout request no longer exists.', ephemeral: true });
        if (record.status !== 'Pending') return interaction.reply({ content: `This payout request is already **${record.status}**.`, ephemeral: true });

        const decision = customId.startsWith('payout_markpaid_') ? 'paid' : 'deny';
        const modal = new ModalBuilder()
            .setCustomId(`payout_decision_modal_${decision}_${id}_${interaction.channelId}_${interaction.message.id}`)
            .setTitle(decision === 'paid' ? 'Confirm Payout Payment' : 'Deny Payout Request');
        const reason = new TextInputBuilder()
            .setCustomId('reason')
            .setLabel(decision === 'paid' ? 'Payment confirmation / reason' : 'Reason for denial')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(1000);
        modal.addComponents(new ActionRowBuilder().addComponents(reason));
        return interaction.showModal(modal);
    }

    if (customId.startsWith('payout_autosend_')) {
        if (!isExecutive(interaction.member)) {
            return interaction.reply({ content: 'This is restricted to the executive team.', ephemeral: true });
        }
        const id = customId.split('_').pop();
        const record = payoutRequestsUtil.find(guildId, id);
        if (!record) return interaction.reply({ content: 'That payout request no longer exists.', ephemeral: true });
        if (record.status !== 'Pending') return interaction.reply({ content: `This payout request is already **${record.status}**.`, ephemeral: true });
        if (!cfg.robloxGroupId || !process.env.ROBLOX_COOKIE) {
            return interaction.reply({ content: 'Auto-send needs `ROBLOX_GROUP_ID` and `ROBLOX_COOKIE` set in `.env`. Send this one manually instead.', ephemeral: true });
        }
        const robloxUserId = record.robloxId;
        if (!robloxUserId) {
            return interaction.reply({ content: 'No Roblox user ID was given with this request — can\'t auto-send. Send it manually and click Mark Paid.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });
        const roblox = require('../utils/roblox');
        const result = await roblox.payoutGroupRobux({ groupId: cfg.robloxGroupId, robloxUserId, amount: record.amount });

        if (!result.success) {
            const reasons = {
                no_credentials: 'No Roblox cookie configured.',
                csrf_failed: 'Could not obtain a CSRF token from Roblox — the cookie may be expired.',
                challenge_required: result.message,
                request_failed: `Roblox rejected the request: ${result.message || 'unknown error'}`,
            };
            return interaction.editReply(`Auto-send failed: ${reasons[result.reason] || 'unknown error'}. This request is still pending — send it manually and click Mark Paid.`);
        }

        const updated = payoutRequestsUtil.updateStatus(guildId, id, 'Paid', {
            paidBy: interaction.user.id,
            paidAt: Date.now(),
            autoSent: true,
            decisionReason: 'Automatically sent through Roblox group payouts.',
        });
        const row = new ActionRowBuilder().addComponents(payoutCmd.buildButtons(updated));
        try {
            await interaction.message.edit(editV2({ embeds: [payoutCmd.buildEmbed(cfg, updated)], components: payoutCmd.buildButtons(updated).length ? [row] : [] },interaction.message,cfg));
        } catch (error) {
            console.error(`[payout] Auto-send succeeded for request #${id}, but its message could not be updated:`, error);
        }
        await interaction.editReply(`Auto-sent R$${record.amount} to Roblox user \`${robloxUserId}\` and marked this request Paid.`);
        return;
    }

    // ---- Release: React toward the reaction goal ----
    if (customId.startsWith('release_react_')) {
        const id = customId.replace('release_react_', '');
        const release = releasesUtil.find(guildId, id);
        if (!release) return interaction.reply({ content: 'This release no longer exists.', ephemeral: true });
        if (release.status === 'reached') return interaction.reply({ content: 'This goal has already been reached!', ephemeral: true });
        if (release.reactedUserIds.includes(interaction.user.id)) return interaction.reply({ content: 'You already reacted to this one!', ephemeral: true });

        const updated = releasesUtil.addReaction(guildId, id, interaction.user.id);

        if (updated.reactedUserIds.length >= updated.goal) {
            releasesUtil.updateStatus(guildId, id, 'reached');
            const finalRelease = releasesUtil.find(guildId, id);
            await interaction.update(withFooter({ embeds: [releaseCmd.buildEmbed(cfg, finalRelease)], components: [] }));

            if(finalRelease.text){
                const chunks=finalRelease.text.match(/[\s\S]{1,1700}/g)||[];
                await interaction.channel.send({content:'🎉 **Free release unlocked!** '+finalRelease.title,allowedMentions:{parse:[]}});
                for(const chunk of chunks) await interaction.channel.send({content:'\`\`\`\n'+chunk.replace(/\`\`\`/g,'\` \` \`')+'\n\`\`\`',allowedMentions:{parse:[]}});
                return;
            }
            // Re-download and re-post the file fresh so the download isn't tied to a
            // potentially-expiring original attachment URL.
            try {
                const buffer = await releaseCmd.downloadFile(finalRelease.fileUrl);
                const file = new AttachmentBuilder(buffer, { name: finalRelease.fileName });
                await interaction.channel.send({
                    content: '<@&1511583479240986674> 🎉 Goal reached! The free release is unlocked. Download below:',
                    files: [file],
                    allowedMentions: { roles: ['1511583479240986674'] },
                });
            } catch (err) {
                console.error('[release] Failed to re-post file:', err.message);
                await interaction.channel.send({
                    content: `<@&1511583479240986674> 🎉 Goal reached! Download: ${finalRelease.fileUrl}`,
                    allowedMentions: { roles: ['1511583479240986674'] },
                }).catch(() => {});
            }
            return;
        }

        await interaction.update(withFooter({ embeds: [releaseCmd.buildEmbed(cfg, updated)], components: [releaseCmd.buildRow(updated)] }));
        return;
    }

    // ---- Would You Rather: pick a side (no persistence, just a fun ack) ----
    if (customId === 'wyr_a' || customId === 'wyr_b') {
        return interaction.reply({ content: `You picked **Option ${customId === 'wyr_a' ? 'A' : 'B'}**! 🎉`, ephemeral: true });
    }

    // ---- Giveaway: enter or leave ----
    if (customId.startsWith('giveaway_enter_') || customId.startsWith('giveaway_leave_')) {
        const leaving = customId.startsWith('giveaway_leave_');
        const id = customId.replace(/^giveaway_(enter|leave)_/, '');
        const giveaway = giveawaysUtil.find(guildId, id);
        if (!giveaway) return interaction.reply({ content: 'This giveaway no longer exists.', flags: MessageFlags.Ephemeral });
        if (giveaway.status !== 'active' || Date.now() >= giveaway.endsAt) {
            return interaction.reply({ content: 'This giveaway has already ended.', flags: MessageFlags.Ephemeral });
        }
        const entered = giveaway.entrantIds.includes(interaction.user.id);
        if (leaving && !entered) {
            return interaction.reply({ content: 'You are not entered in this giveaway.', flags: MessageFlags.Ephemeral });
        }
        if (!leaving && entered) {
            return interaction.reply({ content: 'You are already entered. You can select **Leave Giveaway** to withdraw.', flags: MessageFlags.Ephemeral });
        }
        // Acknowledge before Discord's 3-second interaction deadline.
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const updated = leaving
            ? giveawaysUtil.removeEntrant(guildId, id, interaction.user.id)
            : giveawaysUtil.addEntrant(guildId, id, interaction.user.id);
        if (!updated) return interaction.editReply('This giveaway is no longer available.');
        const odds = giveawaysUtil.oddsPercent(updated.entrantIds.length, updated.winnerCount);
        await interaction.editReply(leaving
            ? 'You left the giveaway for **'+giveaway.prize+'**. Your entry has been removed.'
            : 'You entered the giveaway for **'+giveaway.prize+'**! Current odds: **'+(odds===null?'N/A':odds.toFixed(2)+'%')+'** (may change as others join or leave).');
        await interaction.message.edit(editV2({embeds:[giveawayCmd.buildEmbed(cfg,updated)],components:[giveawayCmd.buildRow(updated)]},interaction.message,cfg)).catch(error=>console.warn('[giveaway] Could not refresh the public giveaway display:',error.message));
        return;
    }

    // ---- LOA approve/deny ----
    if (customId.startsWith('loa_approve_') || customId.startsWith('loa_deny_')) {
        if (!perms.isHR(interaction.member, cfg)) return interaction.reply({ content: 'You do not have permission to do that.', ephemeral: true });

        const id = customId.replace('loa_approve_', '').replace('loa_deny_', '');
        const record = loaUtil.get(guildId, id);
        if (!record) return interaction.reply({ content: 'That LOA request no longer exists.', ephemeral: true });

        const approve = customId.startsWith('loa_approve_');
        loaUtil.setStatus(guildId, id, approve ? 'approved' : 'denied', { decidedBy: interaction.user.id, decidedAt: Date.now() });

        if (approve && cfg.loaRoleId) {
            const member = await interaction.guild.members.fetch(record.userId).catch(() => null);
            if (member) await member.roles.add(cfg.loaRoleId).catch(() => null);
        }

        const disabled = disableAllButtons(interaction.message.components);
        await interaction.update(withFooter({ components: disabled }));
        await interaction.followUp({ content: `LOA \`${id}\` ${approve ? 'approved' : 'denied'} by <@${interaction.user.id}>.`, allowedMentions: { parse: [] } });
        return;
    }

    if(customId==='payment_friend_help'){
        return interaction.reply({flags:MessageFlags.Ephemeral,content:'**Adding a Roblox friend**\n1. Sign in to Roblox.\n2. Search for the owner’s verified Roblox username (ask staff for the correct account).\n3. Open that user profile and select **Add Friend**.\n4. Wait for them to accept.\n\nA friendship does not override age or purchase restrictions. If Roblox blocks the transaction, follow Roblox guidance or ask a parent/guardian and staff for an approved option. Never send your password or security codes.'});
    }
    // ---- Guidelines panel sub-buttons ----
    if (customId.startsWith('guidelines_view_')) {
        const type = customId.replace('guidelines_view_', '');
        return interaction.reply({ content: cfg.text[type] || 'Nothing has been set yet.', ephemeral: true });
    }

    // ---- Dashboard: Help (open ticket) ----
    if(customId==='order_open') return orderFlow.start(interaction);

    // Older published panels may still show ticket buttons until refreshed.
    // Never let those older buttons open tickets outside the Tickets panel.
    if (['management_ticket_open','report_ticket_open','help_ticket_open'].includes(customId)){
        if(!isTicketPanel(interaction.message,interaction.client?.user?.id))
            return interaction.reply({
                content:'Tickets must be opened from the **Tickets** panel in <#1497580809752805456>.',
                flags:MessageFlags.Ephemeral
            });
        if(customId==='management_ticket_open')return interaction.showModal(specialTickets.form('management'));
        if(customId==='report_ticket_open')return interaction.showModal(specialTickets.form('report'));
        return interaction.showModal(supportTicketModal());
    }

    // ---- Dashboard: staff/designer applications ----
    if (/^application_(staff|designer|moderator|partnership)_open$/.test(customId)) {
        const type=customId.split('_')[1];
        const questions=questionsFor(type);
        if (!questions || !applicationStatus.APPLICATIONS[type])
            return interaction.reply({content:'Unknown application type.',flags:MessageFlags.Ephemeral});
        if (applicationStatus.getStatus(cfg,type)==='closed')
            return interaction.reply({content:'**'+applicationStatus.APPLICATIONS[type].name+'** applications are closed.',flags:MessageFlags.Ephemeral});
        const modal=new ModalBuilder().setCustomId('application_'+type+'_modal')
            .setTitle((applicationStatus.APPLICATIONS[type].name+' Application').slice(0,45));
        modal.addComponents(...questions.map(q=>{
            const input=new TextInputBuilder().setCustomId(q.id).setLabel(q.label)
                .setStyle(q.short?TextInputStyle.Short:TextInputStyle.Paragraph)
                .setRequired(true).setMaxLength(q.max);
            if(q.id==='why_moderator'||q.id==='partner_role'||q.id==='partner_growth')
                input.setPlaceholder('Please write at least two full sentences.');
            if(q.id==='partner_ideas')
                input.setPlaceholder('1. ...  2. ...  3. ...');
            return new ActionRowBuilder().addComponents(input);
        }));
        return interaction.showModal(modal);
    }

    // ---- Application accept/deny ----
    if (customId.startsWith('app_accept_') || customId.startsWith('app_deny_')) {
        const canReview = perms.isAdmin(interaction.member) || cfg.applicationReviewerRoleIds.some((roleId) => interaction.member.roles.cache.has(roleId));
        if (!canReview) return interaction.reply({ content: 'Only the configured application reviewers can decide applications.', ephemeral: true });

        const accept = customId.startsWith('app_accept_');
        const [, , type, applicantId] = customId.split('_');
        const modal = new ModalBuilder()
            .setCustomId(`app_decision_modal_${accept ? 'accept' : 'deny'}_${type}_${applicantId}_${interaction.channelId}_${interaction.message.id}`)
            .setTitle(`${accept ? 'Accept' : 'Deny'} ${applicationStatus.APPLICATIONS[type]?.name || 'Application'}`.slice(0,45));
        const reason = new TextInputBuilder()
            .setCustomId('reason')
            .setLabel(accept ? 'Reason for acceptance' : 'Reason for denial')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(1000);
        modal.addComponents(new ActionRowBuilder().addComponents(reason));
        return interaction.showModal(modal);
    }

    // ---- Ticket claim/close ----
    if(customId.startsWith('ticket_force_unclaim_')){
        const channelId=customId.slice('ticket_force_unclaim_'.length);
        if(interaction.channelId!==channelId)return interaction.reply({content:'Use this control inside its own ticket.',flags:MessageFlags.Ephemeral});
        const ticket=await tickets.getOrRecover(guildId,channelId,interaction.client,cfg,interaction.channel);
        if(!ticket||ticket.closedAt||ticket.closingAt)return interaction.reply({content:'This ticket is not active.',flags:MessageFlags.Ephemeral});
        if(interaction.user.id===ticket.userId||(!isOwner(interaction)&&!perms.isManager(interaction.member,cfg)))return interaction.reply({content:'Only management or ownership may force unclaim a ticket.',flags:MessageFlags.Ephemeral});
        await interaction.deferReply({flags:MessageFlags.Ephemeral});
        const latest=tickets.get(guildId,channelId);
        if(!latest||latest.closedAt||latest.closingAt)return interaction.editReply('This ticket is no longer active.');
        const order=latest.orderId?orders.findOrder(guildId,latest.orderId):null;
        if(latest.orderId&&!order)return interaction.editReply('Linked order not found; no assignment was changed.');
        if(!latest.claimedBy&&!order?.designerId)return interaction.editReply('This ticket is already unclaimed.');
        const previous=latest.claimedBy||order?.designerId;
        const updated=tickets.update(guildId,channelId,{claimedBy:null,claimedAt:null,unclaimedBy:interaction.user.id,unclaimedAt:Date.now(),previousAssignee:previous});
        try{
            if(order){const record=orders.updateOrder(guildId,order.id,{designerId:null});await orderProgress.refresh(interaction.client,guildId,cfg,record);}
            else if(!await ticketTransfer.refreshCard(interaction.channel,{...updated,guildId},cfg,interaction.client.user.id))return interaction.editReply('Assignment cleared. Original card not found; use /ticket refresh.');
        }catch(error){return interaction.editReply('Assignment cleared, but the card could not be refreshed: '+error.message);}
        return interaction.editReply('Ticket force unclaimed. It is available for reassignment.');
    }
    if (customId.startsWith('ticket_claim_')) {
        const channelId = customId.replace('ticket_claim_', '');
        const ticket = await tickets.getOrRecover(guildId,channelId,interaction.client,cfg,interaction.channel);
        const authorizedToClaim=perms.isTicketStaff(interaction.member,cfg)||perms.isManager(interaction.member,cfg)||perms.isStaff(interaction.member,cfg)||
            (ticket?.staffRoleIds||[]).some(roleId=>interaction.member.roles.cache.has(roleId));
        if(!authorizedToClaim)return interaction.reply({content:'Only the assigned service designers or ticket staff can claim this order.',flags:MessageFlags.Ephemeral});
        if (!ticket || ticket.closedAt || interaction.channelId !== channelId) return interaction.reply({ content: 'This ticket is no longer open or tracked.', ephemeral: true });
        if(ticket.claimedBy)return interaction.reply({content:'This ticket is already claimed by <@'+ticket.claimedBy+'>.',flags:MessageFlags.Ephemeral});
        await interaction.deferReply({flags:MessageFlags.Ephemeral});
        const updated = tickets.update(guildId, channelId, { claimedBy: interaction.user.id, claimedAt: Date.now() });
        if(specialTickets.routing(updated.type)){
            try{await ticketTransfer.refreshCard(interaction.channel,{...updated,guildId},cfg,interaction.client.user.id);}
            catch(error){return interaction.editReply('Ticket claimed, but its original card could not be updated.');}
            return interaction.editReply('Ticket successfully claimed.');
        }
        if(updated.type==='order' && updated.orderId){ const record=orders.updateOrder(guildId,updated.orderId,{designerId:interaction.user.id}); await orderProgress.refresh(interaction.client,guildId,cfg,record); }
        const embed = ticket.type === 'order'
            ? {
                  title: 'New Order',
                  description: 'Please send any references in this channel. A designer will review your request as soon as possible.',
                  color: 0x2d2d31,
                  fields: [
                      { name: 'Product', value: ticket.product, inline: false },
                      { name: 'Deadline', value: ticket.deadline, inline: true },
                      { name: 'Budget', value: ticket.budget, inline: true },
                      { name: 'Order Information', value: ticket.details, inline: false },
                      { name: 'Claimed by', value: `<@${updated.claimedBy}>`, inline: true },
                  ],
                  footer: { text: `Order ticket • claimed by ${interaction.user.tag}` },
              }
            : {
                  title: 'Support Ticket',
                  description: updated.reason,
                  color: 0x2d2d31,
                  fields: [
                      { name: 'Opened by', value: `<@${updated.userId}>`, inline: true },
                      { name: 'Claimed by', value: `<@${updated.claimedBy}>`, inline: true },
                  ],
                  footer: { text: `Ticket ID: ${channelId}` },
              };
        if(updated.type==='order' && updated.orderId)return interaction.editReply('Order claimed. Your assignment is now visible on the order progress panel.');
        if(updated.type==='support' && (interaction.message.flags?.has?.(MessageFlags.IsComponentsV2) ||
           interaction.message.components?.some?.(c=>(c.toJSON?.()||c).type===17))){
           await interaction.message.edit(ticketCards.ticket(cfg,{
             type:'support',channelId,userId:updated.userId,
             reason:updated.reason,claimedBy:updated.claimedBy
           }));
           return interaction.editReply('Support ticket claimed. The card now shows its assigned staff member.');
        }
        await interaction.message.edit(withFooter({embeds:[embed],components:interaction.message.components}));
        return interaction.editReply('Ticket successfully claimed.');
    }

    if (customId.startsWith('ticket_keep_open_')) {
        const channelId = customId.replace('ticket_keep_open_', '');
        const ticket = await tickets.getOrRecover(guildId,channelId,interaction.client,cfg,interaction.channel);
        if (!ticket || ticket.closedAt || interaction.channelId !== channelId) {
            return interaction.reply({ content: 'This ticket is no longer open.', ephemeral: true });
        }
        if (!canManageTicket(interaction.member, ticket, cfg, interaction.user.id)) {
            return interaction.reply({ content: 'Only the ticket opener or ticket staff can respond to this close request.', ephemeral: true });
        }
        if (ticket.closeRequest?.status !== 'pending') {
            return interaction.reply({ content: 'This close request is no longer active.', ephemeral: true });
        }
        if (Date.now() >= ticket.closeRequest.deadlineAt) {
            tickets.update(guildId, channelId, { closeRequest: { ...ticket.closeRequest, status: 'auto-closing', resolvedAt: Date.now() } });
            await interaction.update(withFooter({ content: 'The 24-hour close request expired. This ticket is now closing.', components: [] }));
            await closeTicket(interaction.client, guildId, cfg, channelId, 'automatic 24-hour timeout');
            return;
        }
        tickets.update(guildId, channelId, { closeRequest: { ...ticket.closeRequest, status: 'kept-open', resolvedBy: interaction.user.id, resolvedAt: Date.now() } });
        await interaction.update(withFooter({
            content: `Ticket kept open by <@${interaction.user.id}>.`,
            components: [],
            allowedMentions: { users: [] },
        }));
        return;
    }

    // Immediate staff-only closure: no 24-hour delay or confirmation modal.
    if (customId.startsWith('ticket_close_instant_')) {
        const channelId = customId.slice('ticket_close_instant_'.length);
        const ticket = await tickets.getOrRecover(guildId,channelId,interaction.client,cfg,interaction.channel);
        if (!ticket || ticket.closedAt || interaction.channelId !== channelId) {
            return interaction.reply({content:'This is not an open ticket.',flags:MessageFlags.Ephemeral});
        }
        const specialTeam=!!specialTickets.routing(ticket.type) &&
            (ticket.staffRoleIds||[]).some(roleId=>interaction.member?.roles?.cache?.has(roleId));
        if (!perms.isTicketStaff(interaction.member,cfg) && !perms.isManager(interaction.member,cfg) &&
            !specialTeam && interaction.user.id!=='1255248600850497568') {
            return interaction.reply({content:'Only authorized ticket reviewers or managers can close a ticket instantly.',flags:MessageFlags.Ephemeral});
        }
        if (ticket.closingAt) {
            return interaction.reply({content:'This ticket is already closing.',flags:MessageFlags.Ephemeral});
        }
        await interaction.deferReply({flags:MessageFlags.Ephemeral});
        const success = await closeTicket(interaction.client,guildId,cfg,channelId,interaction.user.id);
        await interaction.editReply(success
            ? 'Ticket closed. The transcript was sent where configured.'
            : 'Could not close this ticket. Check the bot Manage Channels permission and logs.')
          .catch(err=>console.warn('[tickets] Could not acknowledge instant closure:',err.message));
        return;
    }

    if (customId.startsWith('ticket_close_now_')) {
        const channelId = customId.replace('ticket_close_now_', '');
        const ticket = await tickets.getOrRecover(guildId,channelId,interaction.client,cfg,interaction.channel);
        if (!ticket || ticket.closedAt || interaction.channelId !== channelId) {
            return interaction.reply({ content: 'This ticket is no longer open.', ephemeral: true });
        }
        if (!canManageTicket(interaction.member, ticket, cfg, interaction.user.id)) {
            return interaction.reply({ content: 'Only the ticket opener or ticket staff can close this ticket.', ephemeral: true });
        }
        if (ticket.closeRequest?.status !== 'pending') {
            return interaction.reply({ content: 'This close request is no longer active.', ephemeral: true });
        }
        if (Date.now() >= ticket.closeRequest.deadlineAt) {
            tickets.update(guildId, channelId, { closeRequest: { ...ticket.closeRequest, status: 'auto-closing', resolvedAt: Date.now() } });
            await interaction.update(withFooter({ content: 'The 24-hour close request expired. This ticket is now closing.', components: [] }));
            await closeTicket(interaction.client, guildId, cfg, channelId, 'automatic 24-hour timeout');
            return;
        }
        tickets.update(guildId, channelId, {
            closeRequest: { ...ticket.closeRequest, status: 'closed-now', resolvedBy: interaction.user.id, resolvedAt: Date.now() },
        });
        await interaction.update(withFooter({
            content: `Ticket closure confirmed by <@${interaction.user.id}>. Closing now and preparing the transcript.`,
            components: [],
            allowedMentions: { users: [] },
        }));
        await closeTicket(interaction.client, guildId, cfg, channelId, interaction.user.id);
        return;
    }

    if (customId.startsWith('ticket_close_confirm_')) {
        const channelId = customId.replace('ticket_close_confirm_', '');
        const ticket = await tickets.getOrRecover(guildId,channelId,interaction.client,cfg,interaction.channel);
        if (!ticket || ticket.closedAt || interaction.channelId !== channelId || !canManageTicket(interaction.member, ticket, cfg, interaction.user.id)) {
            return interaction.reply({ content: 'You do not have permission to close this ticket.', ephemeral: true });
        }
        await interaction.update(withFooter({ content: 'Closing this ticket and preparing the transcript...', components: [] }));
        await closeTicket(interaction.client, guildId, cfg, channelId, interaction.user.id);
        return;
    }

    if (customId.startsWith('ticket_close_cancel_')) {
        const channelId = customId.replace('ticket_close_cancel_', '');
        const ticket = await tickets.getOrRecover(guildId,channelId,interaction.client,cfg,interaction.channel);
        if (!ticket || ticket.closedAt || interaction.channelId !== channelId || !canManageTicket(interaction.member, ticket, cfg, interaction.user.id)) {
            return interaction.reply({ content: 'You do not have permission to cancel this close action.', ephemeral: true });
        }
        await interaction.update(withFooter({ content: `Close cancelled by <@${interaction.user.id}>.`, components: [], allowedMentions: { users: [] } }));
        return;
    }

    if (customId.startsWith('ticket_close_')) {
        const channelId = customId.replace('ticket_close_', '');
        const ticket = await tickets.getOrRecover(guildId,channelId,interaction.client,cfg,interaction.channel);
        if (!ticket || ticket.closedAt || interaction.channelId !== channelId || !canManageTicket(interaction.member, ticket, cfg, interaction.user.id)) {
            return interaction.reply({ content: 'You do not have permission to close this ticket.', ephemeral: true });
        }
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`ticket_close_confirm_${channelId}`).setLabel('Confirm Close').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId(`ticket_close_cancel_${channelId}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
        );
        return interaction.reply(withFooter({ content: 'Are you sure you want to close this ticket?', components: [row], ephemeral: false }));
    }

    // ---- Quality control: accept/deny ----
    if (customId.startsWith('qc_accept_') || customId.startsWith('qc_deny_')) {
        if (!perms.isQualityControl(interaction.member, cfg)) return interaction.reply({ content: 'You do not have permission to review quality control submissions.', ephemeral: true });

        const id = customId.split('_').pop();
        const record = qualityControlUtil.find(guildId, id);
        if (!record) return interaction.reply({ content: 'That submission no longer exists.', ephemeral: true });

        const accept = customId.startsWith('qc_accept_');
        const updated = qualityControlUtil.updateStatus(guildId, id, accept ? 'accepted' : 'denied', { decidedBy: interaction.user.id });

        const embed = qcCmd.buildEmbed(cfg, updated);
        const buttons = qcCmd.buildButtons(updated);
        await interaction.update(withFooter({ embeds: [embed], components: buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [] }));
        return;
    }
}

function canManageTicket(member, ticket, cfg, userId) {
    return userId === ticket.userId || userId === '1255248600850497568'
        || perms.isTicketStaff(member, cfg) || perms.isManager(member,cfg)
        || (ticket.staffRoleIds||[]).some(roleId=>member?.roles?.cache?.has(roleId));
}

function ticketStaffRoles(guild, cfg) {
    const configured = cfg.ticketStaffRoleIds?.length ? cfg.ticketStaffRoleIds : cfg.staffRoleIds || [];
    return configured.filter((roleId) => {
        if (guild.roles.cache.has(roleId)) return true;
        console.warn(`[tickets] Ignoring configured ticket-staff role ${roleId}; it is not present in guild ${guild.id}.`);
        return false;
    });
}

async function handleModal(interaction) {
    if(interaction.customId.startsWith('astra_order_form_')) return orderFlow.modal(interaction);
    const { customId } = interaction;
    const guildId = interaction.guildId;
    const cfg = config.getConfig(guildId);

    if (customId === 'order_open_modal') {
        const product = interaction.fields.getTextInputValue('product');
        const style = interaction.fields.getTextInputValue('style') || 'Not specified';
        const deadline = interaction.fields.getTextInputValue('deadline');
        const budget = interaction.fields.getTextInputValue('budget');
        const references = interaction.fields.getTextInputValue('references') || 'None provided';
        const details = interaction.fields.getTextInputValue('details');

        const parentId=orderCategories.fromDescription(product)||cfg.orderCategoryId;
        if(!parentId) {
            return interaction.reply({content:'Please ask management to configure an order category.',flags:MessageFlags.Ephemeral});
        }
        const parent=await orderCategories.category(interaction.guild,parentId);
        if(!parent) {
            return interaction.reply({content:'The matching order category is missing or inaccessible. Ask management to check category ID '+parentId+'.',flags:MessageFlags.Ephemeral});
        }


        await interaction.deferReply({ ephemeral: true });
        const ticketStaffRoleIds = ticketStaffRoles(interaction.guild, cfg);
        const overwrites = [
            { id: interaction.guild.roles.everyone.id, type: OverwriteType.Role, deny: [PermissionsBitField.Flags.ViewChannel] },
            { id: interaction.user.id, type: OverwriteType.Member, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] },
            ...ticketStaffRoleIds.map((roleId) => ({ id: roleId, type: OverwriteType.Role, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] })),
        ];
        const channel = await interaction.guild.channels.create({
            name: `order-${interaction.user.username}`.slice(0, 90),
            type: ChannelType.GuildText,
            parent: parent.id,
            topic:require('../utils/ticketRecovery').topicFor({type:'order',userId:interaction.user.id}),
            permissionOverwrites: overwrites,
        });

        // Legacy order form receives a real sales/order ID too, so it can
        // be linked by /payment create order_id just like the new shop flow.
        const record=orders.createOrder(guildId,{
            customerId:interaction.user.id,designerId:null,source:'legacyOrderRequest',
            product,quantity:1,price:null,quoteRequired:true,designerEarning:0,
            ticketChannelId:channel.id,deadline,status:'Not Paid',statusHistory:[]
        });
        await channel.setTopic?.(require('../utils/ticketRecovery').topicFor({type:'order',userId:interaction.user.id,orderId:record.id}))
            .catch(error=>console.warn('[orders] Could not persist order channel metadata:',error.message));
        const ticket = tickets.create(guildId, channel.id, {
            userId: interaction.user.id, reason: product, type: 'order', product,
            deadline, budget, details, style, references, orderId:record.id,
            staffRoleIds:ticketStaffRoleIds
        });
        await channel.send({content:'<@'+interaction.user.id+'> '+
           (ticketStaffRoleIds[0]?'<@&'+ticketStaffRoleIds[0]+'>':'')+
           ' — Order #'+record.id+' opened.',
           allowedMentions:{parse:[],users:[interaction.user.id],
               roles:ticketStaffRoleIds.slice(0,1)}});
        const sent=await channel.send(ticketCards.legacyOrder(cfg,{
           channelId:channel.id,orderId:record.id,userId:interaction.user.id,
           product,style,deadline,budget,references,details
        }));
        orders.updateOrder(guildId,record.id,{requestMessageId:sent.id});
        tickets.update(guildId,channel.id,{orderMessageId:sent.id});
        return interaction.editReply(`Order **#${record.id}** is ready: <#${channel.id}>. Link its payment with \`/payment create order_id:${record.id}\`.`);
    }

    if (customId === 'special_ticket_management') return specialTickets.open(interaction,'management');
    if (customId === 'special_ticket_report') return specialTickets.open(interaction,'report');
    if (customId === 'special_ticket_marketplace') return specialTickets.open(interaction,'marketplace');

    if (customId === 'ticket_open_modal') {
        const reason = interaction.fields.getTextInputValue('reason');

        if (!cfg.ticketCategoryId) {
            return interaction.reply({ content: 'No ticket category is configured. Set `TICKET_CATEGORY_ID` in `.env`.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });

        const overwrites = [
            { id: interaction.guild.roles.everyone.id, type: OverwriteType.Role, deny: [PermissionsBitField.Flags.ViewChannel] },
            { id: interaction.user.id, type: OverwriteType.Member, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] },
            ...(interaction.user.id!=='1255248600850497568'?[{
                id:'1255248600850497568',type:OverwriteType.Member,
                allow:[PermissionsBitField.Flags.ViewChannel,PermissionsBitField.Flags.SendMessages,PermissionsBitField.Flags.ReadMessageHistory]
            }]:[]),
        ];
        const ticketStaffRoleIds = interaction.guild.roles.cache.has(SUPPORT_REVIEW_ROLE_ID)
            ? [SUPPORT_REVIEW_ROLE_ID] : [];
        if(!ticketStaffRoleIds.length)
            console.warn('[tickets] General support role '+SUPPORT_REVIEW_ROLE_ID+' missing from Astra guild.');
        for (const roleId of ticketStaffRoleIds) {
            overwrites.push({ id: roleId, type: OverwriteType.Role, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] });
        }

        const channel = await interaction.guild.channels.create({
            name: `ticket-${interaction.user.username}`.slice(0, 90),
            type: ChannelType.GuildText,
            parent: cfg.ticketCategoryId,
            topic:require('../utils/ticketRecovery').topicFor({type:'support',userId:interaction.user.id}),
            permissionOverwrites: overwrites,
        });

        const supportRecord = tickets.createLimited(guildId, channel.id, { userId: interaction.user.id, reason, type: 'support', staffRoleIds: ticketStaffRoleIds });
        if(!supportRecord){
            console.error('[tickets] Unexpected ticket persistence failure for '+channel.id);
            return interaction.editReply('Your channel opened, but its ticket could not be tracked. Please contact management.');
        }

        await channel.send({
            content:'<@'+interaction.user.id+'> **Support assistance requested**'+
                (ticketStaffRoleIds.length?'\n<@&'+ticketStaffRoleIds[0]+'>':''),
            allowedMentions:{parse:[],users:[interaction.user.id],roles:ticketStaffRoleIds}
        });
        const card=await channel.send(ticketCards.ticket(cfg,{
            type:'support',channelId:channel.id,userId:interaction.user.id,reason
        }));
        if(card?.id)tickets.update(guildId,channel.id,{ticketCardMessageId:card.id});
        await interaction.editReply(`Ticket opened: <#${channel.id}>`);
        return;
    }

    if (customId.startsWith('payout_decision_modal_')) {
        const [, , , decision, id, channelId, messageId] = customId.split('_');
        if (!isExecutive(interaction.member)) {
            return interaction.reply({ content: 'This is restricted to the executive team.', flags: MessageFlags.Ephemeral });
        }

        const record = payoutRequestsUtil.find(guildId, id);
        if (!record) return interaction.reply({ content: 'That payout request no longer exists.', flags: MessageFlags.Ephemeral });
        if (record.status !== 'Pending') {
            return interaction.reply({ content: `This payout request is already **${record.status}**.`, flags: MessageFlags.Ephemeral });
        }

        const decisionReason = interaction.fields.getTextInputValue('reason').trim();
        if (!decisionReason) {
            return interaction.reply({ content: 'A decision reason is required.', flags: MessageFlags.Ephemeral });
        }

        const paid = decision === 'paid';
        const updated = payoutRequestsUtil.updateStatus(guildId, id, paid ? 'Paid' : 'Denied', {
            ...(paid ? { paidBy: interaction.user.id, paidAt: Date.now() } : { deniedBy: interaction.user.id, deniedAt: Date.now() }),
            decisionReason,
        });
        if (!updated) return interaction.reply({ content: 'That payout request could not be updated.', flags: MessageFlags.Ephemeral });

        const buttons = payoutCmd.buildButtons(updated);
        let panelUpdated = false;
        try {
            const channel = await interaction.client.channels.fetch(channelId);
            const requestMessage = await channel.messages.fetch(messageId);
            await requestMessage.edit(editV2({
                embeds: [payoutCmd.buildEmbed(cfg, updated)],
                components: buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [],
            },requestMessage,cfg));
            panelUpdated = true;
        } catch (error) {
            console.error(`[payout] Updated request #${id}, but could not update its message:`, error);
        }

        const statusColor = paid ? 0x2ecc71 : 0xe74c3c;
        try {
            const requester = await interaction.client.users.fetch(record.requestedBy);
            await requester.send(asV2({
                embeds: [new EmbedBuilder()
                    .setColor(statusColor)
                    .setTitle(`Payout Request ${paid ? 'Paid' : 'Denied'}`)
                    .setDescription(`Your payout request **#${id}** for **R$${record.amount}** has been ${paid ? 'paid' : 'denied'}.`)
                    .addFields({ name: 'Decision reason', value: decisionReason }, { name: 'Reviewed by', value: `<@${interaction.user.id}>`, inline: true })
                    .setTimestamp()],
            }));
        } catch (error) {
            console.warn(`[payout] Could not notify requester ${record.requestedBy} about request #${id}:`, error.message);
        }

        const message = `Payout request **#${id}** marked **${updated.status}**.${panelUpdated ? '' : ' The request status was saved, but its channel message could not be updated.'}`;
        return interaction.reply({ content: message, flags: MessageFlags.Ephemeral });
    }

    if (customId.startsWith('app_decision_modal_')) {
        const [, , , decision, type, applicantId, channelId, messageId] = customId.split('_');
        const canReview = perms.isAdmin(interaction.member) || cfg.applicationReviewerRoleIds.some((roleId) => interaction.member.roles.cache.has(roleId));
        if (!canReview) {
            return interaction.reply({ content: 'Only the configured application reviewers can decide applications.', flags: MessageFlags.Ephemeral });
        }

        const reason = interaction.fields.getTextInputValue('reason').trim();
        if (!reason) {
            return interaction.reply({ content: 'A decision reason is required.', flags: MessageFlags.Ephemeral });
        }

        await interaction.deferReply({flags:MessageFlags.Ephemeral});
        let applicationMessage;
        try {
            const channel = await interaction.client.channels.fetch(channelId);
            applicationMessage = await channel.messages.fetch(messageId);
        } catch (error) {
            console.error(`[applications] Could not load the application message for ${applicantId}:`, error);
            return interaction.editReply({ content: 'The application message could not be found, so no decision was recorded.' });
        }

        const originalEmbed = applicationMessage.embeds[0];
        if (originalEmbed?.footer?.text?.startsWith('Decision:')) {
            return interaction.editReply({ content: 'This application has already been reviewed.' });
        }

        const accepted = decision === 'accept';
        const status = accepted ? 'Accepted' : 'Denied';
        const color = accepted ? 0x2ecc71 : 0xe74c3c;
        const appDefinition=applicationStatus.APPLICATIONS[type];
        if(!appDefinition)return interaction.editReply({content:'Unknown application type. Decision not applied.'});
        const appName=appDefinition.name;
        const reviewerMention = `<@${interaction.user.id}>`;
        const updatedEmbed = (originalEmbed ? EmbedBuilder.from(originalEmbed) : new EmbedBuilder())
            .setTitle(`${cfg.brandName || 'Astra Customs'} | ${appName} Application — ${status}`)
            .setColor(color)
            .addFields(
                { name: 'Decision', value: status, inline: true },
                { name: 'Reviewed by', value: reviewerMention, inline: true },
                { name: 'Decision reason', value: reason },
            )
            .setFooter({ text: `Decision: ${status} • ${interaction.user.tag}` })
            .setTimestamp();

        try {
            await applicationMessage.edit(withFooter({
                embeds: [updatedEmbed],
                components: disableAllButtons(applicationMessage.components),
            }));
        } catch (error) {
            console.error(`[applications] Could not update the original application for ${applicantId}:`, error);
            return interaction.editReply({ content: 'The decision could not be applied to the application message. No result notification was sent.' });
        }

        let roleWarning = '';
        let academyTeam = null;
        const configuredRoles=({
            staff:cfg.staffApplicationAcceptRoleId,
            designer:cfg.designerApplicationAcceptRoleId,
            moderator:cfg.moderatorApplicationAcceptRoleId,
            partnership:cfg.partnershipApplicationAcceptRoleId
        })[type]||[];
        const acceptedRoleIds=(Array.isArray(configuredRoles)?configuredRoles:String(configuredRoles||'').split(','))
            .map(id=>String(id).trim()).filter(id=>/^\d{17,22}$/.test(id));
        if (accepted && acceptedRoleIds.length) {
            try {
                const member = await interaction.guild.members.fetch(applicantId);
                const updatedMember=await member.roles.add(acceptedRoleIds);
                // Assign training only after the actual configured role was granted.
                // This never grants additional permissions.
                const team=type==='staff'?'support':type;
                try{
                    const roles=require('../commands/handbook').memberStatus({guild:interaction.guild,member:updatedMember,user:updatedMember.user},cfg);
                    if(roles[team]){
                        require('../utils/staffOperations').onboard(guildId,applicantId,team,interaction.user.id);
                        academyTeam=team;
                    }else roleWarning+=' Academy enrollment requires the correct team role.';
                }catch(error){
                    roleWarning+=' Role assigned, but Academy enrollment needs manual review.';
                    console.error('[applications] Academy enrollment failed:',error.message);
                }
            } catch (error) {
                roleWarning = ' The decision was recorded, but one or more applicant roles could not be assigned.';
                console.error('[applications] Could not assign accepted roles to applicant '+applicantId+':', error);
            }
        }

        const resultEmbed = new EmbedBuilder()
            .setColor(color)
            .setTitle(`${cfg.brandName || 'Astra Customs'} | ${appName} Application ${status}`)
            .setDescription(`The application from <@${applicantId}> was ${status.toLowerCase()}.`)
            .addFields(
                { name: 'Reviewed by', value: reviewerMention, inline: true },
                { name: 'Decision reason', value: reason },
            )
            .setTimestamp();

        if (cfg.applicationResultsChannelId) {
            try {
                const resultsChannel = await interaction.client.channels.fetch(cfg.applicationResultsChannelId);
                await resultsChannel.send(asV2({ embeds: [resultEmbed] },cfg));
            } catch (error) {
                console.error(`[applications] Could not post the decision result for applicant ${applicantId}:`, error);
            }
        }

        try {
            const applicant = await interaction.client.users.fetch(applicantId);
            await applicant.send(asV2({
                embeds: [new EmbedBuilder()
                    .setColor(color)
                    .setTitle(`${appName} Application — ${status}`)
                    .setDescription(`Your **${appName}** application to **${cfg.brandName || 'Astra Customs'}** was **${status.toLowerCase()}**.`+(academyTeam?'\n\nWelcome to Astra Academy! In the server, run `/training start team:'+academyTeam+'` to begin your private onboarding.':''))
                    .addFields(
                        { name: 'Decision reason', value: reason },
                        { name: 'Reviewed by', value: reviewerMention, inline: true },
                    )
                    .setTimestamp()],
            }));
        } catch (error) {
            console.warn(`[applications] Could not DM applicant ${applicantId} about the decision:`, error.message);
        }

        return interaction.editReply({ content: `${appName} application ${status.toLowerCase()}.${roleWarning}` });
    }

    if (/^application_(staff|designer|moderator|partnership)_modal$/.test(customId)) {
        const type=customId.split('_')[1];
        const questions=questionsFor(type);
        if(!questions)return interaction.reply({content:'Unknown application type.',flags:MessageFlags.Ephemeral});
        // Server-side gate: even an outdated button or an already-open modal
        // cannot submit after management closes this application.
        if(applicationStatus.getStatus(config.getConfig(guildId),type)==='closed')
            return interaction.reply({content:'**'+applicationStatus.APPLICATIONS[type].name+'** applications are now closed. This application was not submitted.',flags:MessageFlags.Ephemeral});
        const answers=questions.map(q=>({
            ...q,value:interaction.fields.getTextInputValue(q.id).trim()
        }));
        if(answers.some(q=>!q.value))
            return interaction.reply({content:'Please answer all of the questions.',flags:MessageFlags.Ephemeral});
        const longAnswers=['why_moderator','partner_role','partner_growth'];
        if(answers.some(q=>longAnswers.includes(q.id) && q.value.split(/[.!?]+\s+|[.!?]+$/).filter(v=>v.trim().length>1).length<2)){
            return interaction.reply({content:'The motivation and partnership responses marked **2+ sentences** need at least two sentences. Please reopen the application and try again.',flags:MessageFlags.Ephemeral});
        }
        if(type==='partnership' && answers.find(q=>q.id==='partner_ideas').value.split(/(?:^|\n)\s*(?:[123][.)-]|[-•])\s*/m).filter(x=>x.trim()).length<3){
            // Do not require list numbering: freeform text might give 3 ideas
            // without bullets, so avoid rejecting otherwise complete answers.
        }
        await interaction.deferReply({flags:MessageFlags.Ephemeral});
        if(!cfg.applicationsChannelId)
            return interaction.editReply('Applications are not configured. Ask an administrator to set \`APPLICATIONS_CHANNEL_ID\`.');
        const channel=await interaction.client.channels.fetch(cfg.applicationsChannelId).catch(()=>null);
        if(!channel?.send)
            return interaction.editReply('The application review channel is not reachable. Please contact management.');
        const row=new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('app_accept_'+type+'_'+interaction.user.id).setLabel('Approve Applicant').setEmoji('✅').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId('app_deny_'+type+'_'+interaction.user.id).setLabel('Deny Applicant').setEmoji('❌').setStyle(ButtonStyle.Danger),
        );
        const fields=[
            {name:'Applicant',value:'<@'+interaction.user.id+'>',inline:true},
            {name:'Application type',value:applicationStatus.APPLICATIONS[type].name,inline:true},
            ...answers.map(q=>({name:q.question.slice(0,256),value:q.value.slice(0,1024)}))
        ];
        try{
            await channel.send(withFooter({
                content:cfg.applicationReviewerRoleIds.length?cfg.applicationReviewerRoleIds.map(id=>'<@&'+id+'>').join(' '):undefined,
                embeds:[{title:applicationStatus.APPLICATIONS[type].name+' Application',
                    color:0x3d66b9,fields,
                    footer:{text:'Astra Customs | Management review'},
                    timestamp:new Date().toISOString()}],
                components:[row],
                allowedMentions:{roles:cfg.applicationReviewerRoleIds,users:[]}
            },cfg));
        }catch(error){
            console.error('[applications] Submission failed:',error);
            return interaction.editReply('Your application could not be delivered. Please contact management.');
        }
        await interaction.user.send('Your **'+applicationStatus.APPLICATIONS[type].name+'** application to **'+cfg.brandName+'** was submitted. Management will contact you after review.').catch(()=>{});
        return interaction.editReply('Your **'+applicationStatus.APPLICATIONS[type].name+'** application was submitted successfully!');
    }

    if (customId.startsWith('text_edit_')) {
        if (!require('../utils/staffUI').canEditDocs(interaction)) {
            return interaction.reply({ content: 'You do not have permission to edit panel text.', ephemeral: true });
        }
        const type = customId.replace('text_edit_', '');
        const content = interaction.fields.getTextInputValue('content');
        config.setNested(guildId, 'text', { [type]: content });
        return interaction.reply({ content: `Updated **${textCmd.TYPES.find((t) => t.value === type)?.name || type}**.`, ephemeral: true });
    }

    if (customId === 'loa_request_modal') {
        const result = await loaCmd.submitRequest(interaction, {
            startInput: interaction.fields.getTextInputValue('start'),
            endInput: interaction.fields.getTextInputValue('end'),
            reason: interaction.fields.getTextInputValue('reason'),
        });
        return interaction.reply({ content: result.message, ephemeral: true });
    }

    if (customId.startsWith('package_editprice_modal_')) {
        const parts = customId.replace('package_editprice_modal_', '').split('_');
        const [id, reviewChannelId, reviewMessageId] = parts;
        if (!isExecutive(interaction.member)) {
            return interaction.reply({ content: 'Changing a package price is restricted to the executive team.', ephemeral: true });
        }
        const raw = interaction.fields.getTextInputValue('price');
        const price = Number(raw);
        if (!Number.isFinite(price) || price < 0) {
            return interaction.reply({ content: `"${raw}" isn't a valid price.`, ephemeral: true });
        }

        const updated = packagesUtil.setPrice(guildId, id, price, interaction.user.id);
        if (!updated) return interaction.reply({ content: 'That package no longer exists.', ephemeral: true });

        // Refresh the live review message so reviewers see the new price immediately.
        if (reviewChannelId && reviewMessageId) {
            const reviewChannel = await interaction.client.channels.fetch(reviewChannelId).catch(() => null);
            const reviewMessage = await reviewChannel?.messages.fetch(reviewMessageId).catch(() => null);
            if (reviewMessage) {
                const container = packageCmd.buildPackageContainer(cfg, updated);
                const buttons = packageCmd.buildReviewButtons(updated);
                await reviewMessage.edit(withFooter({ components: buttons.length ? [container, new ActionRowBuilder().addComponents(buttons)] : [container] })).catch(() => {});
            }
        }

        return interaction.reply({ content: `Package \`#${id}\` price updated to R$${price}.`, ephemeral: true });
    }
}
