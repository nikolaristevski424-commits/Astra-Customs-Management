// Independent quiz bank and immutable published waves. One active wave per team.
const store=require('./store');
const {randomUUID}=require('node:crypto');
const {ROLES}=require('./staffOperations');
const KEY='academyWaves';
const empty=()=>({teams:{},nextWave:1});
function read(g){return store.get(KEY,g,empty());}
function update(g,fn){let out;store.update(KEY,g,empty(),old=>{const s=structuredClone(old);out=fn(s);return s;});return out;}
function team(s,role,defaults=[]){if(!ROLES.includes(role))throw Error('Unknown team.');return s.teams[role]??={draft:structuredClone(defaults),waves:[],current:null};}
function view(g,role,defaults=[]){return read(g).teams[role]||{draft:structuredClone(defaults),waves:[],current:null};}
function current(t){return t.waves.find(w=>w.id===t.current)||null;}
function validate(q){if(!Array.isArray(q)||typeof q[0]!=='string'||!q[0].trim()||q[0].length>500||!Array.isArray(q[1])||q[1].length!==3||q[1].some(a=>typeof a!=='string'||!a.trim()||a.length>300)||new Set(q[1].map(a=>a.trim().toLowerCase())).size!==3||!Number.isInteger(q[2])||q[2]<0||q[2]>2)throw Error('Invalid question or answer choices.');return structuredClone(q);}
function edit(g,role,defaults,action,index,q){return update(g,s=>{const t=team(s,role,defaults);
 if(action==='add'){if(t.draft.length>=20)throw Error('Quiz bank is limited to 20 questions.');t.draft.push(validate(q));}
 else if(action==='reset')t.draft=structuredClone(defaults);
 else{if(!Number.isInteger(index)||index<1||index>t.draft.length)throw Error('Question number not found.');
 if(action==='remove')t.draft.splice(index-1,1);else if(action==='edit')t.draft[index-1]=validate(q);else throw Error('Unknown question action.');}
 return t.draft;
});}
function publish(g,role,defaults,name,pass,actor,hours=null){return update(g,s=>{const t=team(s,role,defaults),prev=current(t);
 if(isOpen(prev))throw Error('Close the current wave before publishing a new one.');
 if(prev)prev.open=false;
 if(!t.draft.length)throw Error('Add at least one question before publishing.');
 if(!Number.isInteger(pass)||pass<1||pass>100)throw Error('Invalid pass mark.');
 if(typeof name!=='string'||!name.trim()||name.length>80)throw Error('Invalid wave name.');
 const w={id:s.nextWave++,name:name.trim(),questions:t.draft.map(validate),pass,open:true,createdAt:Date.now(),createdBy:actor,closesAt:hours?Date.now()+hours*3600000:null,attempts:{},active:{}};
 t.waves.push(w);t.current=w.id;return w;
});}
// Publish all existing Academy tracks in a single store transaction. Keep
// current open waves and their attempts intact; never reset a quiz mid-wave.
function publishAll(g,defaultsFor,name,pass,actor,hours=null,now=Date.now()){
 if(!Number.isInteger(pass)||pass<1||pass>100)throw Error('Invalid pass mark.');
 if(typeof name!=='string'||!name.trim()||name.length>80)throw Error('Invalid wave name.');
 if(hours!==null&&(!Number.isInteger(hours)||hours<1||hours>8760))throw Error('Invalid wave duration.');
 return update(g,s=>{
  const published=[],skipped=[];
  for(const role of ROLES){
   const t=team(s,role,defaultsFor(role)),prev=current(t);
   if(isOpen(prev,now)){skipped.push({role,id:prev.id});continue;}
   if(!t.draft.length){skipped.push({role,reason:'Empty question bank'});continue;}
   const questions=t.draft.map(validate);
   if(prev)prev.open=false;
   const w={id:s.nextWave++,name:name.trim(),questions,pass,open:true,createdAt:now,createdBy:actor,closesAt:hours===null?null:now+hours*3600000,attempts:{},active:{}};
   t.waves.push(w);t.current=w.id;
   published.push({role,id:w.id,count:w.questions.length,closesAt:w.closesAt});
  }
  return {published,skipped};
 });
}
function isOpen(w,now=Date.now()){return Boolean(w?.open&&(!w.closesAt||w.closesAt>now));}
function setOpen(g,role,open,actor){return update(g,s=>{const w=current(team(s,role));if(!w)throw Error('No published quiz wave.');
 w.open=open;w.changedBy=actor;w.changedAt=Date.now();if(open&&w.closesAt&&w.closesAt<=Date.now())w.closesAt=null;return w;});}
function start(g,role,id){return update(g,s=>{const w=current(team(s,role));if(!isOpen(w))throw Error('Quizzes are currently closed for this team.');
 if(w.attempts[id])throw Error('You have already completed this wave.');
 return w.active[id]??={token:randomUUID().replace(/-/g,''),waveId:w.id,index:0,score:0,count:w.questions.length,startedAt:Date.now(),questions:structuredClone(w.questions),pass:w.pass};
});}
function answer(g,role,id,token,index,choice){return update(g,s=>{const w=current(team(s,role));if(!isOpen(w))throw Error('Quizzes are currently closed for this team.');
 const a=w.active[id];if(!a||a.token!==token||a.index!==index)throw Error('This question is no longer active. Run /training quiz to resume.');
 if(!Number.isInteger(choice)||choice<0||choice>2)throw Error('Invalid answer.');
 if(choice===a.questions[index][2])a.score++;a.index++;
 if(a.index<a.count)return{done:false,...a};
 const result={waveId:w.id,score:a.score,count:a.count,passed:a.score*100>=a.count*w.pass,completedAt:Date.now()};
 w.attempts[id]=result;delete w.active[id];return{done:true,...result};
});}
function select(g,role,id){const t=view(g,role);return id?t.waves.find(w=>w.id===id):current(t);}
function results(g,role,id){const w=select(g,role,id);if(!w)throw Error('No published quiz wave.');const rows=Object.entries(w.attempts).map(([userId,a])=>({userId,...a,percent:a.score/a.count*100}));return{wave:w,rows,average:rows.length?rows.reduce((sum,a)=>sum+a.percent,0)/rows.length:null,passed:rows.filter(a=>a.passed).length,active:Object.keys(w.active).length};}
function person(g,role,id){const t=view(g,role),rows=t.waves.flatMap(w=>w.attempts[id]?[{name:w.name,...w.attempts[id]}]:[]);return{rows,average:rows.length?rows.reduce((sum,a)=>sum+a.score/a.count*100,0)/rows.length:null};}
module.exports={view,current,edit,publish,publishAll,isOpen,setOpen,start,answer,select,results,person};
