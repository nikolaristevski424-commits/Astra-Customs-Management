const { SlashCommandBuilder, MessageFlags, ContainerBuilder, MediaGalleryBuilder, TextDisplayBuilder, SeparatorBuilder, EmbedBuilder, ChannelType, ThreadAutoArchiveDuration } = require('discord.js');
const config = require('../utils/config');
const portfolio = require('../utils/portfolio');
const designerProfiles = require('../utils/designerProfiles');
const perms = require('../utils/permissions');
const { parseColor } = require('../utils/embeds');
const { sendAsPanel } = require('../utils/respond');
const { bannerUrl } = require('../utils/visualSystem');
const {asV2,editV2}=require('../utils/componentMessages');
const { withFooter } = require('../utils/footerBranding');

const PORTFOLIO_CHANNEL_ID='1538911323268841502';
const inProgress=new Set();
const TAG_ALIASES={
 'Livery Designer':/liver(?:y|ies)/i,'Bot Developer':/\bbots?\b|bot develop/i,
 'Graphics Designer':/graphic/i,'ELS Designer':/\bels\b/i,'Uniform Designer':/uniform/i,
 'Discord Designer':/discord/i,'Banners':/banner/i,'Logos':/logo/i
};
function forumTags(parent,specialties,explicit=''){
 const available=parent.availableTags||[];
 const requested=explicit?explicit.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean):[];
 const selected=available.filter(t=>requested.length?requested.includes(t.name.toLowerCase()):
   (TAG_ALIASES[t.name]?.test(specialties)||specialties.toLowerCase().split(',').map(x=>x.trim()).includes(t.name.toLowerCase())));
 if(requested.length&&selected.length!==new Set(requested).size)throw Error('Unknown forum tag. Choose from: '+available.map(t=>t.name).join(', '));
 if(selected.length>5)throw Error('Choose at most five portfolio tags.');
 if(!selected.length)throw Error('Choose at least one matching specialty or use tags. Available: '+available.map(t=>t.name).join(', '));
 return selected.map(t=>t.id);
}

