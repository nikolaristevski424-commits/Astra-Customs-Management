const test=require('node:test'),assert=require('node:assert/strict');
const coc=require('../utils/chainOfCommand'),special=require('../utils/specialTickets'),transfer=require('../utils/ticketTransfer'),tickets=require('../utils/tickets'),assign=require('../utils/ticketAssignments');
const {ChannelType}=require('discord.js');
const user='123456789012345678',owner='123456789012345679',channelId='123456789012345680';
const member=(roles=[],admin=false)=>({roles:{cache:new Map(roles.map(id=>[id,{}]))},permissions:{has:()=>admin}});
test('every management executive and ownership rank can infract; lower teams cannot',()=>{
 for(const id of coc.MANAGEMENT_PLUS)assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:user},member:member([id])}),true,id);
 for(const team of ['qualityControl','supervisory','designer','packages','partnership'])for(const id of coc.ids(team))assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:user},member:member([id])}),false,id);
 assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:user},member:member([],true)}),false);
 assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:owner},member:member()}),true);
});
test('support includes all private reviewer roles but private routes stay restricted',()=>{
 const roles=special.SUPPORT_ROLE_IDS;
 const guild={roles:{cache:new Map(roles.map(id=>[id,{}]))}};
 assert.ok([...special.TYPES.management.roleIds,...special.TYPES.report.roleIds,...coc.MANAGEMENT_PLUS].every(id=>special.supportRoles(guild).includes(id)));
 assert.deepEqual(transfer.route(guild,{},'management').roles,special.TYPES.management.roleIds);
 assert.deepEqual(transfer.route(guild,{},'report').roles,special.TYPES.report.roleIds);
 assert.ok(!transfer.route(guild,{},'report').roles.includes(coc.SUPERVISORY[0]));
 const gid='coc-claim',id=coc.ids('executive')[1];
 tickets.create(gid,channelId,{type:'support',userId:user,staffRoleIds:[]});
 const i={guildId:gid,channelId,guild:{ownerId:owner},user:{id:owner+'1'},member:member([id])};
 assert.equal(assign.change(i,{},channelId,'claim').ticket.claimedBy,i.user.id);
});
test('existing support repair only adds role overwrites in verified general channels',async()=>{
 const gid='coc-repair',roles=special.SUPPORT_ROLE_IDS,edits=[],fetches=[];
 const guild={id:gid,roles:{cache:new Map(roles.map(id=>[id,{}]))}};
 tickets.create(gid,channelId,{type:'support',userId:user,staffRoleIds:[],claimedBy:owner});
 tickets.create(gid,'private',{type:'report',userId:user});
 tickets.create(gid,'order',{type:'order',userId:user});
 tickets.create(gid,'closed',{type:'support',userId:user,closedAt:1});
 const channel={guildId:gid,parentId:'support-category',type:ChannelType.GuildText,topic:'ASTRA-TICKET:v1|type=support|opener='+user,permissionOverwrites:{cache:new Map(),edit:async(id,p)=>edits.push({id,p})}};
 const result=await transfer.syncSupport({user:{id:'bot'},channels:{fetch:async id=>{fetches.push(id);return channel;}}},guild,{ticketCategoryId:'support-category'});
 assert.deepEqual(fetches,[channelId]);assert.equal(result.updated,1);
 assert.deepEqual(edits.map(x=>x.id),roles);assert.ok(edits.every(x=>x.p.ViewChannel&&x.p.SendMessages&&x.p.ReadMessageHistory));
 assert.deepEqual(tickets.get(gid,channelId).staffRoleIds,roles);assert.equal(tickets.get(gid,channelId).claimedBy,owner);
 assert.equal(tickets.get(gid,'private').staffRoleIds,undefined);
});

