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
function quizCard(cfg,role,active){
 const q=questions(role)[active.index];
 const row=new ActionRowBuilder().addComponents(q[1].map((_,i)=>new ButtonBuilder()
  .setCustomId('academy:'+role+':'+active.token+':'+active.index+':'+i)
  .setLabel(['A','B','C'][i]).setStyle(ButtonStyle.Primary)));
 return ui.card(cfg,'Training Quiz',handbook.GUIDE[role].label+' · Question '+(active.index+1)+' of '+active.count,
  ['**'+q[0]+'**',q[1].map((a,i)=>'**'+['A','B','C'][i]+'.** '+a).join('\n')],
  'Choose one answer. Progress is saved after every response. Pass mark: 80%.', [row]);
}
module.exports={
 questions,quizCard,
 data:new SlashCommandBuilder().setName('training').setDescription('Astra staff academy and role-specific interactive assessments.')
 .addSubcommand(s=>s.setName('start').setDescription('Start onboarding for a team').addStringOption(o=>ui.roleOption(o)))
 .addSubcommand(s=>s.setName('quiz').setDescription('Start or resume your interactive knowledge assessment').addStringOption(o=>ui.roleOption(o)))
 .addSubcommand(s=>s.setName('progress').setDescription('View your training progress or authorized staff progress').addStringOption(o=>ui.roleOption(o)).addUserOption(o=>o.setName('member').setDescription('HR and management only: another member'))),
 async execute(i){
  const {cfg,roles}=ui.context(i);
  const role=i.options.getString('team',true),sub=i.options.getSubcommand();
  if(!ui.teamAccess(roles,role)&&!(sub==='progress'&&ui.canInspect(roles)))return ui.deny(i);
  try{
   if(sub==='start'){
    ops.startTraining(i.guildId,i.user.id,role);
    const p=ops.progress(i.guildId,i.user.id,role);
    return i.reply(ui.card(cfg,'Welcome to Astra Academy',handbook.GUIDE[role].label,
     ['**01 / Read**  /handbook '+role,'**02 / Acknowledge**  /handbook acknowledge team:'+role+' version:'+p.version,
      '**03 / Assess**  /training quiz team:'+role,'**04 / Review**  /training progress team:'+role],
     'Training covers baseline operational standards; completion does not grant additional Discord permissions.'));
   }
   if(sub==='quiz'){
    const a=ops.startQuiz(i.guildId,i.user.id,role,questions(role).length);
    return i.reply(quizCard(cfg,role,a));
   }
   const target=i.options.getUser('member')||i.user;
   if(target.id!==i.user.id&&!ui.canInspect(roles))return ui.deny(i,'Only HR and management can inspect another member’s training.');
   const p=ops.progress(i.guildId,target.id,role);
   return i.reply(ui.card(cfg,'Training Progress','<@'+target.id+'> · '+handbook.GUIDE[role].label,
    ['**Handbook version:** '+p.version+'\n'+ui.statusText(p),
     '**Onboarding:** '+(p.complete?'Complete':p.assigned?'Assigned':p.started?'In progress':'Not started'),
     '**Last assessment:** '+(p.lastAttempt?p.lastAttempt.score+'/'+p.lastAttempt.count+' · '+(p.lastAttempt.passed?'Passed':'Not passed'):'No attempt'),
     '**Current quiz:** '+(p.active?p.active.index+'/'+p.active.count+' answered':'Not active')],
    'A current acknowledgement and passing assessment are both required.'));
  }catch(error){return ui.expectedError(i,error);}
 },
 async handleAnswer(i){
  const [,role,token,indexText,choiceText]=i.customId.split(':');
  const {cfg,roles}=ui.context(i);
  if(!ui.teamAccess(roles,role))return ui.deny(i);
  const index=Number(indexText),choice=Number(choiceText),q=questions(role)[index];
  if(!q||!Number.isInteger(choice)||choice<0||choice>=q[1].length)return ui.deny(i,'Invalid quiz choice.');
  try{
   const result=ops.answer(i.guildId,i.user.id,role,token,index,choice===q[2]);
   const payload=result.done?ui.card(cfg,'Assessment Results',result.passed?'**Passed!**':'**Not passed yet.**',
    ['**Score:** '+result.score+'/'+result.count+' ('+Math.round(result.score/result.count*100)+'%)',
     '**Handbook version:** '+result.version,'**Next step:** '+(result.passed?'Check /training progress and acknowledge the handbook.':'Review the handbook and retry /training quiz.')],
    'No role, pay or disciplinary decision is made automatically.'):quizCard(cfg,role,result);
   // An update preserves the existing message's privacy; only set V2 here.
   return i.update({...payload,flags:MessageFlags.IsComponentsV2});
  }catch(error){return ui.expectedError(i,error);}
 }
};