function profileEmbed(cfg,designer,specialties,pieces=[]){
    const embed=new EmbedBuilder()
        .setColor(parseColor(cfg.accentColor))
        .setTitle(designer.username+' Portfolio')
        .setDescription('Welcome to this designer’s personal showcase. Browse their previous work and design examples below.')
        .addFields({name:'Designer',value:'<@'+designer.id+'>'},{name:'Specialties',value:specialties})
        .setThumbnail(designer.displayAvatarURL())
        .setFooter({text:cfg.brandName+' | Designer Portfolio'});
    if(pieces.length){
        embed.addFields({name:'Existing showcase',value:pieces.length+' recent item(s) in the portfolio catalogue. See /portfolio view for the gallery.'});
        if(/^https:\/\//.test(pieces[0].url||''))embed.setImage(pieces[0].url);
    }
    return embed;
}
async function createOrUpdateProfile(interaction,cfg,designer,specialties,explicitTags=''){
    const guildId=interaction.guildId;
    const parent=await interaction.client.channels.fetch(PORTFOLIO_CHANNEL_ID);
    if(!parent||parent.guildId!==guildId||!parent.threads||
        ![ChannelType.GuildText,ChannelType.GuildForum].includes(parent.type))
        throw Error('The configured portfolio channel must be a text or forum channel in this server.');
    const tags=parent.type===ChannelType.GuildForum?forumTags(parent,specialties,explicitTags):null;
    const prior=designerProfiles.get(guildId,designer.id)||{};
    const embed=profileEmbed(cfg,designer,specialties,portfolio.listByDesigner(guildId,designer.id).slice(-10).reverse());
    const branded=withFooter({embeds:[new EmbedBuilder().setImage(bannerUrl('portfolio')),embed]},cfg);
    const ping={content:'<@'+designer.id+'> Your portfolio is ready! Please upload your previous work, examples and relevant design screenshots in this thread. Only share work you are permitted to showcase.',embeds:branded.embeds,allowedMentions:{parse:[],users:[designer.id]}};
    const mentions={trustedFieldMentions:{Designer:'<@'+designer.id+'>'}};
    let thread;
    let messageId=prior.profileMessageId||null;
    if(prior.threadId){
        try{thread=await interaction.client.channels.fetch(prior.threadId);}
        catch(error){if(Number(error.code)!==10003)throw error;}
        if(thread&&(!thread.isThread()||thread.parentId!==parent.id||thread.guildId!==guildId))
            throw Error('Saved portfolio thread does not belong to the configured channel.');
        if(!thread)messageId=null;
    }
    let created=false;
    if(!thread){
        const name=(designer.username.slice(0,85)+' Portfolio').slice(0,100);
        const options={name,autoArchiveDuration:ThreadAutoArchiveDuration.OneWeek,reason:'Astra Customs designer portfolio for '+designer.id};
        if(parent.type===ChannelType.GuildForum){
            thread=await parent.threads.create({...options,appliedTags:tags,message:asV2(ping,cfg,mentions)});
            messageId=thread.id;
        }else{
            thread=await parent.threads.create({...options,type:ChannelType.PublicThread});
            messageId=null;
        }
        created=true;
        designerProfiles.set(guildId,designer.id,specialties,{threadId:thread.id,profileMessageId:messageId});
    }
    if(thread.locked)throw Error('The portfolio thread is locked. Ask management to unlock it.');
    if(thread.archived)await thread.setArchived(false,'Portfolio profile update');
    if(!created&&tags)await thread.setAppliedTags(tags,'Portfolio specialties updated');
    if(!created||!messageId){
        let existing=null;
        if(messageId){
            try{existing=await thread.messages.fetch(messageId);}
            catch(error){if(Number(error.code)!==10008)throw error;}
        }
        if(existing){
            await existing.edit(editV2({content:ping.content,embeds:branded.embeds,allowedMentions:{parse:[]}},existing,cfg,mentions));
        }else{
            const sent=await thread.send(asV2(ping,cfg,mentions));
            messageId=sent.id;
        }
    }
    designerProfiles.set(guildId,designer.id,specialties,{threadId:thread.id,profileMessageId:messageId});
    return{thread,created};
}

module.exports = {
    PORTFOLIO_CHANNEL_ID, profileEmbed, createOrUpdateProfile, forumTags,
    data: new SlashCommandBuilder()
        .setName('portfolio')
        .setDescription('Showcase past work.')
        .addSubcommand((sub) =>
            sub
                .setName('add')
                .setDescription('Add a piece to the portfolio')
                .addAttachmentOption((o) => o.setName('image').setDescription('Image to add').setRequired(true))
                .addStringOption((o) => o.setName('caption').setDescription('Short caption'))
                .addStringOption((o) => o.setName('category').setDescription('Category, e.g. Liveries, Logos, Banners'))
                .addUserOption((o) => o.setName('designer').setDescription('Tag this piece to a designer (shows on their /portfolio profile)'))
        )
        .addSubcommand((sub) =>
            sub.setName('view').setDescription('View the portfolio').addStringOption((o) => o.setName('category').setDescription('Filter by category'))
        )
        .addSubcommand((sub) => sub.setName('remove').setDescription('Remove a piece by its list index').addIntegerOption((o) => o.setName('index').setDescription('Index from /portfolio view').setRequired(true)))
        .addSubcommand((sub) =>
            sub
                .setName('profile')
                .setDescription('Create or update a designer portfolio thread')
                .addUserOption((o) => o.setName('designer').setDescription('Designer to showcase').setRequired(true))
                .addStringOption((o) => o.setName('specialties').setDescription('Comma-separated specialties, e.g. "Liveries, Uniforms"').setRequired(true).setMaxLength(1000))
                .addStringOption(o=>o.setName('tags').setDescription('Optional exact forum tag names, comma-separated').setMaxLength(200))
        ),

    async execute(interaction) {
        const guildId = interaction.guildId;
        const cfg = config.getConfig(guildId);
        const sub = interaction.options.getSubcommand();

        if (sub === 'add') {
            if (!perms.isStaff(interaction.member, cfg) && !perms.isDesigner(interaction.member, cfg)) {
                return interaction.reply({ content: 'You do not have permission to add to the portfolio.', ephemeral: true });
            }
            const image = interaction.options.getAttachment('image', true);
            if (!image.contentType?.startsWith('image/')) {
                return interaction.reply({ content: 'Please attach a valid image.', ephemeral: true });
            }
            const caption = interaction.options.getString('caption') || '';
            const category = interaction.options.getString('category') || 'General';
            const designer = interaction.options.getUser('designer');
            if(designer && designer.id!==interaction.user.id && !perms.isStaff(interaction.member,cfg))
                return interaction.reply({content:'Designers can only attribute portfolio work to themselves. Ask staff to tag someone else.',flags:MessageFlags.Ephemeral});
            portfolio.add(guildId, { url: image.url, caption, category, addedBy: interaction.user.id, designerId: designer?.id || interaction.user.id });
            return interaction.reply({ content: `Added to the **${category}** portfolio${designer ? ` for ${designer.tag}` : ''}.`, ephemeral: true, allowedMentions: { users: [] } });
        }

        if (sub === 'remove') {
            if (!perms.isStaff(interaction.member, cfg)) {
                return interaction.reply({ content: 'You do not have permission to edit the portfolio.', ephemeral: true });
            }
            const index = interaction.options.getInteger('index', true);
            const removed = portfolio.removeAt(guildId, index);
            if (!removed) return interaction.reply({ content: `No portfolio item at index ${index}.`, ephemeral: true });
            return interaction.reply({ content: 'Removed.', ephemeral: true });
        }

        if (sub === 'view') {
            const category = interaction.options.getString('category');
            const pieces = portfolio.list(guildId, category);
            if (!pieces.length) {
                return interaction.reply({ content: category ? `No portfolio pieces in **${category}** yet.` : 'The portfolio is empty. Design Team members can add work with `/portfolio add`.', ephemeral: true });
            }

            const container = new ContainerBuilder().setAccentColor(parseColor(cfg.accentColor));
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${cfg.brandName} Portfolio${category ? ` — ${category}` : ''}`));
            container.addSeparatorComponents(new SeparatorBuilder());

            // Discord media galleries allow up to 10 items.
            const shown = pieces.slice(-10).reverse();
            container.addMediaGalleryComponents(
                new MediaGalleryBuilder().addItems(shown.map((p) => ({ media: { url: p.url }, description: p.caption || undefined })))
            );

            return sendAsPanel(interaction, { flags: MessageFlags.IsComponentsV2, components: [container] });
        }

        if (sub === 'profile') {
            if (!perms.isStaff(interaction.member, cfg) && !perms.isDesigner(interaction.member, cfg)) {
                return interaction.reply({ content: 'You do not have permission to generate designer profiles.', ephemeral: true });
            }
            const designer = interaction.options.getUser('designer', true);
            if(designer.id!==interaction.user.id && !perms.isStaff(interaction.member,cfg))
                return interaction.reply({content:'Designers can only create their own portfolio profile.',flags:MessageFlags.Ephemeral});
            const specialties=interaction.options.getString('specialties',true).trim();
            if(!specialties||specialties.length>1000||designer.bot)
                return interaction.reply({content:'Choose a human designer and enter valid specialties (1–1000 characters).',flags:MessageFlags.Ephemeral});
            const key=guildId+':'+designer.id;
            if(inProgress.has(key))return interaction.reply({content:'This portfolio is already being processed. Please try again shortly.',flags:MessageFlags.Ephemeral});
            inProgress.add(key);
            try{
                await interaction.deferReply({flags:MessageFlags.Ephemeral});
                const {thread,created}=await createOrUpdateProfile(interaction,cfg,designer,specialties,interaction.options.getString('tags')||'');
                return interaction.editReply((created?'Portfolio created: ':'Portfolio updated: ')+'<#'+thread.id+'>');
            }catch(error){
                console.error('[portfolio] Profile thread creation/update failed:',error.message);
                const detail='Could not finish the portfolio. Check that the bot can view the portfolio channel, create public threads and send messages in threads. '+String(error.message||error).slice(0,300);
                if(interaction.deferred||interaction.replied)return interaction.editReply({content:detail,allowedMentions:{parse:[]}});
                return interaction.reply({content:detail,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
            }finally{inProgress.delete(key);}
        }
    },
};
