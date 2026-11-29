const store = require('./store');

const STORE = 'tickets';

function get(guildId, channelId) {
    const all = store.get(STORE, guildId, {});
    return all[channelId];
}

function findOpenForUser(guildId, userId, type = null) {
    const all = store.get(STORE, guildId, {});
    return Object.values(all).find((ticket) => ticket.userId === userId && !ticket.closedAt && (!type || ticket.type === type));
}

// No shop-level limit: customers can run multiple support, management,
// report and order tickets simultaneously. Discord's actual channel/category
// limits and moderation controls still apply.
const MAX_OPEN_TICKETS=Infinity; // Backward compatible export for old integrations.
function openForUser(guildId,userId,{includeOrders=false}={}){
    return list(guildId).filter(ticket=>ticket.userId===userId && !ticket.closedAt &&
      (includeOrders || ticket.type!=='order'));
}
function ticketLimit(guildId,userId){
    const open=openForUser(guildId,userId);
    return{count:open.length,max:Infinity,remaining:Infinity,allowed:true,open};
}

function list(guildId) {
    return Object.values(store.get(STORE, guildId, {}));
}

function create(guildId, channelId, data) {
    return store.update(STORE, guildId, {}, (all) => {
        all[channelId] = { channelId, createdAt: Date.now(), ...data };
        return all;
    })[channelId];
}

// Preserve the old API name for ticket creation callers, but remove the
// cap: each opening is a separate tracked and persisted Discord channel.
function createLimited(guildId,channelId,data){
    return create(guildId,channelId,data);
}

function update(guildId, channelId, patch) {
    return store.update(STORE, guildId, {}, (all) => {
        if (all[channelId]) Object.assign(all[channelId], patch);
        return all;
    })[channelId];
}

function remove(guildId, channelId) {
    store.update(STORE, guildId, {}, (all) => {
        delete all[channelId];
        return all;
    });
}

// If a local JSON ticket ledger was lost during a Wispbyte migration,
// verify the original Discord ticket and reconstruct only that record.
async function getOrRecover(guildId,channelId,client,cfg={},channelHint=null){
    return get(guildId,channelId) ||
        require('./ticketRecovery').recoverTicket(guildId,channelId,client,cfg,channelHint);
}
module.exports = { get, getOrRecover, list, findOpenForUser, openForUser, ticketLimit, MAX_OPEN_TICKETS, create, createLimited, update, remove };
