const test=require('node:test'),assert=require('node:assert/strict');
const access=require('../utils/paymentAccess'),coc=require('../utils/chainOfCommand'),payment=require('../commands/payment'),pool=require('../utils/paymentPool'),config=require('../utils/config'),roblox=require('../utils/roblox'),orders=require('../utils/orders');
const uid='123456789012345678',gid='payment-access-test',owner='123456789012345679';
const who=(role,id=uid)=>({guildId:gid,guild:{ownerId:owner},user:{id,tag:'Designer'},member:{roles:{cache:new Map(role?[[role,{}]]:[])},permissions:{has:()=>true}}});
const cfg={robloxUniverseId:'123',managerRoleIds:[],staffRoleIds:[]};
test('every official designer rank can create and inspect payments but not release reservations',()=>{
 for(const role of coc.ids('designer')){
  const i=who(role);
  for(const [sub,group] of [['create',null],['status',null],['link','verify'],['ownership','verify']])assert.equal(access.canUse(i,cfg,sub,group),true);
  assert.equal(access.canUse(i,cfg,'release',null),false);
  assert.equal(access.canLinkOrder(i,cfg,{designerId:uid}),true);
  assert.equal(access.canLinkOrder(i,cfg,{designerId:owner}),false);
  assert.equal(access.canViewSlot(i,cfg,{reserved:true,createdBy:uid}),true);
  assert.equal(access.canViewSlot(i,cfg,{reserved:true,createdBy:owner}),false);
 }
 for(const r of coc.MANAGEMENT_PLUS)assert.equal(access.canUse(who(r),cfg,'release',null),true);
 assert.equal(access.canUse(who(null,owner),cfg,'release',null),true);
 assert.equal(access.canUse(who('unrelated'),cfg,'create',null),false);
 assert.equal(access.canUse(who(coc.ids('qualityControl')[0]),cfg,'create',null),false);
});
test('designer payment command can create a normal link and preserves financial gates',async()=>{
 const originals={cfg:config.getConfig,ids:pool.getPoolIds,pick:pool.pickAvailable,update:roblox.updateGamePassPrice,find:orders.findOrder};
 const prior=process.env.ROBLOX_API_KEY;process.env.ROBLOX_API_KEY='test-key';
 let picked,price,output,deferred=0;
 const make=(opts={},sub='create',group=null)=>({...who(coc.ids('designer')[4]),options:{getSubcommand:()=>sub,getSubcommandGroup:()=>group,getInteger:k=>opts[k]??(k==='price'?100:null),getUser:()=>null,getString:()=>null},reply:async p=>output=p,deferReply:async()=>deferred++,editReply:async p=>output=p});
 try{
  config.getConfig=()=>cfg;pool.getPoolIds=()=>['123'];pool.pickAvailable=(g,n,t,m)=>{picked=m;return '123';};
  roblox.updateGamePassPrice=async o=>{price=o.price;return{success:true};};
  orders.findOrder=()=>({id:1,designerId:owner,customerId:'someone',status:'Not Paid',price:100});
  await payment.execute(make({package_id:1}));assert.match(output.content,/management approval/);assert.equal(deferred,0);
  await payment.execute(make({order_id:1}));assert.match(output.content,/assigned to you/);assert.equal(deferred,0);
  await payment.execute(make({},'release'));assert.match(output.content,/Management Team/);assert.equal(deferred,0);
  await payment.execute(make());assert.equal(deferred,1);assert.equal(picked.createdBy,uid);assert.equal(price,100);assert.match(JSON.stringify(output),/game-pass\/123/);
 }finally{config.getConfig=originals.cfg;pool.getPoolIds=originals.ids;pool.pickAvailable=originals.pick;roblox.updateGamePassPrice=originals.update;orders.findOrder=originals.find;if(prior===undefined)delete process.env.ROBLOX_API_KEY;else process.env.ROBLOX_API_KEY=prior;}
});
