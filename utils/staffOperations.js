const store=require('./store');
const {randomUUID}=require('node:crypto');
const STORE='staffOperations';
const ROLES=Object.freeze(['designer','support','moderator','hr','manager','partnership','qc','executive']);
const empty=()=>({members:{},handbooks:{},tasks:{},audit:[],nextTaskId:1});
function read(guild){return store.get(STORE,guild,empty());}
function mutate(guild,fn){
  let output;
  store.update(STORE,guild,empty(),previous=>{
    const state=structuredClone(previous);
    output=fn(state);
    return state;
  });
  return output;
}
function member(state,id){
  return state.members[id]??=( {onboarding:{},training:{},acknowledgements:{},shifts:[],activeShift:null} );
}
function version(state,role){return state.handbooks[role]?.version||1;}
function requireRole(role){if(!ROLES.includes(role))throw Error('Unknown team.');}
function audit(state,actor,action,detail={}){
  state.audit.push({at:Date.now(),actor,action,...detail});
  if(state.audit.length>2000)state.audit.splice(0,state.audit.length-2000);
}
function checkedText(value,max=1000){
  const s=String(value||'').trim();
  if(!s||s.length>max)throw Error('Enter between 1 and '+max+' characters.');
  return s;
}
function handbook(guild,role){requireRole(role);return read(guild).handbooks[role]||{version:1,sections:{}};}
function editHandbook(guild,role,section,text,actor){
  requireRole(role);
  if(!['intro','first','daily','note'].includes(section))throw Error('Unknown handbook section.');
  return mutate(guild,s=>{
    const current=s.handbooks[role]||{version:1,sections:{}};
    const sections={...current.sections};
    if(text===null)delete sections[section];else sections[section]=checkedText(text,1600);
    const result={version:current.version+1,sections,updatedBy:actor,updatedAt:Date.now()};
    s.handbooks[role]=result;audit(s,actor,'handbook.updated',{role,section,version:result.version});
    return result;
  });
}
function acknowledge(guild,id,role,expectedVersion){
  requireRole(role);
  return mutate(guild,s=>{
    if(version(s,role)!==expectedVersion)throw Error('This handbook changed. Read the latest version before acknowledging.');
    const m=member(s,id);
    const existing=m.acknowledgements[role];
    if(existing?.version===expectedVersion)return existing;
    const entry={version:expectedVersion,at:Date.now()};
    m.acknowledgements[role]=entry;audit(s,id,'handbook.acknowledged',{role,version:expectedVersion});
    return entry;
  });
}
function onboard(guild,id,role,actor){
  requireRole(role);
  return mutate(guild,s=>{
    const m=member(s,id);
    if(m.onboarding[role])return m.onboarding[role];
    const item={assignedAt:Date.now(),assignedBy:actor};
    m.onboarding[role]=item;audit(s,actor,'staff.onboarded',{userId:id,role});
    return item;
  });
}
function startTraining(guild,id,role){
  requireRole(role);
  return mutate(guild,s=>{
    const m=member(s,id);
    const current=m.training[role]||{attempts:[]};
    if(current.active?.version===version(s,role))return current;
    current.startedAt=Date.now();current.active=null;
    m.training[role]=current;
    audit(s,id,'training.started',{role});
    return current;
  });
}
function startQuiz(guild,id,role,count){
  requireRole(role);
  if(!Number.isInteger(count)||count<1||count>20)throw Error('Invalid quiz length.');
  return mutate(guild,s=>{
    const m=member(s,id), t=m.training[role]??={attempts:[],startedAt:Date.now()};
    const v=version(s,role);
    if(t.active?.version===v)return t.active;
    if(t.attempts.some(a=>a.passed&&a.version===v))throw Error('You have already passed this handbook version.');
    t.active={token:randomUUID().replace(/-/g,''),version:v,index:0,score:0,count,startedAt:Date.now()};
    return t.active;
  });
}
function answer(guild,id,role,token,index,correct){
  requireRole(role);
  return mutate(guild,s=>{
    const t=member(s,id).training[role],a=t?.active;
    if(!a||a.token!==token||a.index!==index)throw Error('This question is no longer active. Run /training quiz to resume.');
    if(a.version!==version(s,role))throw Error('The handbook changed. Restart the quiz to use its latest version.');
    a.index++;if(correct)a.score++;
    if(a.index<a.count)return{done:false,...a};
    const result={version:a.version,score:a.score,count:a.count,passed:a.score/a.count>=0.8,completedAt:Date.now()};
    t.attempts.push(result);t.attempts=t.attempts.slice(-50);t.active=null;
    audit(s,id,'training.completed',{role,score:result.score,count:result.count,passed:result.passed,version:result.version});
    return{done:true,...result};
  });
}
function progress(guild,id,role){
  const s=read(guild),m=s.members[id]||{},v=version(s,role),t=m.training?.[role];
  const pass=t?.attempts?.findLast(a=>a.passed&&a.version===v)||null;
  const ack=m.acknowledgements?.[role]?.version===v;
  return{version:v,acknowledged:ack,passed:!!pass,complete:ack&&!!pass,
    assigned:!!m.onboarding?.[role],started:!!t,active:t?.active?.version===v?t.active:null,
    lastAttempt:t?.attempts?.at(-1)||null};
}
function startShift(guild,id,role,now=Date.now()){
  requireRole(role);
  return mutate(guild,s=>{
    const m=member(s,id);
    if(m.activeShift)throw Error('You already have an active shift. End it first.');
    m.activeShift={id:randomUUID(),role,startedAt:now};
    audit(s,id,'shift.started',{role});return m.activeShift;
  });
}
function endShift(guild,id,actor=id,reason='',now=Date.now()){
  return mutate(guild,s=>{
    const m=member(s,id);if(!m.activeShift)throw Error('No active shift found.');
    const item={...m.activeShift,endedAt:now,durationMs:Math.max(0,now-m.activeShift.startedAt),endedBy:actor,reason:String(reason||'').slice(0,250)};
    m.shifts.push(item);m.activeShift=null;audit(s,actor,'shift.ended',{userId:id,shiftId:item.id});
    return item;
  });
}
function assignTask(guild,actor,id,title,description,dueAt=null){
  if(dueAt!==null&&(!Number.isFinite(dueAt)||dueAt<=Date.now()))throw Error('Deadline must be in the future.');
  return mutate(guild,s=>{
    const task={id:s.nextTaskId++,assignee:id,assignedBy:actor,title:checkedText(title,100),description:checkedText(description,1000),dueAt,status:'assigned',createdAt:Date.now(),history:[]};
    s.tasks[task.id]=task;audit(s,actor,'task.assigned',{taskId:task.id,userId:id});return task;
  });
}
function changeTask(guild,id,actor,action,note=''){
  return mutate(guild,s=>{
    const t=s.tasks[id];if(!t)throw Error('Task not found.');
    if(action==='submit'){
      if(t.assignee!==actor)throw Error('Only the assigned team member can submit this task.');
      if(!['assigned','returned'].includes(t.status))throw Error('This task cannot be submitted in its current state.');
      t.status='submitted';
    }else if(action==='approve'||action==='return'){
      if(t.assignee===actor)throw Error('You cannot review your own task.');
      if(t.status!=='submitted')throw Error('Only submitted tasks can be reviewed.');
      t.status=action==='approve'?'completed':'returned';
    }else if(action==='cancel'){
      if(['completed','cancelled'].includes(t.status))throw Error('This task is already closed.');
      t.status='cancelled';
    }else throw Error('Unknown task action.');
    t.history.push({action,actor,note:checkedText(note||'No note provided',1000),at:Date.now()});
    t.updatedAt=Date.now();
    audit(s,actor,'task.'+action,{taskId:t.id,userId:t.assignee});return t;
  });
}
function tasks(guild,id=null){return Object.values(read(guild).tasks).filter(t=>!id||t.assignee===id).sort((a,b)=>b.id-a.id);}
function profile(guild,id){
  const s=read(guild),m=s.members[id]||{},items=Object.values(s.tasks).filter(t=>t.assignee===id),shifts=m.shifts||[];
  return {activeShift:m.activeShift||null,shiftCount:shifts.length,totalMs:shifts.reduce((sum,sh)=>sum+sh.durationMs,0),
    recentShifts:shifts.slice(-5).reverse(),tasks:items,training:ROLES.map(role=>({role,...progress(guild,id,role)})),
    onboarding:m.onboarding||{}};
}
module.exports={ROLES,read,handbook,editHandbook,acknowledge,onboard,startTraining,startQuiz,answer,progress,startShift,endShift,assignTask,changeTask,tasks,profile};
