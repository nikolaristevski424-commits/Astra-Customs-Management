const test=require('node:test');
const assert=require('node:assert/strict');
const {Collection,MessageFlags}=require('discord.js');
const config=require('../utils/config');
const tax=require('../commands/tax');
const handbook=require('../commands/handbook');
const perms=require('../utils/permissions');
const {makeCard}=require('../utils/visualSystem');
const MEMBER_ID='123456789012345678';
const GUILD_ID='1488378242846036070';
function member(...roles){
  return{id:MEMBER_ID,permissions:{has:()=>false},
    roles:{cache:new Map(roles.map(role=>[role,{id:role}]))}};
}
function interaction(guildMember,sub='designer'){
  const commands=new Collection();
  for(const command of [handbook,tax,require('../commands/portfolio'),require('../commands/qc')])commands.set(command.data.name,command);
  return{guildId:GUILD_ID,guild:{ownerId:'999999999999999999'},
    user:{id:MEMBER_ID},member:guildMember,
    client:{commands},
    options:{getSubcommand:()=>sub},
    replies:[],reply(p){this.replies.push(p);return Promise.resolve(p)}};
}
const serial=payload=>JSON.stringify(payload.components.map(c=>c.toJSON?.()||c));
test('tax reply is public Components V2 and carries Order banner and Astra footer',async()=>{
  const cfg=config.defaultConfig();
  const payload=tax.taxCard(cfg,100);
  assert.ok(payload.flags & MessageFlags.IsComponentsV2);
  assert.equal(Boolean(payload.flags & MessageFlags.Ephemeral),false);
  const text=serial(payload);
  assert.match(text,/order-banner\.png/);
  assert.match(text,/astra-footer-2026\.webp/);
  assert.match(text,/R\$100/);
  assert.match(text,/R\$70/);
});
test('all Astra role cards share their branded banner/footer',()=>{
 const payload=makeCard(config.defaultConfig(),{title:'Ticket Help',intro:'Assistance',ephemeral:true});
 const s=serial(payload);
 assert.match(s,/tickets-banner\.png/);
 assert.match(s,/astra-footer-2026\.webp/);
});
test('Design Team role grants designer tools without granting manager rights',()=>{
 const cfg=config.defaultConfig();
 const person=member('1566227474688381088');
 assert.equal(perms.isDesigner(person,cfg),true);
 assert.equal(perms.isManager(person,cfg),false);
 assert.equal(perms.isHR(person,cfg),false);
});
test('designer handbook is private, available to Design Team and lists active commands',async()=>{
 const i=interaction(member('1566227474688381088'));
 await handbook.execute(i);
 const p=i.replies[0];
 assert.ok(p.flags & MessageFlags.Ephemeral);
 const body=serial(p);
 assert.match(body,/Designer Handbook/);
 assert.match(body,/portfolio add/);
 assert.match(body,/qc submit/);
 assert.match(body,/marketplace-banner\.png/);
 assert.match(body,/astra-footer-2026\.webp/);
});
test('customers cannot access role-specific handbook or team-only command directory',async()=>{
 const outsider=interaction(member(),'designer');
 await handbook.execute(outsider);
 assert.equal(outsider.replies[0].flags,MessageFlags.Ephemeral);
 assert.match(outsider.replies[0].content,/for the Designer Handbook role/);
 const directory=interaction(member(),'directory');
 await handbook.execute(directory);
 assert.match(directory.replies[0].content,/team members only/);
});
test('support, moderator, partnership and HR guides have independent role checks',()=>{
 const cfg=config.defaultConfig();
 assert.equal(handbook.memberStatus(interaction(member('1497415634915561603')),cfg).support,true);
 assert.equal(handbook.memberStatus(interaction(member('1565198911662985336')),cfg).moderator,true);
 assert.equal(handbook.memberStatus(interaction(member('1565689738906574940')),cfg).partnership,true);
 assert.equal(handbook.memberStatus(interaction(member('1566227474688381088')),cfg).hr,false);
});
test('directory is built from installed slash command names rather than an invented catalog',async()=>{
 const i=interaction(member('1566227474688381088'),'directory');
 await handbook.execute(i);
 const msg=serial(i.replies[0]);
 assert.match(msg,/Staff Command Directory/);
 assert.match(msg,/handbook/);
 assert.match(msg,/tax/);
 assert.match(msg,/portfolio/);
 assert.ok(!msg.includes('fake-command'));
});
