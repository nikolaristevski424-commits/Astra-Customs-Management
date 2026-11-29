const test=require('node:test');
const assert=require('node:assert/strict');
const ops=require('../utils/staffOperations');
const {GUIDE}=require('../commands/handbook');
const training=require('../commands/training');
const staff=require('../commands/staff');
const shift=require('../commands/shift');
const config=require('../utils/config');
const {MessageFlags,Collection}=require('discord.js');
const G='staff-ops-test-'+Date.now(),U='123456789012345678',A='123456789012345679',B='123456789012345680';
function i(command,sub,{id=U,roles=[],group=null,values={},guildId=G}={}){
 const opts={getSubcommand:()=>sub,getSubcommandGroup:()=>group};
 for(const type of ['String','Integer','Boolean','User'])opts['get'+type]=key=>values[key]??null;
 return{guildId,user:{id},member:{id,permissions:{has:()=>false},roles:{cache:new Map(roles.map(r=>[r,{id:r}]))}},
 guild:{ownerId:'999999999999999999',members:{fetch:async()=>null}},client:{commands:new Collection([[command.data.name,command]])},
 options:opts,replies:[],reply(p){this.replies.push(p);return Promise.resolve(p);},update(p){this.replies.push(p);return Promise.resolve(p);}};
}
test('onboarding, handbook revisions and acknowledgement require current version',()=>{
 ops.onboard(G,U,'designer',A);
 assert.equal(ops.progress(G,U,'designer').assigned,true);
 ops.acknowledge(G,U,'designer',1);
 assert.equal(ops.progress(G,U,'designer').acknowledged,true);
 const revised=ops.editHandbook(G,'designer','daily','A revised routine.',A);
 assert.equal(revised.version,2);
 assert.equal(ops.progress(G,U,'designer').acknowledged,false);
 assert.throws(()=>ops.acknowledge(G,U,'designer',1),/changed/);
 ops.acknowledge(G,U,'designer',2);
 assert.equal(ops.progress(G,U,'designer').acknowledged,true);
 assert.equal(ops.handbook(G,'designer').sections.daily,'A revised routine.');
});
test('quiz is resumable, isolated to the member and cannot replay answers',()=>{
 const a=ops.startQuiz(G,U,'designer',5);
 assert.equal(ops.startQuiz(G,U,'designer',5).token,a.token);
 assert.throws(()=>ops.answer(G,B,'designer',a.token,0,true),/no longer active/);
 let result=ops.answer(G,U,'designer',a.token,0,true);
 assert.equal(result.index,1);
 assert.throws(()=>ops.answer(G,U,'designer',a.token,0,true),/no longer active/);
 for(let index=1;index<5;index++)result=ops.answer(G,U,'designer',a.token,index,index!==4);
 assert.equal(result.done,true);assert.equal(result.score,4);assert.equal(result.passed,true);
 assert.equal(ops.progress(G,U,'designer').complete,true);
 assert.throws(()=>ops.startQuiz(G,U,'designer',5),/already passed/);
 ops.editHandbook(G,'designer','daily',null,A);
 assert.equal(ops.progress(G,U,'designer').complete,false);
 assert.notEqual(ops.startQuiz(G,U,'designer',5).token,a.token);
});
test('task review protects ownership and supports revision, approval and audit',()=>{
 const t=ops.assignTask(G,A,U,'Finish a banner','Upload final QC screenshots',Date.now()+3600000);
 assert.throws(()=>ops.changeTask(G,t.id,B,'submit','Wrong user'),/assigned team member/);
 assert.throws(()=>ops.changeTask(G,t.id,A,'approve','Too early'),/submitted/);
 assert.equal(ops.changeTask(G,t.id,U,'submit','Evidence').status,'submitted');
 assert.throws(()=>ops.changeTask(G,t.id,U,'approve','Self approval'),/own task/);
 assert.equal(ops.changeTask(G,t.id,A,'return','Adjust spacing').status,'returned');
 ops.changeTask(G,t.id,U,'submit','New proof');
 assert.equal(ops.changeTask(G,t.id,A,'approve','Reviewed').status,'completed');
 assert.throws(()=>ops.changeTask(G,t.id,A,'cancel','Oops'),/already closed/);
 assert.equal(ops.tasks(G,U).length,1);
 assert.equal(ops.tasks(G,B).length,0);
 assert.equal(ops.tasks(G+'-other',U).length,0);
 assert.ok(ops.read(G).audit.some(a=>a.action==='task.approve'));
});
test('shift records reject overlapping shifts and use exact elapsed time',()=>{
 ops.startShift(G,U,'designer',1000);
 assert.throws(()=>ops.startShift(G,U,'designer',2000),/active shift/);
 const closed=ops.endShift(G,U,U,'',61000);
 assert.equal(closed.durationMs,60000);
 assert.equal(ops.profile(G,U).totalMs,60000);
 assert.equal(ops.profile(G,U).activeShift,null);
 assert.throws(()=>ops.endShift(G,U),/No active shift/);
});
test('all eight training teams have five questions and valid choices',()=>{
 for(const role of ops.ROLES){
  assert.ok(GUIDE[role]);
  const questions=training.questions(role);
  assert.equal(questions.length,5);
  for(const q of questions){assert.equal(q[1].length,3);assert.ok(q[2]>=0&&q[2]<3);}
 }
});
test('public customers cannot access training, shifts or staff dashboard',async()=>{
 for(const [cmd,sub,values] of [[training,'quiz',{team:'designer'}],[shift,'start',{team:'designer'}],[staff,'dashboard',{}]]){
  const x=i(cmd,sub,{values});
  await cmd.execute(x);
  assert.equal(x.replies[0].flags,MessageFlags.Ephemeral);
  assert.ok(x.replies[0].content.includes('role'));
 }
});
test('designer has private interactive quiz; wrong person or stale button cannot advance',async()=>{
 const guild=G+'-buttons';
 const x=i(training,'quiz',{guildId:guild,roles:['1566227474688381088'],values:{team:'designer'}});
 await training.execute(x);
 const p=x.replies[0];
 assert.ok(p.flags & MessageFlags.IsComponentsV2);
 assert.ok(p.flags & MessageFlags.Ephemeral);
 const a=ops.progress(guild,U,'designer').active;
 const button='academy:designer:'+a.token+':0:1';
 const wrong=i(training,'quiz',{guildId:guild,id:B,roles:['1566227474688381088']});
 wrong.customId=button;
 await training.handleAnswer(wrong);
 assert.match(wrong.replies[0].content,/no longer active/);
 x.customId=button;
 await training.handleAnswer(x);
 assert.equal(ops.progress(guild,U,'designer').active.index,1);
 await training.handleAnswer(x);
 assert.match(x.replies.at(-1).content,/no longer active/);
});
test('LOA role blocks shift start and designer cannot view another employee profile',async()=>{
 const x=i(shift,'start',{roles:['1566227474688381088','1507411048167112724'],values:{team:'designer'}});
 await shift.execute(x);
 assert.match(x.replies[0].content,/on LOA/);
 const y=i(staff,'profile',{roles:['1566227474688381088'],values:{member:{id:B}}});
 await staff.execute(y);
 assert.match(y.replies[0].content,/Only HR and management/);
});
test('staff hub renders with existing order/ticket stores without assigning new permissions',async()=>{
 const x=i(staff,'hub',{guildId:G+'-hub',roles:['1566227474688381088']});
 await staff.execute(x);
 assert.ok(x.replies[0].flags&MessageFlags.Ephemeral);
 assert.match(JSON.stringify(x.replies[0].components.map(c=>c.toJSON())),/My Staff Workspace/);
});
