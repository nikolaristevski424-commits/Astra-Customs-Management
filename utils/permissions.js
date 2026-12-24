const { PermissionsBitField } = require('discord.js');

function isAdmin(member) {
    return member.permissions.has(PermissionsBitField.Flags.Administrator);
}

function hasAnyRole(member, roleIds = []) {
    if (!roleIds || roleIds.length === 0) return false;
    // Works with Discord.js Collection and ordinary Map-based members.
    // Check exact role IDs rather than relying on Collection-only .some().
    return roleIds.some((roleId) => member?.roles?.cache?.has?.(roleId) === true);
}

function isStaff(member, config) {
    return isAdmin(member) || hasAnyRole(member, config.staffRoleIds);
}

function isManager(member, config) {
    return isAdmin(member) || hasAnyRole(member, config.managerRoleIds) || member.permissions.has(PermissionsBitField.Flags.ManageGuild);
}

function isHR(member, config) {
    return isAdmin(member) || hasAnyRole(member, config.hrRoleIds);
}

function isCreditManager(member, config) {
    return isAdmin(member) || hasAnyRole(member, config.creditManagerRoleIds);
}

function isPayoutManager(member, config) {
    return isAdmin(member) || hasAnyRole(member, config.payoutManagerRoleIds);
}

function isPayoutRequester(member, config) {
    return isAdmin(member) || hasAnyRole(member, config.payoutRequesterRoleIds);
}

function isQualityControl(member, config) {
    return isAdmin(member) || hasAnyRole(member, config.qcRoleIds);
}

/** Ticket claim/close permission. Falls back to general staff if no dedicated ticket-staff roles are configured. */
function ticketStaffRoleIds(config) {
    return (config.ticketStaffRoleIdsConfigured||config.ticketStaffRoleIds?.length)
        ? config.ticketStaffRoleIds||[] : config.staffRoleIds||[];
}
function isTicketStaff(member, config) {
    return isAdmin(member) || hasAnyRole(member, ticketStaffRoleIds(config));
}

/**
 * % of the after-tax price a designer keeps, based on their highest-paying
 * matching role in config.commissionRates. Falls back to
 * config.defaultCommissionRate if they don't have any of those roles.
 */
function isDesigner(member,config){
    // Design Team membership grants access to everyday creative tools;
    // commission tiers are a separate payout calculation.
    const roles=[...require('./chainOfCommand').ids('designer'),
        ...(Array.isArray(config?.designerApplicationAcceptRoleId)?config.designerApplicationAcceptRoleId:
            config?.designerApplicationAcceptRoleId?[config.designerApplicationAcceptRoleId]:[]),
        ...Object.keys(config?.commissionRates||{})];
    return isAdmin(member) || hasAnyRole(member,roles);
}

function commissionRate(member, config) {
    const rates = config.commissionRates || {};
    let best = null;
    for (const [roleId, pct] of Object.entries(rates)) {
        if (member?.roles?.cache?.has?.(roleId)) {
            if (best === null || pct > best) best = pct;
        }
    }
    return best !== null ? best : config.defaultCommissionRate || 0;
}

module.exports = {
    isAdmin,
    hasAnyRole,
    isStaff,
    isManager,
    isHR,
    isCreditManager,
    isPayoutManager,
    isPayoutRequester,
    isQualityControl,
    isTicketStaff,
    ticketStaffRoleIds,
    isDesigner,
    commissionRate,
};
