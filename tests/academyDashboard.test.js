const test=require('node:test'),assert=require('node:assert/strict');
const dash=require('../utils/academyDashboard'),access=require('../utils/academyAccess'),training=require('../commands/training'),waves=require('../utils/academyWaves'),coc=require('../utils/chainOfCommand');
const user='123456789012345678',gid='academy-dashboard-test',other='123456789012345679';
const i=(role=coc.ids('executive')[1],id=user)=>({guildId:gid,user:{id},guild:{ownerId:other},member:{roles:{cache:new Map([[role,{}]])},permissions:{has:()=>true}}});
const cfg={brandName:'Astra Customs'};
test('training exposes exactly five subcommands and official ranks control dashboard access',()=>{
 assert.deepEqual(training.data.toJSON().options.map(x=>x.name),['manage','quiz','progress','results','publish-all']);
 for(const r of [...coc.ids('executive'),...coc.ids('ownership')])assert.ok(access.canManage(i(r)));
 for(const r of coc.ids('management')){assert.ok(!access.canManage(i(r)));assert.ok(access.canInspect(i(r)));}
 assert.ok(!access.canManage(i('random')));assert.ok(!access.canInspect(i('random')));
 for(const [track,team] of Object.entries({designer:'designer',support:'supervisory',manager:'management',hr:'management',partnership:'partnership',qc:'qualityControl'}))for(const role of coc.ids(team))assert.ok(access.teamAccess(i(role),track));
});
test('dashboard views serialize and preserve published questions and past attempts',()=>{
 const who=i();
 const old=waves.publish(gid,'designer',training.questions('designer'),'First',80,user);
 const active=waves.start(gid,'designer',user);
 for(const view of ['home','wave','bank','history','results','averages']){
  const p=dash.render(who,cfg,'designer',view,view==='results'?'0-1':'1');
  assert.ok(JSON.stringify(p).includes('academy_admin:'+user));
 }
 waves.edit(gid,'designer',training.questions('designer'),'edit',1,['Changed question',['One','Two','Three'],0]);
 assert.equal(waves.select(gid,'designer').questions[0][0],old.questions[0][0]);
 assert.equal(waves.select(gid,'designer').active[user].token,active.token);
});
test('dashboard interaction rejects unauthorized, foreign and stale actions',async()=>{
 const replies=[];
 const who={...i(),reply:async p=>replies.push(p)};
 await dash.handle({...who,customId:'academy_admin:'+other+':designer:bank:1'});
 await dash.handle({...who,member:i('random').member,customId:'academy_admin:'+user+':designer:bank:1'});
 await dash.handle({...who,customId:'academy_admin:'+user+':designer:confirmremove:1-old'});
 assert.equal(replies.length,3);assert.match(replies[0].content,/private/);assert.match(replies[2].content,/changed/);
});
test('question editing modal and department selection are wired to private controls',async()=>{
 let payload,modal;
 const who={...i(),update:async p=>payload=p,showModal:async m=>modal=m.toJSON()};
 await dash.handle({...who,customId:'academy_admin:'+user+':designer:team:0',values:['qc']});
 assert.match(JSON.stringify(payload),/Quality Control/);
 const bank=waves.view(gid,'qc',training.questions('qc')).draft;
 await dash.handle({...who,customId:'academy_admin:'+user+':qc:edit:1-'+dash.hash(bank)});
 assert.equal(modal.components.length,5);assert.match(modal.custom_id,/submitedit/);
});