test('Dec 24 chain of command exactly follows the supplied eight teams and 38 roles',()=>{
 const expected={
 ownership:['1538963559986372719','1566940786170405065','1516789574905368636','1507954469499961417'],
 executive:['1565167431666769970','1583157564076458125','1565167662252953600','1583157769475981453','1583158054013374604','1583158134757924965'],
 management:['1577349836728959158','1555683709389111398','1583158337900388382','1583158551260692590','1583158659545043004','1583158727282925722'],
 qualityControl:['1585680390826233970','1583160262846840852','1497416896600080445','1585690459068436612','1583160544972767243'],
 supervisory:['1497415634915561603','1584910908734578861','1584911076284305488','1577350441434615918','1584911579798052934','1584911646214725813'],
 designer:['1566227474688381088','1585527571985076264','1497420194807808174','1497420310599700560','1497420258900709426'],
 packages:['1555683022244683846','1584909834484973700','1584909936624926851','1584910141847904358'],
 partnership:['1565689738906574940','1565690301115404390']};
 assert.deepEqual(Object.fromEntries(Object.keys(coc.COC).map(team=>[team,coc.ids(team)])),expected);
 assert.equal(new Set(Object.values(expected).flat()).size,38);
 for(const id of [...Object.keys(coc.ROLE_REPLACEMENTS),...coc.RETIRED_WITHOUT_REPLACEMENT]){
  assert.ok(!Object.values(expected).flat().includes(id));
  assert.equal(coc.canInfract({guild:{ownerId:owner},user:{id:user},member:member([id])}),false);
 }
 assert.equal(coc.COC.management[1][0],'Head Manager');
 assert.equal(coc.COC.executive[2][0],'Senior Executive');
 assert.equal(coc.COC.qualityControl[2][0],'Quality Controller');
});
test('configuration migrates only known deleted role IDs, preserves active and non-chain IDs and commission percentages',()=>{
 const config=require('../utils/config'),env=require('../utils/env'),math=require('../utils/payoutMath');
 const gid='role-refresh-config-'+Date.now(),legacy='1497420135814791301',senior='1585527571985076264',oldManager='1538963485667500144',manager='1583158551260692590',unknown='123456789012345678';
 const previous=process.env.EXECUTIVE_ROLE_IDS;
 try{
  process.env.EXECUTIVE_ROLE_IDS='1565167883888234516,1565167662252953600';
  assert.deepEqual(env.getExecutiveRoleIds(),['1583157564076458125','1565167662252953600']);
  assert.equal(env.isExecutive(member(['1583157564076458125'])),true);
  assert.equal(env.isExecutive(member(['1565167883888234516'])),false);
  assert.equal(env.isExecutive(member([manager])),false);
  const cfg=config.setConfig(gid,{managerRoleIds:[oldManager,manager,unknown,'1577344862536339488'],commissionRates:{[legacy]:95,'1497420194807808174':90},designerApplicationAcceptRoleId:['1497420088456777859'],ticketCategoryId:oldManager});
  assert.deepEqual(cfg.managerRoleIds,[manager,unknown]);
  assert.deepEqual(cfg.designerApplicationAcceptRoleId,['1566227474688381088']);
  assert.equal(cfg.ticketCategoryId,oldManager,'channel IDs must not be translated');
  assert.equal(cfg.commissionRates[senior],95);assert.equal(cfg.commissionRates[legacy],undefined);
  assert.deepEqual(math.selectCommission(member([senior]),cfg),{roleId:senior,rate:95});
  assert.deepEqual(math.selectCommission(member([legacy]),cfg),null);
  assert.equal(coc.normalizeCommissionRates({[legacy]:95,[senior]:92})[senior],92);
  assert.deepEqual(coc.normalizeRoleIds(['1497416896600080445','1555683709389111398','1565167662252953600']),['1497416896600080445','1555683709389111398','1565167662252953600']);
  const limited=config.setConfig(gid,{staffRoleIds:[unknown],ticketStaffRoleIds:['1577344862536339488']});
  assert.deepEqual(limited.ticketStaffRoleIds,[]);
  assert.equal(require('../utils/permissions').isTicketStaff(member([unknown]),limited),false);
 }finally{if(previous===undefined)delete process.env.EXECUTIVE_ROLE_IDS;else process.env.EXECUTIVE_ROLE_IDS=previous;}
});
test('existing private ticket repair is restricted to recorded replacements in verified private channels',async()=>{
 const gid='private-roles-refresh',old='1538963485667500144',next='1583158551260692590',other='1565167658377158777',edits=[],fetches=[];
 const guild={id:gid,roles:{cache:new Map([[next,{}],[other,{}]])}};
 const records=[['valid','management',special.CATEGORY_ID,user],['wrong-category','management','other',user],['wrong-owner','report',special.CATEGORY_ID,owner],['support','support',special.CATEGORY_ID,user]];
 for(const [id,type] of records)tickets.create(gid,id,{type,userId:user,staffRoleIds:[old,other],claimedBy:owner});
 tickets.create(gid,'closed',{type:'report',userId:user,staffRoleIds:[old],closedAt:1});
 tickets.create(gid,'unrelated',{type:'report',userId:user,staffRoleIds:[other]});
 const client={channels:{fetch:async id=>{fetches.push(id);const [,type,parentId,opener]=records.find(r=>r[0]===id);return {guildId:gid,type:ChannelType.GuildText,parentId,topic:`ASTRA-TICKET:v1|type=${type}|opener=${opener}`,permissionOverwrites:{cache:new Map(),edit:async(r,p)=>edits.push({id,r,p})}};}}};
 const result=await transfer.syncRetiredPrivateRoles(client,guild,{});
 assert.deepEqual(result,{updated:1,skipped:2,failed:0});
 assert.deepEqual(edits.map(x=>[x.id,x.r]),[['valid',next]]);
 assert.deepEqual(tickets.get(gid,'valid').staffRoleIds,[next,other]);assert.equal(tickets.get(gid,'valid').claimedBy,owner);
 assert.deepEqual(tickets.get(gid,'wrong-category').staffRoleIds,[old,other]);
 assert.ok(!fetches.includes('support')&&!fetches.includes('closed')&&!fetches.includes('unrelated'));
});
