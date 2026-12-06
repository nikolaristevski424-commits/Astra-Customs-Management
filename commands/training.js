const {SlashCommandBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,MessageFlags}=require('discord.js');
const ops=require('../utils/staffOperations');
const ui=require('../utils/staffUI');
const handbook=require('./handbook');
// Fixed baseline knowledge questions, independent of editable handbook text.
const common=[
 ['A member asks for your account password to verify a purchase. What do you do?',['Share it in a private ticket','Refuse and use approved verification tools','Ask them to send their password first'],1],
 ['You cannot meet an agreed deadline. What is the best response?',['Tell the customer and escalate early','Wait until the deadline passes','Close the ticket without explanation'],0],
 ['Where should confidential customer or employee records be discussed?',['In public chat','In any server where friends are present','Only in authorized private channels'],2]
];
const roleQuestions={
 designer:[
 ['Before beginning a paid commission, what should be confirmed?',['Just the requested color','Brief, price, deadline and payment arrangements','Only the designer payout'],1],
 ['Your design is ready for review. What should you use?',['/qc submit with the relevant work','/payout request to mark it delivered','/close immediately'],0]],
 support:[
 ['A ticket concerns a sensitive payment dispute. What should you do?',['Post the transcript publicly','Guess whether the payment succeeded','Keep the case private and escalate to management'],2],
 ['A customer has an unresolved issue. When should staff close the ticket?',['As soon as the channel is quiet','After resolution or the authorized closure process','Whenever another customer opens a ticket'],1]],
 moderator:[
 ['Before taking a disciplinary action, what should you collect?',['Relevant evidence and context','A rumor from another member','Nothing if you dislike the behavior'],0],
 ['You need to issue a staff infraction but do not hold HR permission. What should you do?',['Borrow a staff account','Escalate to an authorized HR reviewer','Issue it anyway'],1]],
 hr:[
 ['What should a staff disciplinary record contain?',['An insult directed at the employee','Only the final outcome','An accurate reason and relevant evidence'],2],
 ['You have a personal conflict with a staff member under review. What is appropriate?',['Request an independent reviewer','Issue an infraction without review','Share private evidence publicly'],0]],
 manager:[
 ['When should an order be marked paid?',['As soon as a link is created','Only after payment is properly confirmed','When a designer asks for a payout'],1],
 ['A customer reports a missing delivery. What should happen?',['Close the ticket immediately','Check the order and evidence; coordinate a resolution','Ask the customer to pay again without checking'],1]],
 partnership:[
 ['What should be checked before publishing a partnership?',['Only the server icon','A valid invite, approval and duplicate status','The number of pings you can send'],1],
 ['Who may publish a paid advertisement using ownership-only tools?',['Anyone with a partner role','Any customer','Authorized ownership'],2]],
 qc:[
 ['What is the basis of a quality review?',['The customer brief, references and workmanship','Whether the designer is a friend','How expensive the commission is'],0],
 ['A submission needs corrections. What is the best next step?',['Approve it anyway','Give specific constructive feedback and request rework','Delete all evidence'],1]],
 executive:[
 ['Before approving a payout, what should be checked?',['The designer’s popularity','The verified payment, eligible amount and supporting records','Only the customer’s display name'],1],
 ['An employee is on an approved LOA. How should activity checks handle them?',['Apply the same automatic notice regardless','Remove their roles automatically','Respect the LOA exemption'],2]]
};
function questions(role){return [...common,...(roleQuestions[role]||[])];}
const waves=require('../utils/academyWaves');
const store=require('../utils/store');
const coc=require('../utils/chainOfCommand');
const executivePlus=[...coc.ids('executive'),...coc.ids('ownership')];
function canMassPublish(i){
 return !!i.member&&!!i.user?.id&&(i.guild?.ownerId===i.user.id||coc.has(i.member,executivePlus));
}
async function massPublish(i,cfg){
 if(!canMassPublish(i))return ui.deny(i,'Only Executive Team and Ownership can mass publish quizzes.');
 let result;
 try{
  result=waves.publishAll(i.guildId,questions,i.options.getString('name',true),i.options.getInteger('pass')??80,i.user.id,i.options.getInteger('hours')??null);
 }catch(e){
  if(/^Invalid /.test(e.message))return ui.deny(i,e.message);
  throw e;
 }
 await i.deferReply({flags:MessageFlags.Ephemeral});
 let note='No public announcement or role change was made.';
 try{await store.flushStore('academyWaves');}catch(e){note+=' Database synchronization pending; retain local data.';}
 const lines=result.published.map(w=>'**'+w.role+'** · Wave #'+w.id+' · '+w.count+' questions');
 const skipped=result.skipped.map(w=>'**'+w.role+'** · '+(w.reason||'Wave #'+w.id+' already open; unchanged'));
 const deadline=result.published[0]?.closesAt;
 const payload=ui.card(cfg,'Mass Quiz Publication',result.published.length+' of '+ops.ROLES.length+' Academy tracks published',
  ['**New waves**\n'+(lines.join('\n')||'None'),'**Skipped**\n'+(skipped.join('\n')||'None'), '**Pass mark:** '+(i.options.getInteger('pass')??80)+'% · **Deadline:** '+(deadline?ui.timestamp(deadline):'Until manually closed')],note+' Staff use /training quiz with their team.');
 // The original deferred response is already private.
 delete payload.flags;
 payload.flags=MessageFlags.IsComponentsV2;
 return i.editReply(payload);
}

