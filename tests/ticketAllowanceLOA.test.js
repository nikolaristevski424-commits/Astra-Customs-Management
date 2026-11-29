const test=require('node:test');
const assert=require('node:assert/strict');
const tickets=require('../utils/tickets');
const loa=require('../commands/loa');
const GUILD='ticket-allowance-'+Date.now();
const USER='1255248600850497568';
const OTHER='1453383083913904234';

test('orders do not use up ticket capacity and there is no shop-level ticket cap',()=>{
  assert.equal(tickets.MAX_OPEN_TICKETS,Infinity);
  const order=tickets.create(GUILD,'2000000000000000001',{userId:USER,type:'order'});
  assert.equal(order.type,'order');
  assert.equal(tickets.ticketLimit(GUILD,USER).count,0);
  assert.equal(tickets.ticketLimit(GUILD,USER).remaining,Infinity);
  assert.equal(tickets.ticketLimit(GUILD,USER).allowed,true);
  assert.equal(tickets.findOpenForUser(GUILD,USER,'order').type,'order');
});
test('multiple support, management, report and order tickets all persist independently',()=>{
  for(const [index,type] of Array.from({length:12},(_,i)=>['support','management','report'][i%3]).entries()){
    const id=String(3000000000000000001n+BigInt(index));
    const record=tickets.createLimited(GUILD,id,{userId:USER,type});
    assert.ok(record);
    assert.equal(record.channelId,id);
  }
  assert.equal(tickets.ticketLimit(GUILD,USER).count,12);
  assert.equal(tickets.ticketLimit(GUILD,USER).allowed,true);
  assert.equal(tickets.ticketLimit(GUILD,USER).max,Infinity);
  assert.equal(tickets.list(GUILD).filter(t=>t.userId===USER).length,13);
  assert.equal(tickets.ticketLimit(GUILD,OTHER).allowed,true);
  assert.ok(tickets.createLimited(GUILD,'3000000000000000014',{userId:OTHER,type:'report'}));
});
test('closing one ticket does not stop new tickets or close other open requests',()=>{
  tickets.update(GUILD,'2000000000000000001',{closedAt:Date.now()});
  assert.equal(tickets.ticketLimit(GUILD,USER).count,12);
  tickets.update(GUILD,'3000000000000000001',{closedAt:Date.now()});
  assert.equal(tickets.ticketLimit(GUILD,USER).count,11);
  assert.ok(tickets.createLimited(GUILD,'3000000000000000015',{userId:USER,type:'management'}));
  assert.equal(tickets.ticketLimit(GUILD,USER).count,12);
  assert.equal(tickets.ticketLimit(GUILD,USER).allowed,true);
});
test('the four specified roles independently authorize LOA requests',()=>{
  const expected=['1566227474688381088','1565198911662985336','1565689738906574940','1497415634915561603'];
  assert.deepEqual(loa.LOA_REQUEST_ROLE_IDS,expected);
  const cfg={staffRoleIds:[]};
  for(const roleId of expected){
    const member={permissions:{has:()=>false},roles:{cache:new Map([[roleId,{id:roleId}]])}};
    assert.equal(loa.canRequestLOA(member,cfg),true,'Role '+roleId+' must be permitted');
  }
  const unrelated={permissions:{has:()=>false},roles:{cache:new Map([['1000000000000000000',{id:'1000000000000000000'}]])}};
  assert.equal(loa.canRequestLOA(unrelated,cfg),false);
});
