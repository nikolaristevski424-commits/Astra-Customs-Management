const {SlashCommandBuilder}=require('discord.js');
const ops=require('../utils/staffOperations');
const ui=require('../utils/staffUI');
const loa=require('../utils/loa');
function onLeave(i,cfg){
 const role=i.member?.roles?.cache;
 const record=loa.findActiveForUser(i.guildId,i.user.id);
 return role?.has('1507411048167112724')||Boolean(cfg.loaRoleId&&role?.has(cfg.loaRoleId))||
 Boolean(record&&record.startDate<=Date.now()&&record.endDate>Date.now());
}
module.exports={
 data:new SlashCommandBuilder().setName('shift').setDescription('Voluntary staff shift tracking and personal work history.')
  .addSubcommand(s=>s.setName('start').setDescription('Start a staff shift').addStringOption(o=>ui.roleOption(o)))
  .addSubcommand(s=>s.setName('end').setDescription('End your current shift'))
  .addSubcommand(s=>s.setName('status').setDescription('View active shift and work history').addUserOption(o=>o.setName('member').setDescription('HR/management: inspect another member')))
  .addSubcommand(s=>s.setName('active').setDescription('Management: view active recorded shifts'))
  .addSubcommand(s=>s.setName('close').setDescription('Management: close an abandoned shift with a reason')
   .addUserOption(o=>o.setName('member').setDescription('Staff member').setRequired(true))
   .addStringOption(o=>o.setName('reason').setDescription('Reason for closing').setRequired(true).setMaxLength(250))),
 async execute(i){
  const {cfg,roles}=ui.context(i),sub=i.options.getSubcommand(),g=i.guildId,id=i.user.id;
  if(!roles.internal)return ui.deny(i);
  try{
   if(sub==='start'){
    const team=i.options.getString('team',true);
    if(!ui.teamAccess(roles,team))return ui.deny(i);
    if(onLeave(i,cfg))return ui.deny(i,'You are on LOA. Return from leave before starting a shift.');
    const sh=ops.startShift(g,id,team);
    return i.reply(ui.card(cfg,'Shift Started','Your '+team+' shift is now recorded.',
      ['**Started:** '+ui.timestamp(sh.startedAt),'Use /shift end when you finish.'],'Shift records are informational, not automatic pay or disciplinary decisions.'));
   }
   if(sub==='end'||sub==='close'){
    if(sub==='close'&&!ui.canManage(roles))return ui.deny(i,'Only management can close another member’s shift.');
    const target=sub==='close'?i.options.getUser('member',true).id:id;
    const sh=ops.endShift(g,target,id,sub==='close'?i.options.getString('reason',true):'');
    return i.reply(ui.card(cfg,'Shift Ended','<@'+target+'> · '+sh.role,
     ['**Recorded duration:** '+ui.duration(sh.durationMs),'**Start:** '+ui.timestamp(sh.startedAt)+'\n**End:** '+ui.timestamp(sh.endedAt)],
     'Shift time is recorded elapsed time, not a measure of productivity.'));
   }
   if(sub==='active'){
    if(!ui.canInspect(roles))return ui.deny(i);
    const active=Object.entries(ops.read(g).members).filter(([,m])=>m.activeShift);
    const rows=active.slice(0,25).map(([uid,m])=>'<@'+uid+'> · '+m.activeShift.role+' · '+ui.duration(Date.now()-m.activeShift.startedAt));
    return i.reply(ui.card(cfg,'Active Shifts','**'+active.length+'** staff shifts recorded as open.',
     [rows.join('\n')||'No active shifts.'],active.length>25?'Showing the first 25.':'An open shift does not prove a member is currently working.'));
   }
   const target=i.options.getUser('member')||i.user;
   if(target.id!==id&&!ui.canInspect(roles))return ui.deny(i);
   const p=ops.profile(g,target.id);
   return i.reply(ui.card(cfg,'Shift History','<@'+target.id+'>',
    ['**Current shift:** '+(p.activeShift?p.activeShift.role+' · '+ui.duration(Date.now()-p.activeShift.startedAt):'Not on shift'),
     '**Completed shifts:** '+p.shiftCount+'\n**Recorded time:** '+ui.duration(p.totalMs),
     '**Recent shifts**\n'+(p.recentShifts.map(sh=>ui.timestamp(sh.startedAt)+' · '+sh.role+' · '+ui.duration(sh.durationMs)).join('\n')||'No completed shifts.')],
    'Shift start and end times are self-reported unless management closes a record.'));
  }catch(e){return ui.expectedError(i,e);}
 }
};