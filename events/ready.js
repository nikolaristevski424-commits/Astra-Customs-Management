const { Events } = require('discord.js');
const purchaseMonitor = require('../services/purchaseMonitor');
const serverScope = require('../utils/serverScope');
const loaExpiry = require('../services/loaExpiry');
const giveawayScheduler = require('../services/giveawayScheduler');
const activityCheckExpiry = require('../services/activityCheckExpiry');
const ticketCloseRequests = require('../services/ticketCloseRequests');
const staffDiscipline = require('../services/staffDiscipline');
const sponsoredQueue=require('../utils/sponsoredQueue');
const partnerships=require('../services/partnershipLifecycle');

module.exports = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        console.log(`[ready] Logged in as ${client.user.tag} — serving ${client.guilds.cache.size} server(s).`);
        client.user.setActivity('/help');

        await serverScope.enforceGuilds(client);
        // Repair existing general tickets after login, without blocking schedulers.
        for(const guild of client.guilds.cache.values()){
          if(!serverScope.isAstraGuild(guild.id))continue;
          const transfer=require('../utils/ticketTransfer'),cfg=require('../utils/config').getConfig(guild.id);
          transfer.syncRetiredPrivateRoles(client,guild,cfg)
            .then(result=>console.log('[ticketAccess] Private role replacements:',JSON.stringify(result)))
            .catch(e=>console.warn('[ticketAccess] Startup private role sync failed:',e.message));
          transfer.syncSupport(client,guild,cfg)
            .then(result=>console.log('[ticketAccess] General ticket access:',JSON.stringify(result)))
            .catch(e=>console.warn('[ticketAccess] Startup support sync failed:',e.message));
        }
        purchaseMonitor.start(client);
        loaExpiry.start(client);
        giveawayScheduler.start(client);
        sponsoredQueue.start(client);
        activityCheckExpiry.start(client);
        ticketCloseRequests.start(client);
        staffDiscipline.start(client);
        // Repair active partnerships if representatives left while offline.
        partnerships.reconcileOnReady(client).catch(error=>
          console.warn('[ready] Partnership reconciliation failed:',error.message));
    },
};