const pct=n=>n===null?'No completed attempts':n.toFixed(1)+'%';
function quizCard(cfg,role,active){
 const q=active.questions[active.index];
 const row=new ActionRowBuilder().addComponents(q[1].map((_,i)=>new ButtonBuilder()
  .setCustomId('academy:'+role+':'+active.token+':'+active.index+':'+i)
  .setLabel(['A','B','C'][i]).setStyle(ButtonStyle.Primary)));
 return ui.card(cfg,'Academy Assessment','Wave #'+active.waveId+' · '+role+' · Question '+(active.index+1)+' of '+active.count,
  ['**'+q[0]+'**',q[1].map((a,i)=>'**'+['A','B','C'][i]+'.** '+a).join('\n')],
  'One completed attempt per wave. Progress is saved. Pass mark: '+active.pass+'%.',[row]);
}
const team=o=>ui.roleOption(o);
const waveOption=o=>o.setName('wave').setDescription('Wave ID (defaults to latest)');
const pageOption=o=>o.setName('page').setDescription('Results page').setMinValue(1);
const indexOption=o=>o.setName('number').setDescription('Question number from /training bank list').setRequired(true).setMinValue(1).setMaxValue(20);
function questionOptions(s){return s
 .addStringOption(o=>o.setName('question').setDescription('Question text').setRequired(true).setMaxLength(500))
 .addStringOption(o=>o.setName('a').setDescription('Answer A').setRequired(true).setMaxLength(300))
 .addStringOption(o=>o.setName('b').setDescription('Answer B').setRequired(true).setMaxLength(300))
 .addStringOption(o=>o.setName('c').setDescription('Answer C').setRequired(true).setMaxLength(300))
 .addIntegerOption(o=>o.setName('correct').setDescription('Correct answer').setRequired(true).addChoices({name:'A',value:0},{name:'B',value:1},{name:'C',value:2}));}
