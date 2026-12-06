const test=require('node:test'),assert=require('node:assert/strict');
const waves=require('../utils/academyWaves'),training=require('../commands/training'),ops=require('../utils/staffOperations'),coc=require('../utils/chainOfCommand');
test('mass publishing uses all Academy tracks, shared deadline and preserves current waves',()=>{
 const g='mass-publish-test',now=Date.now(),actor='123456789012345678';
 const old=waves.publish(g,'designer',training.questions('designer'),'Existing',80,actor);
 const active=waves.start(g,'designer',actor);
 const result=waves.publishAll(g,training.questions,'December',85,actor,168,now);
 assert.equal(result.published.length,ops.ROLES.length-1);
 assert.deepEqual(result.skipped,[{role:'designer',id:old.id}]);
 assert.equal(waves.select(g,'designer').active[actor].token,active.token);
 for(const w of result.published){
  const saved=waves.select(g,w.role);
  assert.equal(saved.pass,85);assert.equal(saved.closesAt,now+168*3600000);
  assert.equal(saved.name,'December');assert.deepEqual(saved.questions,training.questions(w.role));
 }
 assert.equal(new Set(result.published.map(w=>w.id)).size,result.published.length);
 const repeat=waves.publishAll(g,training.questions,'Again',80,actor,null,now);
 assert.equal(repeat.published.length,0);assert.equal(repeat.skipped.length,ops.ROLES.length);
});
test('mass publish keeps empty banks and invalid requests do not partially publish',()=>{
 const g='mass-empty-bank',actor='123456789012345678';
 for(let n=training.questions('qc').length;n>0;n--)waves.edit(g,'qc',training.questions('qc'),'remove',n);
 assert.throws(()=>waves.publishAll(g,training.questions,'Test',0,actor),/Invalid pass mark/);
 assert.equal(waves.select(g,'designer'),null);
 const result=waves.publishAll(g,training.questions,'Test',80,actor);
 assert.ok(result.skipped.some(x=>x.role==='qc'&&x.reason==='Empty question bank'));
 assert.equal(waves.select(g,'qc'),null);
});
test('official executive and ownership roles can mass publish; management and administrator alone cannot',async()=>{
 const id='123456789012345678',owner='123456789012345679';
 const i=(role,uid=id)=>({user:{id:uid},guild:{ownerId:owner},member:{roles:{cache:new Map(role?[[role,{}]]:[])},permissions:{has:()=>true}}});
 for(const role of [...coc.ids('executive'),...coc.ids('ownership')])assert.equal(training.canMassPublish(i(role)),true);
 for(const role of coc.ids('management'))assert.equal(training.canMassPublish(i(role)),false);
 assert.equal(training.canMassPublish(i()),false);assert.equal(training.canMassPublish(i(null,owner)),true);
 const cmd=training.data.toJSON().options.find(x=>x.name==='wave').options.find(x=>x.name==='publish-all');
 assert.deepEqual(cmd.options.map(x=>x.name),['name','pass','hours']);
 const replies=[];
 await training.massPublish({...i(coc.ids('management')[0]),reply:async p=>replies.push(p)},{});
 assert.match(replies[0].content,/Only Executive Team/);
});
