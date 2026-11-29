const {SlashCommandBuilder,MessageFlags}=require('discord.js');
const ops=require('../utils/staffOperations');
const ui=require('../utils/staffUI');
const {memberStatus,GUIDE}=require('./handbook');
const {safe}=require('../utils/visualSystem');
const tickets=require('../utils/tickets');
const orders=require('../utils/orders');
const ownerOrExec=roles=>roles.ownership||roles.executive;
const closed=t=>['completed','cancelled'].includes(t.status);
const taskLine=t=>'**#'+t.id+' · '+safe(t.title,100)+'** — '+t.status+(t.dueAt?' · due <t:'+Math.floor(t.dueAt/1000)+':R>':'');
const idOption=o=>o.setName('id').setDescription('Staff task ID').setRequired(true).setMinValue(1);
const userOption=(o,required=false)=>o.setName('member').setDescription('Astra staff member').setRequired(required);
const noteOption=(o,required=false)=>o.setName('note').setDescription('Task evidence, progress or review feedback').setRequired(required).setMaxLength(1000);
function taskCard(cfg,t){
 const last=t.history?.at(-1);
 return ui.card(cfg,'Staff Task #'+t.id,safe(t.title,100),
 ['**Status:** '+t.status+'\n**Assigned to:** <@'+t.assignee+'>\n**Assigned by:** <@'+t.assignedBy+'>',
  '**Assignment**\n'+safe(t.description,1000),
  '**Deadline:** '+ui.timestamp(t.dueAt),
  '**Latest update:** '+(last?safe(last.note,1000)+' · '+ui.timestamp(last.at):'Not submitted yet')],
 'Tasks are private to their assignee and authorized management/HR. Completion requires review.');
}
function actualTargetRoles(i,target,member,cfg){return memberStatus({guild:i.guild,member,user:target},cfg);}
function isTargetTeam(roles,team){return Boolean(roles[team]||(team==='executive'&&roles.ownership));}
module.exports={
 data:new SlashCommandBuilder().setName('staff').setDescription('Astra employee workspace, onboarding, tasks and management records.')
 .addSubcommand(s=>s.setName('hub').setDescription('Open your personal staff workspace'))
 .addSubcommand(s=>s.setName('profile').setDescription('View staff training, shifts, work and tasks').addUserOption(o=>userOption(o)))
 .addSubcommand(s=>s.setName('onboard').setDescription('Management: assign onboarding to an existing team member')
   .addUserOption(o=>userOption(o,true)).addStringOption(o=>ui.roleOption(o))
   .addBooleanOption(o=>o.setName('notify').setDescription('Send a private onboarding message (default: yes)')))
 .addSubcommand(s=>s.setName('dashboard').setDescription('HR/management: operational staff summary'))
 .addSubcommand(s=>s.setName('roster').setDescription('HR/management: view recorded onboarding by team')
    .addStringOption(o=>ui.roleOption(o))
    .addIntegerOption(o=>o.setName('page').setDescription('Page number').setMinValue(1)))
 .addSubcommand(s=>s.setName('audit').setDescription('HR/management: view recent staff workspace actions')
   .addIntegerOption(o=>o.setName('page').setDescription('Audit page').setMinValue(1)))
 .addSubcommandGroup(g=>g.setName('tasks').setDescription('Assign, submit and review private team tasks')
   .addSubcommand(s=>s.setName('assign').setDescription('Management: assign a task to a member')
    .addUserOption(o=>userOption(o,true)).addStringOption(o=>o.setName('title').setDescription('Short task title').setRequired(true).setMaxLength(100))
    .addStringOption(o=>o.setName('description').setDescription('Requirements and completion criteria').setRequired(true).setMaxLength(1000))
    .addIntegerOption(o=>o.setName('due_hours').setDescription('Optional hours until deadline').setMinValue(1).setMaxValue(8760)))
   .addSubcommand(s=>s.setName('list').setDescription('List your tasks; authorized managers can inspect other members')
    .addUserOption(o=>userOption(o)).addStringOption(o=>o.setName('status').setDescription('Filter tasks').addChoices(...['assigned','submitted','returned','completed','cancelled','open','all'].map(value=>({name:value,value}))))
    .addIntegerOption(o=>o.setName('page').setDescription('Page number').setMinValue(1)))
   .addSubcommand(s=>s.setName('queue').setDescription('HR/management: view team-wide tasks')
    .addStringOption(o=>o.setName('status').setDescription('Filter tasks').addChoices(...['open','submitted','assigned','returned','completed','cancelled','all'].map(value=>({name:value,value}))))
    .addIntegerOption(o=>o.setName('page').setDescription('Page number').setMinValue(1)))
   .addSubcommand(s=>s.setName('view').setDescription('Read one task').addIntegerOption(idOption))
   .addSubcommand(s=>s.setName('complete').setDescription('Submit your assigned task for review').addIntegerOption(idOption).addStringOption(o=>noteOption(o,true)))
   .addSubcommand(s=>s.setName('review').setDescription('Management: approve or return a submitted task').addIntegerOption(idOption)
    .addStringOption(o=>o.setName('decision').setDescription('Review decision').setRequired(true).addChoices({name:'Approve',value:'approve'},{name:'Return for changes',value:'return'}))
    .addStringOption(o=>noteOption(o,true)))
   .addSubcommand(s=>s.setName('cancel').setDescription('Management: cancel an unfinished task').addIntegerOption(idOption).addStringOption(o=>noteOption(o,true)))),
 async execute(i){
  const {cfg,roles}=ui.context(i),g=i.guildId,uid=i.user.id;
  if(!roles.internal)return ui.deny(i);
  const group=i.options.getSubcommandGroup(false),sub=i.options.getSubcommand();
  const manage=ui.canManage(roles),inspect=ui.canInspect(roles);
  try{
   if(group==='tasks'){
    if(sub==='assign'){
     if(!manage)return ui.deny(i,'Only management can assign tasks.');
     const target=i.options.getUser('member',true),m=await ui.targetMember(i,target);
     if(!m||!actualTargetRoles(i,target,m,cfg).internal)return ui.deny(i,'Choose a current Astra Customs staff member.');
     const hours=i.options.getInteger('due_hours');
     const task=ops.assignTask(g,uid,target.id,i.options.getString('title',true),i.options.getString('description',true),hours?Date.now()+hours*3600000:null);
     return i.reply(taskCard(cfg,task));
    }
    if(sub==='list'){
     const target=i.options.getUser('member')||i.user;
     if(target.id!==uid&&!inspect)return ui.deny(i,'Only HR and management can view another member’s tasks.');
     const status=i.options.getString('status')||'open',page=i.options.getInteger('page')||1;
     const list=ops.tasks(g,target.id).filter(t=>status==='all'||(status==='open'?!closed(t):t.status===status));
     const rows=list.slice((page-1)*10,page*10);
     return i.reply(ui.card(cfg,'Staff Task Queue','<@'+target.id+'> · '+list.length+' matching tasks',
      [rows.map(taskLine).join('\n')||'No matching tasks on this page.'],
      'Page '+page+' of '+Math.max(1,Math.ceil(list.length/10))+' · /staff tasks view id:…'));
    }
    if(sub==='queue'){
     if(!inspect)return ui.deny(i,'Only HR and management can view the full task queue.');
     const status=i.options.getString('status')||'open',page=i.options.getInteger('page')||1;
     const list=ops.tasks(g).filter(t=>status==='all'||(status==='open'?!closed(t):t.status===status));
     return i.reply(ui.card(cfg,'Team Task Queue',list.length+' matching tasks',
      [list.slice((page-1)*10,page*10).map(t=>taskLine(t)+' · <@'+t.assignee+'>').join('\n')||'No tasks on this page.'],
      'Page '+page+' of '+Math.max(1,Math.ceil(list.length/10))+' · /staff tasks view id:…'));
    }
    const id=i.options.getInteger('id',true),task=ops.read(g).tasks[id];
    if(!task)return ui.deny(i,'Task not found.');
    if(sub==='view'){
     if(task.assignee!==uid&&!inspect)return ui.deny(i,'You may only view your own tasks.');
     return i.reply(taskCard(cfg,task));
    }
    if(sub==='complete'){
     const t=ops.changeTask(g,id,uid,'submit',i.options.getString('note',true));
     return i.reply(taskCard(cfg,t));
    }
    if(!manage)return ui.deny(i,'Only management can review or cancel tasks.');
    const action=sub==='cancel'?'cancel':i.options.getString('decision',true);
    return i.reply(taskCard(cfg,ops.changeTask(g,id,uid,action,i.options.getString('note',true))));
   }
   if(sub==='onboard'){
    if(!manage)return ui.deny(i,'Only management can assign onboarding.');
    const target=i.options.getUser('member',true),team=i.options.getString('team',true);
    if(['executive','manager','hr'].includes(team)&&!ownerOrExec(roles))return ui.deny(i,'Only executives can assign senior-team onboarding.');
    const m=await ui.targetMember(i,target);
    if(!m||!isTargetTeam(actualTargetRoles(i,target,m,cfg),team))
     return ui.deny(i,'That member must already hold the selected team role. Onboarding does not assign Discord roles.');
    ops.onboard(g,target.id,team,uid);
    const p=ops.progress(g,target.id,team);
    await i.reply(ui.card(cfg,'Onboarding Assigned','<@'+target.id+'> · '+GUIDE[team].label,
      ['**Read:** /handbook '+team,'**Acknowledge:** /handbook acknowledge team:'+team+' version:'+p.version,
       '**Training:** /training start team:'+team+' then /training quiz team:'+team,
       '**Status:** '+ui.statusText(p)],
      'No Discord roles or payment permissions were changed.'));
    if(i.options.getBoolean('notify')!==false){
     const sent=await target.send({content:'Welcome to Astra Customs! You have been assigned '+GUIDE[team].label+' onboarding. In the Astra server, run /training start team:'+team+' to begin. Your handbook and assessment are private.',allowedMentions:{parse:[]}}).then(()=>true).catch(()=>false);
     return i.followUp({content:sent?'Private onboarding notice sent.':'Onboarding saved, but DMs are unavailable. Ask the member to run /training start.',flags:MessageFlags.Ephemeral});
    }
    return;
   }
   if(sub==='roster'){
    if(!inspect)return ui.deny(i,'Only HR and management can view the onboarding roster.');
    const team=i.options.getString('team',true),page=i.options.getInteger('page')||1;
    const list=Object.keys(ops.read(g).members).map(id=>({id,p:ops.progress(g,id,team)}))
       .filter(({p})=>p.assigned||p.started||p.acknowledged);
    return i.reply(ui.card(cfg,'Onboarding Roster',GUIDE[team].label+' · '+list.length+' recorded members',
     [list.slice((page-1)*12,page*12).map(({id,p})=>'<@'+id+'> · '+ui.statusText(p)).join('\n')||'No recorded members on this page.'],
     'Page '+page+' of '+Math.max(1,Math.ceil(list.length/12))+' · This is recorded training history, not a live Discord-role membership list.'));
   }
   if(sub==='dashboard'||sub==='audit'){
    if(!inspect)return ui.deny(i,'Only HR and management can view staff workspace records.');
    const state=ops.read(g),members=Object.entries(state.members);
    if(sub==='audit'){
     const page=i.options.getInteger('page')||1,entries=state.audit.slice().reverse();
     return i.reply(ui.card(cfg,'Staff Operations Audit',entries.length+' retained actions',
       [entries.slice((page-1)*15,page*15).map(a=>ui.timestamp(a.at)+' · '+safe(a.action,80)+' · <@'+a.actor+'>'+(a.taskId?' · #'+a.taskId:'')+(a.role?' · '+a.role:'')).join('\n')||'No entries on this page.'],
       'Page '+page+' of '+Math.max(1,Math.ceil(entries.length/15))+' · Operational audit; not a disciplinary log.'));
    }
    const allTasks=ops.tasks(g),onboarding=members.flatMap(([id,m])=>Object.keys(m.onboarding||{}).map(team=>ops.progress(g,id,team)));
    return i.reply(ui.card(cfg,'Staff Operations Dashboard','**'+members.length+'** members with workspace records',
     ['**Training assignments**\n'+onboarding.filter(p=>p.complete).length+' completed / '+onboarding.length+' assigned',
      '**Shifts**\n'+members.filter(([,m])=>m.activeShift).length+' active · '+ui.duration(members.reduce((sum,[,m])=>sum+(m.shifts||[]).reduce((n,s)=>n+s.durationMs,0),0))+' recorded',
      '**Tasks**\n'+allTasks.filter(t=>!closed(t)).length+' open · '+allTasks.filter(t=>t.status==='submitted').length+' awaiting review · '+allTasks.filter(t=>t.status==='completed').length+' completed',
      '**Overdue open tasks:** '+allTasks.filter(t=>!closed(t)&&t.dueAt&&t.dueAt<Date.now()).length],
     'Counts reflect recorded operations, not attendance, productivity, or eligibility for promotions.'));
   }
   const target=sub==='hub'?i.user:i.options.getUser('member')||i.user;
   if(target.id!==uid&&!inspect)return ui.deny(i,'Only HR and management can inspect another member’s profile.');
   const p=ops.profile(g,target.id);
   const activeRoles=target.id===uid?ops.ROLES.filter(team=>roles[team]):ops.ROLES.filter(team=>p.training.find(x=>x.role===team&&(x.assigned||x.started||x.acknowledged)));
   const assignedTickets=tickets.list(g).filter(t=>!t.closedAt&&t.claimedBy===target.id).length;
   const assignedOrders=orders.listOrders(g).filter(o=>o.designerId===target.id&&!['Void','Cancelled','Delivered'].includes(o.status)).length;
   const open=p.tasks.filter(t=>!closed(t));
   return i.reply(ui.card(cfg,sub==='hub'?'My Staff Workspace':'Staff Profile','<@'+target.id+'>',
    ['**Training and handbook status**\n'+(activeRoles.map(team=>team+' · '+ui.statusText(p.training.find(x=>x.role===team))).join('\n')||'No recorded team training.'),
     '**Work records**\n'+assignedTickets+' open claimed tickets · '+assignedOrders+' open assigned orders\n'+p.shiftCount+' completed shifts · '+ui.duration(p.totalMs)+' recorded',
     '**Current shift:** '+(p.activeShift?p.activeShift.role+' · '+ui.duration(Date.now()-p.activeShift.startedAt):'Not on shift'),
     '**Open tasks**\n'+(open.slice(0,6).map(taskLine).join('\n')||'No open tasks.')],
     '/staff tasks list · /shift status · /training progress · /handbook directory. Statistics are informational, not automatic performance grades.'));
  }catch(e){return ui.expectedError(i,e);}
 }
};