function status(w){return !w?'Not published':waves.isOpen(w)?'Open':'Closed';}
module.exports={
 questions,quizCard,canMassPublish,massPublish,
 data:new SlashCommandBuilder().setName('training').setDescription('Independent Astra Academy assessments, quiz waves and results.')
 .addSubcommand(s=>s.setName('start').setDescription('View Academy availability for your team').addStringOption(team))
 .addSubcommand(s=>s.setName('quiz').setDescription('Start or resume the current quiz wave').addStringOption(team))
 .addSubcommand(s=>s.setName('progress').setDescription('View your assessment history or authorized staff results').addStringOption(team).addUserOption(o=>o.setName('member').setDescription('HR/management: another member')).addIntegerOption(pageOption))
 .addSubcommand(s=>s.setName('results').setDescription('HR/management: individual scores and team average for a wave').addStringOption(team).addIntegerOption(o=>waveOption(o).setMinValue(1)).addIntegerOption(pageOption))
 .addSubcommand(s=>s.setName('averages').setDescription('HR/management: per-person averages across published waves').addStringOption(team).addIntegerOption(pageOption))
 .addSubcommandGroup(g=>g.setName('bank').setDescription('Executive-only question bank controls')
   .addSubcommand(s=>s.setName('list').setDescription('Inspect draft questions and answer key').addStringOption(team).addIntegerOption(pageOption))
   .addSubcommand(s=>questionOptions(s.setName('add').setDescription('Add a draft question').addStringOption(team)))
   .addSubcommand(s=>questionOptions(s.setName('edit').setDescription('Replace a draft question').addStringOption(team).addIntegerOption(indexOption)))
   .addSubcommand(s=>s.setName('remove').setDescription('Remove a draft question').addStringOption(team).addIntegerOption(indexOption))
   .addSubcommand(s=>s.setName('reset').setDescription('Restore the built-in question bank').addStringOption(team).addBooleanOption(o=>o.setName('confirm').setDescription('Confirm reset').setRequired(true))))
 .addSubcommandGroup(g=>g.setName('wave').setDescription('Executive-only quiz scheduling and availability')
   .addSubcommand(s=>s.setName('publish').setDescription('Publish a new wave using the current draft questions').addStringOption(team)
      .addStringOption(o=>o.setName('name').setDescription('Wave title').setRequired(true).setMaxLength(80))
      .addIntegerOption(o=>o.setName('pass').setDescription('Passing percentage (default 80)').setMinValue(1).setMaxValue(100))
      .addIntegerOption(o=>o.setName('hours').setDescription('Optional duration before automatic closure').setMinValue(1).setMaxValue(8760)))
   .addSubcommand(s=>s.setName('publish-all').setDescription('Publish quizzes for every Academy team; skip open waves')
      .addStringOption(o=>o.setName('name').setDescription('Shared wave title').setRequired(true).setMaxLength(80))
      .addIntegerOption(o=>o.setName('pass').setDescription('Passing percentage (default 80)').setMinValue(1).setMaxValue(100))
      .addIntegerOption(o=>o.setName('hours').setDescription('Optional duration before automatic closure').setMinValue(1).setMaxValue(8760)))
   .addSubcommand(s=>s.setName('open').setDescription('Reopen the current wave').addStringOption(team))
   .addSubcommand(s=>s.setName('close').setDescription('Close the current wave, retaining all progress').addStringOption(team))
   .addSubcommand(s=>s.setName('list').setDescription('View published wave history').addStringOption(team).addIntegerOption(pageOption))),
 async execute(i){
  const {cfg,roles}=ui.context(i),g=i.guildId,uid=i.user.id;
  const sub=i.options.getSubcommand(),group=i.options.getSubcommandGroup(false);
  if(group==='wave'&&sub==='publish-all')return massPublish(i,cfg);
  const role=i.options.getString('team',true);
  const defaults=questions(role),page=i.options.getInteger('page')||1;
  if(group&&!ui.canEditDocs(i))return ui.deny(i,'Only configured executives and ownership can change Academy settings.');
  const inspecting=['results','averages'].includes(sub)&&!group;
  if(inspecting&&!ui.canInspect(roles))return ui.deny(i,'Only HR and management can view team results.');
  if(!group&&!inspecting&&!ui.teamAccess(roles,role)&&!(sub==='progress'&&ui.canInspect(roles)))return ui.deny(i);
  try{
   if(group==='bank'){
    if(sub==='list'){
      const bank=waves.view(g,role,defaults).draft;
      return i.reply(ui.card(cfg,'Draft Question Bank',role+' · '+bank.length+' questions',
       bank.slice((page-1)*2,page*2).map((q,j)=>'**'+((page-1)*2+j+1)+'. '+q[0]+'**\n'+q[1].map((a,k)=>['A','B','C'][k]+'. '+a+(k===q[2]?' [correct]':'')).join('\n')),
       'Page '+page+' of '+Math.max(1,Math.ceil(bank.length/2))+'. Edits only affect future waves.'));
    }
    if(sub==='reset'&&!i.options.getBoolean('confirm'))return ui.deny(i,'Confirm the reset first.');
    const q=['add','edit'].includes(sub)?[i.options.getString('question',true),['a','b','c'].map(x=>i.options.getString(x,true)),i.options.getInteger('correct',true)]:null;
    const bank=waves.edit(g,role,defaults,sub,i.options.getInteger('number'),q);
    return i.reply(ui.card(cfg,'Question Bank Updated',role+' · '+bank.length+' draft questions',[],'Published waves and historical results are unchanged.'));
   }
   if(group==='wave'){
    if(sub==='list'){
     const t=waves.view(g,role,defaults),list=t.waves.slice().reverse();
     return i.reply(ui.card(cfg,'Quiz Waves',role+' · '+list.length+' published waves',
      [list.slice((page-1)*12,page*12).map(w=>'**#'+w.id+' '+w.name+'** · '+(w.id===t.current?status(w):'Archived')+' · '+Object.keys(w.attempts).length+' submissions').join('\n')||'No waves published.'],
      'Page '+page+' of '+Math.max(1,Math.ceil(list.length/12))));
    }
    const w=sub==='publish'?waves.publish(g,role,defaults,i.options.getString('name',true),i.options.getInteger('pass')||80,uid,i.options.getInteger('hours')):waves.setOpen(g,role,sub==='open',uid);
    return i.reply(ui.card(cfg,'Quiz Wave Updated','#'+w.id+' · '+w.name,
     ['**Availability:** '+status(w),'**Questions:** '+w.questions.length+' · **Pass mark:** '+w.pass+'%','**Deadline:** '+(w.closesAt?ui.timestamp(w.closesAt):'Until manually closed')],
     'Participants: /training quiz team:'+role+'. No public announcement or role change was made.'));
   }
   if(sub==='results'){
    const result=waves.results(g,role,i.options.getInteger('wave')),w=result.wave;
    return i.reply(ui.card(cfg,'Wave Results','#'+w.id+' · '+w.name,
      ['**Average:** '+pct(result.average)+' · **Passed:** '+result.passed+'/'+result.rows.length+' · **In progress:** '+result.active,
       result.rows.slice((page-1)*15,page*15).map(a=>'<@'+a.userId+'> · '+a.score+'/'+a.count+' ('+pct(a.percent)+') · '+(a.passed?'Passed':'Not passed')).join('\n')||'No completed results on this page.'],
      'Page '+page+' of '+Math.max(1,Math.ceil(result.rows.length/15))+' · Incomplete attempts are excluded from averages.'));
   }
   if(sub==='averages'){
    const t=waves.view(g,role),ids=[...new Set(t.waves.flatMap(w=>Object.keys(w.attempts)))];
    return i.reply(ui.card(cfg,'Individual Assessment Averages',role+' · '+ids.length+' participants',
     [ids.slice((page-1)*15,page*15).map(id=>{const p=waves.person(g,role,id);return '<@'+id+'> · '+pct(p.average)+' · '+p.rows.length+' completed waves';}).join('\n')||'No completed waves yet.'],
     'Page '+page+' of '+Math.max(1,Math.ceil(ids.length/15))+' · Each completed wave has equal weight.'));
   }
   if(sub==='start'){
    const w=waves.select(g,role);
    return i.reply(ui.card(cfg,'Astra Academy',role+' · '+status(w),
     [w?'**Current wave:** #'+w.id+' '+w.name+' · '+w.questions.length+' questions':'No quiz wave published yet.',
      '**Participate:** /training quiz team:'+role,'**Your scores:** /training progress team:'+role],
     'Handbooks are independent reference guides. No acknowledgement is required to take a quiz.'));
   }
   if(sub==='quiz')return i.reply(quizCard(cfg,role,waves.start(g,role,uid)));
   const target=i.options.getUser('member')||i.user;
   if(target.id!==uid&&!ui.canInspect(roles))return ui.deny(i,'Only HR and management can view another member’s scores.');
   const p=waves.person(g,role,target.id),legacy=ops.read(g).members[target.id]?.training?.[role]?.attempts||[];
   return i.reply(ui.card(cfg,'Assessment History','<@'+target.id+'> · '+role,
    ['**Wave average:** '+pct(p.average)+' · **Completed waves:** '+p.rows.length,
     p.rows.slice().reverse().slice((page-1)*10,page*10).map(a=>'#'+a.waveId+' '+a.name+' · '+a.score+'/'+a.count+' · '+(a.passed?'Passed':'Not passed')).join('\n')||'No completed waves on this page.',
     '**Previous Academy:** '+legacy.length+' legacy attempts'+(legacy.length?' · average '+pct(legacy.reduce((sum,a)=>sum+a.score/a.count*100,0)/legacy.length):'')],
    'Page '+page+' of '+Math.max(1,Math.ceil(p.rows.length/10))+' · Legacy attempts are retained separately.'));
  }catch(e){return ui.expectedError(i,e);}
 },
 async handleAnswer(i){
  const [,role,token,index,choice]=i.customId.split(':'),{cfg,roles}=ui.context(i);
  if(!ui.teamAccess(roles,role))return ui.deny(i);
  try{
   const a=waves.answer(i.guildId,role,i.user.id,token,Number(index),Number(choice));
   const payload=a.done?ui.card(cfg,'Assessment Complete',a.passed?'Passed':'Not passed',
    ['**Wave:** #'+a.waveId,'**Score:** '+a.score+'/'+a.count+' · '+pct(a.score/a.count*100)],
    'Your result is saved. Contact an executive for questions; no roles or penalties change automatically.'):quizCard(cfg,role,a);
   return i.update({...payload,flags:MessageFlags.IsComponentsV2});
  }catch(e){return ui.expectedError(i,e);}
 }
};