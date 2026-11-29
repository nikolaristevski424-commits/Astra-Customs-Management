const store=require('./store');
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
  return state.members[id]??=( {onboarding:{},training:{},acknowledgements:{}} );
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
  if(!['intro','first','daily','workflow','standards','scenarios','checklist','note'].includes(section))throw Error('Unknown handbook section.');
  return mutate(guild,s=>{
    const current=s.handbooks[role]||{version:1,sections:{}};
    const sections={...current.sections};
    if(text===null)delete sections[section];else sections[section]=checkedText(text,4000);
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
// Legacy training and shift fields are retained on disk for historical data only.
function progress(guild,id,role){
 const s=read(guild),m=s.members[id]||{},v=version(s,role),t=m.training?.[role];
 const academy=require('./academyWaves'),w=academy.select(guild,role);
 const result=w?.attempts[id],active=w?.active[id];
 const ack=m.acknowledgements?.[role]?.version===v;
 return {version:v,acknowledged:ack,passed:!!result?.passed,complete:ack,
  assigned:!!m.onboarding?.[role],started:!!t||!!result||!!active,
  active:active||null,lastAttempt:result||t?.attempts?.at(-1)||null,
  waveStatus:!w?'No published quiz':result?'Wave #'+w.id+' · '+Math.round(result.score/result.count*100)+'%':active?'Wave #'+w.id+' · In progress':academy.isOpen(w)?'Wave #'+w.id+' · Available':'Wave #'+w.id+' · Closed'};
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
  const s=read(guild),m=s.members[id]||{},items=Object.values(s.tasks).filter(t=>t.assignee===id);
  return {tasks:items,training:ROLES.map(role=>({role,...progress(guild,id,role)})),
    onboarding:m.onboarding||{}};
}
module.exports={ROLES,read,handbook,editHandbook,acknowledge,onboard,progress,assignTask,changeTask,tasks,profile};
