const coc=require('./chainOfCommand');
const executivePlus=[...coc.ids('executive'),...coc.ids('ownership')];
function canManage(i){return !!i?.member&&!!i.user?.id&&(i.guild?.ownerId===i.user.id||coc.has(i.member,executivePlus));}
function canInspect(i){return canManage(i)||coc.has(i?.member,coc.ids('management'));}
function teamAccess(i,role,cfg={}){
 if(canManage(i))return require('./staffOperations').ROLES.includes(role);
 const roles={
  designer:coc.ids('designer'),support:coc.ids('supervisory'),
  moderator:['1565198911662985336',...(Array.isArray(cfg.moderatorApplicationAcceptRoleId)?cfg.moderatorApplicationAcceptRoleId:[cfg.moderatorApplicationAcceptRoleId]).filter(Boolean)],
  hr:coc.ids('management'),manager:coc.ids('management'),
  partnership:coc.ids('partnership'),qc:coc.ids('qualityControl'),executive:[]
 };
 return Array.isArray(roles[role])&&coc.has(i?.member,roles[role]);
}
module.exports={canManage,canInspect,teamAccess};
