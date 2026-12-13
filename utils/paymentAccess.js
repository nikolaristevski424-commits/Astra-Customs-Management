// Payment link access is distinct from payout, credit and order-status permissions.
const coc=require('./chainOfCommand');
const {isOwner}=require('./ownership');
const configured=v=>Array.isArray(v)?v:typeof v==='string'?[v]:[];
function manager(i,cfg={}){
 return !!(i?.guildId&&i.member&&i.user?.id&&(isOwner(i)||coc.has(i.member,[...coc.MANAGEMENT_PLUS,...configured(cfg.managerRoleIds)])));
}
function designer(i,cfg={}){
 return !!(i?.guildId&&i.member&&i.user?.id&&coc.has(i.member,[...coc.ids('designer'),...configured(cfg.designerApplicationAcceptRoleId)]));
}
function canUse(i,cfg,sub,group){
 if(!i?.guildId||!i.member||!i.user?.id)return false;
 if(group==='verify'&&sub==='ownership')return manager(i,cfg)||designer(i,cfg)||coc.has(i.member,[...configured(cfg.staffRoleIds),...coc.ids('supervisory'),...coc.ids('qualityControl'),...coc.ids('partnership'),...coc.ids('packages')]);
 if(!group&&sub==='release')return manager(i,cfg);
 if((!group&&['create','status'].includes(sub))||(group==='verify'&&sub==='link'))return manager(i,cfg)||designer(i,cfg);
 return false;
}
function canLinkOrder(i,cfg,order){return !!order&&(manager(i,cfg)||order.designerId===i.user?.id);}
function canViewSlot(i,cfg,slot){return manager(i,cfg)||!!slot?.reserved&&slot.createdBy===i.user?.id;}
module.exports={manager,designer,canUse,canLinkOrder,canViewSlot};
