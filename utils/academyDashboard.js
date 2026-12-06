const {ActionRowBuilder,ButtonBuilder,ButtonStyle,StringSelectMenuBuilder,ModalBuilder,TextInputBuilder,TextInputStyle,MessageFlags}=require('discord.js');
const {createHash}=require('node:crypto');
const access=require('./academyAccess'),waves=require('./academyWaves'),ui=require('./staffUI'),store=require('./store'),config=require('./config');
const {ROLES}=require('./staffOperations');
const defaults=role=>require('../commands/training').questions(role);
const labels={designer:'Designer',support:'Supervisory / Support',moderator:'Moderator (legacy track)',hr:'HR',manager:'Management',partnership:'Partnership',qc:'Quality Control',executive:'Executive'};
const pct=n=>n===null?'No completed attempts':n.toFixed(1)+'%';
const status=w=>!w?'Not published':waves.isOpen(w)?'Open':'Closed';
const hash=bank=>createHash('sha256').update(JSON.stringify(bank)).digest('hex').slice(0,16);
const cid=(i,role,action,arg='0')=>'academy_admin:'+i.user.id+':'+role+':'+action+':'+arg;
const row=(...controls)=>new ActionRowBuilder().addComponents(...controls);
const btn=(i,role,action,label,arg='0',style=ButtonStyle.Secondary,disabled=false)=>new ButtonBuilder().setCustomId(cid(i,role,action,arg)).setLabel(label).setStyle(style).setDisabled(disabled);
const page=(n,total)=>Math.max(1,Math.min(Math.max(1,total),Number(n)||1));
function parse(i){
 const p=String(i.customId||'').split(':');
 if(p.length!==5||p[0]!=='academy_admin'||p[1]!==i.user.id||!ROLES.includes(p[2])||!access.canManage(i))return null;
 return {role:p[2],action:p[3],arg:p[4]};
}
function card(i,cfg,role,title,intro,details,rows,note=''){
 return ui.card(cfg,title,labels[role]+' · '+intro,details,note||'Executive Team & Ownership only. Changes do not affect previous quiz results.',rows);
}
function render(i,cfg,role,view='home',arg='1',notice=''){
 const t=waves.view(i.guildId,role,defaults(role)),w=waves.current(t),bank=t.draft,rev=hash(bank),currentId=String(w?.id||0);
 const back=btn(i,role,'home','Back');
 const info=notice?[notice]:[];
 if(view==='home'){
  const select=new StringSelectMenuBuilder().setCustomId(cid(i,role,'team')).setPlaceholder('Choose an Academy department').addOptions(ROLES.map(r=>({label:labels[r],value:r,default:r===role})));
  return card(i,cfg,role,'Astra Academy','Executive management panel',[...info,'**Current wave:** '+(w?'#'+w.id+' '+w.name+' · '+status(w):'Not published'),'**Draft questions:** '+bank.length+' · **Completed submissions:** '+Object.keys(w?.attempts||{}).length,'Choose a section below.'],[row(select),row(btn(i,role,'wave','Waves'),btn(i,role,'bank','Question Bank'),btn(i,role,'results','Performance','0-1'),btn(i,role,'publishall','Publish All','0',ButtonStyle.Success))]);
 }
 if(view==='wave')return card(i,cfg,role,'Quiz Wave Management',status(w),[...info,w?'**#'+w.id+' '+w.name+'**\n'+w.questions.length+' questions · '+w.pass+'% pass\nDeadline: '+(w.closesAt?ui.timestamp(w.closesAt):'Manual closure'):'No wave published.','Publish creates a new wave. Closing preserves results and unfinished attempts.'],[row(btn(i,role,'publish','Publish Wave',currentId,ButtonStyle.Success,!!waves.isOpen(w)||!bank.length),btn(i,role,'reopen','Reopen',currentId,ButtonStyle.Secondary,!w||waves.isOpen(w)),btn(i,role,'close','Close Wave',currentId,ButtonStyle.Danger,!waves.isOpen(w)),btn(i,role,'history','History','1')),row(back)]);
 if(view==='bank'){
  const n=page(arg,bank.length),q=bank[n-1],key=n+'-'+rev;
  return card(i,cfg,role,'Question Bank',bank.length+' draft questions',[...info,q?'**Question '+n+' of '+bank.length+'**\n'+q[0]:'No questions. Add one to publish.',...(q?[q[1].map((a,k)=>['A','B','C'][k]+'. '+a+(k===q[2]?' ✓ (correct)':'')).join('\n')]:[])],[row(btn(i,role,'bank','Previous',String(n-1),ButtonStyle.Secondary,n<=1),btn(i,role,'bank','Next',String(n+1),ButtonStyle.Secondary,n>=bank.length),btn(i,role,'add','Add',rev,ButtonStyle.Success,bank.length>=20),btn(i,role,'edit','Edit',key,ButtonStyle.Primary,!q),btn(i,role,'remove','Remove',key,ButtonStyle.Danger,!q)),row(back,btn(i,role,'reset','Reset Draft',rev,ButtonStyle.Danger))],'Draft edits affect only future waves. Published questions and results stay unchanged.');
 }
 if(view==='history'){
  const list=t.waves.slice().reverse(),n=page(arg,Math.ceil(list.length/8)),items=list.slice((n-1)*8,n*8);
  const rows=[row(back,btn(i,role,'history','Previous',String(n-1),ButtonStyle.Secondary,n===1),btn(i,role,'history','Next',String(n+1),ButtonStyle.Secondary,n*8>=list.length))];
  if(items.length)rows.unshift(row(new StringSelectMenuBuilder().setCustomId(cid(i,role,'historyresult')).setPlaceholder('Select a wave to view results').addOptions(items.map(x=>({label:('#'+x.id+' '+x.name).slice(0,100),value:String(x.id)})))));
  return card(i,cfg,role,'Wave History','Page '+n+' of '+Math.max(1,Math.ceil(list.length/8)),[...info,items.map(x=>'**#'+x.id+' '+x.name+'** · '+(x.id===t.current?status(x):'Archived')+' · '+Object.keys(x.attempts).length+' completed').join('\n')||'No published waves.'],rows);
 }
 if(view==='results'){
  const [id,p]=String(arg).split('-'),selected=Number(id)||w?.id;
  const result=selected&&t.waves.some(x=>x.id===selected)?waves.results(i.guildId,role,selected):null;
  const list=result?.rows||[],n=page(p,Math.ceil(list.length/10));
  return card(i,cfg,role,'Staff Performance',result?'Wave #'+result.wave.id+' · '+result.wave.name:'No published wave',[...info,result?'**Average:** '+pct(result.average)+' · **Passed:** '+result.passed+'/'+list.length+' · **In progress:** '+result.active:'No results yet.',list.slice((n-1)*10,n*10).map(a=>'<@'+a.userId+'> · '+a.score+'/'+a.count+' ('+pct(a.percent)+') · '+(a.passed?'Passed':'Not passed')).join('\n')||'No completed submissions.'],[row(btn(i,role,'results','Previous',selected+'-'+(n-1),ButtonStyle.Secondary,n===1),btn(i,role,'results','Next',selected+'-'+(n+1),ButtonStyle.Secondary,n*10>=list.length),btn(i,role,'averages','Staff Averages','1'),btn(i,role,'history','Wave History','1')),row(back)],'Page '+n+' of '+Math.max(1,Math.ceil(list.length/10))+' · Incomplete attempts excluded.');
 }
 if(view==='averages'){
  const ids=[...new Set(t.waves.flatMap(x=>Object.keys(x.attempts)))],n=page(arg,Math.ceil(ids.length/10));
  return card(i,cfg,role,'Staff Averages',ids.length+' participants',[...info,ids.slice((n-1)*10,n*10).map(id=>{const p=waves.person(i.guildId,role,id);return '<@'+id+'> · '+pct(p.average)+' · '+p.rows.length+' completed waves';}).join('\n')||'No completed waves.'],[row(back,btn(i,role,'averages','Previous',String(n-1),ButtonStyle.Secondary,n===1),btn(i,role,'averages','Next',String(n+1),ButtonStyle.Secondary,n*10>=ids.length),btn(i,role,'results','Current Results','0-1'))],'Page '+n+' of '+Math.max(1,Math.ceil(ids.length/10))+' · Each completed wave has equal weight.');
 }
 throw Error('Unknown dashboard view.');
}
function modal(i,role,action,arg,fields,title){
 const m=new ModalBuilder().setCustomId(cid(i,role,action,arg)).setTitle(title);
 for(const [key,label,max,value,required,long] of fields){
  const input=new TextInputBuilder().setCustomId(key).setLabel(label).setMaxLength(max).setRequired(required).setStyle(long?TextInputStyle.Paragraph:TextInputStyle.Short);
  if(value)input.setValue(String(value));
  m.addComponents(row(input));
 }
 return m;
}
function parseFields(i){
 const read=k=>i.fields.getTextInputValue(k).trim();
 const name=read('name'),p=read('pass'),h=read('hours');
 const pass=p===''?80:Number(p),hours=h===''?null:Number(h);
 if(!name||name.length>80||!Number.isInteger(pass)||pass<1||pass>100||hours!==null&&(!Number.isInteger(hours)||hours<1||hours>8760))throw Error('Invalid wave title, pass mark or duration.');
 return {name,pass,hours};
}
const clean=p=>({...p,flags:MessageFlags.IsComponentsV2});
async function sync(){try{await store.flushStore('academyWaves');return '';}catch(e){return '\nDatabase sync pending; local changes retained.';}}
async function handle(i){
 const ctx=parse(i);
 if(!ctx)return ui.deny(i,'This panel is private to its creator and requires Executive Team or Ownership.');
 let {role,action,arg}=ctx;
 const cfg=config.getConfig(i.guildId),t=waves.view(i.guildId,role,defaults(role)),w=waves.current(t),bank=t.draft,rev=hash(bank);
 const out=(view,n,notice)=>clean(render(i,cfg,role,view,n,notice));
 const fail=msg=>ui.deny(i,msg);
 const stale=()=>fail('This panel has changed. Open /training manage again before editing.');
 const isModal=i.isModalSubmit?.();
 try{
  if(action==='team'){role=i.values?.[0];if(!ROLES.includes(role))return fail('Unknown department.');return i.update(clean(render(i,cfg,role)));}
  if(action==='historyresult'){const id=Number(i.values?.[0]);if(!t.waves.some(x=>x.id===id))return fail('Unknown wave.');return i.update(out('results',id+'-1'));}
  if(!isModal&&['home','wave','bank','history','results','averages'].includes(action))return i.update(out(action,arg==='0'?'1':arg));
  if(!isModal&&['publish','publishall'].includes(action)){
   if(action==='publish'&&String(w?.id||0)!==arg)return stale();
   return i.showModal(modal(i,role,action==='publish'?'submitpublish':'submitall',arg,[['name','Wave title',80,'',true,false],['pass','Passing percentage (1–100)',3,'80',false,false],['hours','Hours open (blank = manual close)',4,'',false,false]],action==='publish'?'Publish Quiz Wave':'Publish All Departments'));
  }
  if(isModal&&['submitpublish','submitall'].includes(action)){
   if(action==='submitpublish'&&String(w?.id||0)!==arg)return stale();
   const {name,pass,hours}=parseFields(i);
   const result=action==='submitall'?waves.publishAll(i.guildId,defaults,name,pass,i.user.id,hours):waves.publish(i.guildId,role,defaults(role),name,pass,i.user.id,hours);
   await i.deferReply({flags:64});
   const notice=action==='submitall'?'**Published:** '+(result.published.map(x=>labels[x.role]+' #'+x.id).join(', ')||'None')+'\n**Skipped:** '+(result.skipped.map(x=>labels[x.role]+' ('+(x.reason||'already open')+')').join(', ')||'None'):'Published wave #'+result.id+'.';
   return i.editReply(out('wave','1',notice+await sync()));
  }
  if(!isModal&&['reopen','close'].includes(action)){
   if(!w||String(w.id)!==arg)return stale();
   waves.setOpen(i.guildId,role,action==='reopen',i.user.id);
   await i.deferUpdate();return i.editReply(out('wave','1','Wave '+(action==='reopen'?'reopened.':'closed.')+await sync()));
  }
  if(!isModal&&['add','edit'].includes(action)){
   const [n,h]=action==='add'?['0',arg]:arg.split('-');
   if(h!==rev)return stale();
   const q=action==='edit'?bank[Number(n)-1]:null;
   if(action==='edit'&&!q)return stale();
   return i.showModal(modal(i,role,action==='add'?'submitadd':'submitedit',n+'-'+rev,[['question','Question',500,q?.[0],true,true],...['a','b','c'].map((k,j)=>[k,'Answer '+k.toUpperCase(),300,q?.[1][j],true,true]),['correct','Correct answer (A, B or C)',1,q?['A','B','C'][q[2]]:'',true,false]],action==='add'?'Add Question':'Edit Question'));
  }
  if(isModal&&['submitadd','submitedit'].includes(action)){
   const [n,h]=arg.split('-');if(h!==rev)return stale();
   const read=k=>i.fields.getTextInputValue(k).trim();
   const q=[read('question'),['a','b','c'].map(read),['A','B','C'].indexOf(read('correct').toUpperCase())];
   waves.edit(i.guildId,role,defaults(role),action==='submitadd'?'add':'edit',Number(n),q);
   await i.deferReply({flags:64});return i.editReply(out('bank',action==='submitadd'?String(bank.length+1):n,'Question saved.'+await sync()));
  }
  if(!isModal&&['remove','reset'].includes(action)){
   const [n,h]=action==='remove'?arg.split('-'):['0',arg];
   if(h!==rev)return stale();
   return i.update(clean(card(i,cfg,role,'Confirm Draft Change',action==='remove'?'Remove question '+n:'Restore built-in question bank',['Only the draft changes. Existing published waves and results remain intact.'],[row(btn(i,role,action==='remove'?'confirmremove':'confirmreset','Confirm',n+'-'+rev,ButtonStyle.Danger),btn(i,role,'bank','Cancel',n))])));
  }
  if(!isModal&&['confirmremove','confirmreset'].includes(action)){
   const [n,h]=arg.split('-');if(h!==rev)return stale();
   waves.edit(i.guildId,role,defaults(role),action==='confirmremove'?'remove':'reset',Number(n),null);
   await i.deferUpdate();return i.editReply(out('bank',n,'Draft updated.'+await sync()));
  }
  return fail('Unknown Academy action. Run /training manage again.');
 }catch(e){
  if(/^(Invalid |Close the current wave|Add at least one question|Quiz bank is limited|Question number not found|No published quiz wave)/.test(e.message))return fail(e.message);
  throw e;
 }
}
async function start(i,cfg){if(!access.canManage(i))return ui.deny(i,'Only Executive Team and Ownership can manage Academy quizzes.');return i.reply(render(i,cfg,'designer'));}
module.exports={start,render,handle,parse,hash,labels};
