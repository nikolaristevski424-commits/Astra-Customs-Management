const {MessageFlags}=require('discord.js');
const config=require('./config');
const {memberStatus,GUIDE}=require('../commands/handbook');
const {ROLES}=require('./staffOperations');
const {makeCard,COLORS}=require('./visualSystem');
const choices=ROLES.map(role=>({name:GUIDE[role].label.replace(' Handbook',''),value:role}));
const roleOption=(o,required=true)=>o.setName('team').setDescription('Select your Astra team').setRequired(required).addChoices(...choices);
function context(i){const cfg=config.getConfig(i.guildId);return{cfg,roles:memberStatus(i,cfg)};}
// Explicit executive IDs or ownership only; ManageGuild/Administrator alone is not enough.
function canEditDocs(i){
 const env=require('./env');
 return require('./ownership').isOwner(i)||env.getExecutiveUserIds().includes(i.user.id)||
 env.getExecutiveRoleIds().some(id=>i.member?.roles?.cache?.has?.(id)===true);
}
function canManage(roles){return roles.manager||roles.executive||roles.ownership;}
function canInspect(roles){return canManage(roles)||roles.hr;}
function teamAccess(roles,role){return ROLES.includes(role)&&Boolean(roles[role]||roles.ownership||roles.executive);}
function card(cfg,title,intro,details=[],note='',rows=[]){
 return makeCard(cfg,{title,subtitle:'ASTRA CUSTOMS  /  STAFF OPERATIONS',bannerKey:'guidelines',intro,details,note,rows,accentColor:COLORS.primary,ephemeral:true});
}
function deny(i,message='This action requires the appropriate Astra Customs team role.'){
 return i.reply({content:message,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
}
function timestamp(ms){return ms?'<t:'+Math.floor(ms/1000)+':f>':'Not recorded';}
function duration(ms){const mins=Math.floor(Math.max(0,ms)/60000);return Math.floor(mins/60)+'h '+mins%60+'m';}
function statusText(p){return (p.acknowledged?'Guide acknowledged':'Guide not acknowledged')+' · '+(p.waveStatus||'No current quiz');}
async function targetMember(i,user){if(!user||user.bot)return null;return i.guild?.members?.fetch(user.id).catch(()=>null);}
function expectedError(i,error){
 const msg=String(error?.message||'');
 if(/^(Unknown |Enter between |This handbook changed|You have already passed|This question is no longer active|The handbook changed|You already have an active shift|No active shift found|Deadline must be in the future|Task not found|Only the assigned team member|This task cannot be submitted|You cannot review your own task|Only submitted tasks|This task is already closed|Invalid quiz length|Invalid question|Invalid answer|Quiz bank is limited|Question number not found|Close the current wave|Add at least one question|Invalid pass mark|Invalid wave name|No published quiz wave|Quizzes are currently closed|You have already completed)/.test(msg))return deny(i,msg);
 throw error;
}
module.exports={choices,roleOption,context,canManage,canInspect,canEditDocs,teamAccess,card,deny,timestamp,duration,statusText,targetMember,expectedError};
