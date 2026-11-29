const test=require('node:test');
const assert=require('node:assert/strict');
const ops=require('../utils/staffOperations');
const {GUIDE}=require('../commands/handbook');
const training=require('../commands/training');
const staff=require('../commands/staff');
const waves=require('../utils/academyWaves');
const handbook=require('../commands/handbook');
const ui=require('../utils/staffUI');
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
test('published waves are independent of handbooks and draft edits, and resume safely',()=>{
 const defaults=training.questions('designer');
 const w=waves.publish(G,'designer',defaults,'November wave',80,A);
 const active=waves.start(G,'designer',U);
 assert.equal(waves.start(G,'designer',U).token,active.token);
 assert.throws(()=>waves.answer(G,'designer',B,active.token,0,1),/no longer active/);
 waves.edit(G,'designer',defaults,'edit',1,['New question',['A1','B1','C1'],0]);
 ops.editHandbook(G,'designer','daily',null,A);
 assert.equal(waves.select(G,'designer').questions[0][0],defaults[0][0]);
 waves.answer(G,'designer',U,active.token,0,defaults[0][2]);
 assert.throws(()=>waves.answer(G,'designer',U,active.token,0,1),/no longer active/);
 waves.setOpen(G,'designer',false,A);
 assert.throws(()=>waves.answer(G,'designer',U,active.token,1,0),/closed/);
 waves.setOpen(G,'designer',true,A);
 let result;
 for(let j=1;j<5;j++)result=waves.answer(G,'designer',U,active.token,j,defaults[j][2]);
 assert.equal(result.score,5);assert.equal(result.passed,true);
 assert.throws(()=>waves.start(G,'designer',U),/already completed/);
 waves.setOpen(G,'designer',false,A);
 const w2=waves.publish(G,'designer',defaults,'Second wave',80,A);
 assert.notEqual(w.id,w2.id);
 assert.equal(w2.questions[0][0],'New question');
 const next=waves.start(G,'designer',U);
 for(let j=0;j<5;j++)waves.answer(G,'designer',U,next.token,j,(next.questions[j][2]+1)%3);
 assert.equal(waves.person(G,'designer',U).average,50);
 assert.equal(waves.results(G,'designer',w.id).average,100);
 assert.equal(waves.results(G,'designer',w2.id).average,0);
 assert.equal(waves.results(G,'designer',w.id).rows.length,1);
 assert.equal(ops.progress(G,U,'designer').acknowledged,false);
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
test('all eight training teams have five questions and valid choices',()=>{
 for(const role of ops.ROLES){
  assert.ok(GUIDE[role]);
  const questions=training.questions(role);
  assert.equal(questions.length,5);
  for(const q of questions){assert.equal(q[1].length,3);assert.ok(q[2]>=0&&q[2]<3);}
 }
});
test('public customers cannot access training or staff dashboard',async()=>{
 for(const [cmd,sub,values] of [[training,'quiz',{team:'designer'}],[staff,'dashboard',{}]]){
  const x=i(cmd,sub,{values});
  await cmd.execute(x);
  assert.equal(x.replies[0].flags,MessageFlags.Ephemeral);
  assert.ok(x.replies[0].content.includes('role'));
 }
});
test('designer has private interactive quiz; wrong person or stale button cannot advance',async()=>{
 const guild=G+'-buttons';
 waves.publish(guild,'designer',training.questions('designer'),'Test wave',80,A);
 const x=i(training,'quiz',{guildId:guild,roles:['1566227474688381088'],values:{team:'designer'}});
 await training.execute(x);
 const p=x.replies[0];
 assert.ok(p.flags & MessageFlags.IsComponentsV2);
 assert.ok(p.flags & MessageFlags.Ephemeral);
 const a=waves.select(guild,'designer').active[U];
 const button='academy:designer:'+a.token+':0:1';
 const wrong=i(training,'quiz',{guildId:guild,id:B,roles:['1566227474688381088']});
 wrong.customId=button;
 await training.handleAnswer(wrong);
 assert.match(wrong.replies[0].content,/no longer active/);
 x.customId=button;
 await training.handleAnswer(x);
 assert.equal(waves.select(guild,'designer').active[U].index,1);
 await training.handleAnswer(x);
 assert.match(x.replies.at(-1).content,/no longer active/);
});
test('designer cannot view another employee profile or quiz scores',async()=>{
 const y=i(staff,'profile',{roles:['1566227474688381088'],values:{member:{id:B}}});
 await staff.execute(y);
 assert.match(y.replies[0].content,/Only HR and management/);
 const q=i(training,'results',{roles:['1566227474688381088'],values:{team:'designer'}});
 await training.execute(q);
 assert.match(q.replies[0].content,/Only HR and management/);
});
test('ordinary managers and administrators cannot change handbooks or quiz banks',async()=>{
 const previous=process.env.MANAGER_ROLE_IDS;
 process.env.MANAGER_ROLE_IDS='111111111111111111';
 try{
  const manager=i(handbook,'edit',{roles:['111111111111111111'],values:{team:'designer',section:'daily',text:'No'}});
  manager.member.permissions.has=()=>true;
  manager.customId='hb:'+U+':edit:designer:daily:1';
  await handbook.handle(manager);
  assert.match(manager.replies[0].content,/Only configured executives/);
  const q=i(training,'list',{roles:['111111111111111111'],group:'bank',values:{team:'designer'}});
  await training.execute(q);
  assert.match(q.replies[0].content,/Only configured executives/);
  manager.member.permissions.has=()=>true;
  assert.equal(ui.canEditDocs(manager),false);
 }finally{if(previous===undefined)delete process.env.MANAGER_ROLE_IDS;else process.env.MANAGER_ROLE_IDS=previous;}
});
test('staff hub renders with existing order/ticket stores without assigning new permissions',async()=>{
 const x=i(staff,'hub',{guildId:G+'-hub',roles:['1566227474688381088']});
 await staff.execute(x);
 assert.ok(x.replies[0].flags&MessageFlags.Ephemeral);
 assert.match(JSON.stringify(x.replies[0].components.map(c=>c.toJSON())),/My Staff Workspace/);
});
