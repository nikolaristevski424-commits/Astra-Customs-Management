const {SlashCommandBuilder,MessageFlags,ActionRowBuilder,StringSelectMenuBuilder,ButtonBuilder,ButtonStyle,ModalBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');
const config=require('../utils/config');
const perms=require('../utils/permissions');
const {isExecutive}=require('../utils/env');
const {isOwner}=require('../utils/ownership');
const {makeCard,COLORS}=require('../utils/visualSystem');
const ops=require('../utils/staffOperations');
const {chapterText}=require('../utils/handbookChapters');

const DESIGN_TEAM='1566227474688381088';
const SUPPORT_TEAM='1497415634915561603';
const MODERATOR_TEAM='1565198911662985336';
const PARTNERSHIP_TEAM='1565689738906574940';
const has=(member,roles)=>roles.filter(Boolean).some(id=>member?.roles?.cache?.has?.(id)===true);
const asArray=value=>Array.isArray(value)?value:(value?[value]:[]);
function memberStatus(interaction,cfg){
  const member=interaction.member||{},ownership=isOwner(interaction);
  const executive=isExecutive(member);
  const manager=perms.isManager(member,cfg);
  const staff=perms.isStaff(member,cfg)||perms.isTicketStaff(member,cfg)||has(member,[SUPPORT_TEAM,...asArray(cfg.staffApplicationAcceptRoleId)]);
  const designer=has(member,[DESIGN_TEAM,...asArray(cfg.designerApplicationAcceptRoleId),
    ...Object.keys(cfg.commissionRates||{})]);
  const moderator=has(member,[MODERATOR_TEAM,...asArray(cfg.moderatorApplicationAcceptRoleId)]);
  const partner=has(member,[PARTNERSHIP_TEAM,...asArray(cfg.partnershipApplicationAcceptRoleId)]);
  const hr=perms.isHR(member,cfg);
  const qc=perms.isQualityControl(member,cfg);
  return{designer,support:staff,moderator,partnership:partner,hr,
    manager,executive:executive||ownership,qc,ownership,
    internal:designer||staff||moderator||partner||hr||qc||manager||executive||ownership};
}
const GUIDE=Object.freeze({
  designer:{
    label:'Designer Handbook',bannerKey:'marketplace',accent:COLORS.purple,
    intro:'Welcome to the Design Team. Your job is to deliver quality work, communicate clearly and keep each order accurate.',
    first:['Read the Astra Terms of Service and current order regulations.',
      'Check open jobs and your assigned order channels.',
      'Confirm the brief, files, price and deadline before starting work.',
      'Ask management to confirm payment before treating an order as paid.'],
    daily:['Review your assigned tickets, respond to customer questions and update progress.',
      'Work from the approved brief. Keep references and work files organized.',
      'Submit finished design screenshots through /qc submit before delivery.',
      'Record completed work and request eligible payouts with proof.'],
    commands:['/order list','/order view','/order history','/ticket info','/ticket claim',
      '/ticket unclaim','/qc submit','/portfolio add','/portfolio view','/portfolio profile',
      '/earnings','/payout request','/tax','/quote','/loa request','/loa return','/help'],
    note:'**Escalate** payment disputes, deadline changes and customer complaints to ticket staff or management. Never request passwords or send paid assets before authorization.'
  },
  support:{
    label:'Support Team Handbook',bannerKey:'tickets',accent:COLORS.blue,
    intro:'Support assists customers and keeps tickets moving without exposing private information.',
    first:['Read ticket privacy rules and the service catalogue.',
      'Confirm your Ticket Staff role and access to the support queue.',
      'Know when to hand cases to management or the original designer.'],
    daily:['Run /ticket list to triage open requests and respond in the correct private channel.',
      'Claim tickets you can handle, assign priority and keep customers informed.',
      'Verify order details and payment status using approved tools.',
      'Close completed tickets with a transcript and check that the customer received their deliverable.'],
    commands:['/ticket list','/ticket info','/ticket claim','/ticket unclaim',
      '/ticket add','/ticket remove','/ticket rename','/ticket priority',
      '/ticket lock','/ticket unlock','/ticket transcript','/close',
      '/close-request','/order view','/order history','/payment verify ownership',
      '/review queue','/health','/loa request','/help'],
    note:'**Escalate** suspected fraud, privacy incidents, reports against staff or refund disputes to management. Never post confidential transcripts in public channels.'
  },
  moderator:{
    label:'Moderator Handbook',bannerKey:'infraction',accent:COLORS.amber,
    intro:'Moderators protect the community through evidence-based and consistent action.',
    first:['Review the current server rules, enforcement policy and escalation chain.',
      'Check your moderator permissions and report channel access.',
      'Document incidents with message links and context.'],
    daily:['Monitor reports and disruptive behavior without escalating arguments.',
      'Gather evidence before involving HR or management.',
      'Use only moderation actions actually granted to your role.',
      'Request LOA early when unable to meet availability expectations.'],
    commands:['/logs','/loa request','/loa list','/loa return','/ticket info',
      '/close-request','/help','/ping'],
    note:'**Important**  /infract and /promote are HR-restricted; moderators must escalate those decisions unless separately assigned HR access.'
  },
  hr:{
    label:'Human Resources Handbook',bannerKey:'infraction',accent:COLORS.amber,
    intro:'HR maintains fair staff decisions, application records and confidential discipline history.',
    first:['Read the promotion and infraction standards.',
      'Verify reviewer permissions before making staffing decisions.',
      'Never take action without an auditable reason and supporting evidence.'],
    daily:['Review staff conduct and evidence, including /logs histories.',
      'Issue or void infractions only when supported by the rules.',
      'Process justified promotions and check current roles.',
      'Review LOAs and coordinate activity-check exceptions with management.'],
    commands:['/infract issue','/infract void','/promote issue','/promote void',
      '/logs','/loa list','/ticket info','/help'],
    note:'**Fair process**  Keep evidence private, avoid conflicts of interest and get a second reviewer for sensitive cases.'
  },
  manager:{
    label:'Management Handbook',bannerKey:'dashboard',accent:COLORS.primary,
    intro:'Management oversees commissions, payments, tickets, quality and the customer experience.',
    first:['Verify current role/channel configuration and inspect /health.',
      'Read the pricing, refund and customer communications policies.',
      'Check the staff schedule, the review queue and open service statuses.'],
    daily:['Use /ticket list and /ticket stats to monitor queues.',
      'Review orders, payments and delivery status before changing records.',
      'Maintain the price list, staff assignments and service availability.',
      'Handle escalated support cases and review application availability.'],
    commands:['/dashboard','/health','/ticket list','/ticket stats','/ticket assign',
      '/ticket add','/close','/order list','/order view','/order status',
      '/order history','/payment create','/payment status','/payment release',
      '/status','/panel refresh','/review queue','/review diagnose',
      '/application status','/addstaff','/pricelist set','/loa list','/help'],
    note:'**Trust**  Never mark a payment paid without confirmation; financial approvals have additional executive/ownership checks. Preserve customer and transcript privacy.'
  },
  partnership:{
    label:'Partnership Team Handbook',bannerKey:'promotion',accent:COLORS.teal,
    intro:'Partnerships bring new communities to Astra Customs without spam or misleading promises.',
    first:['Review the approved advertising rules and partnership criteria.',
      'Confirm your assigned Partnership Team role and announcement channel.',
      'Learn the required invite and representative fields.'],
    daily:['Check pending outreach and avoid duplicate partnerships.',
      'Verify invites and post only approved partnership announcements.',
      'Track published partnerships using /partnership-stats mine.',
      'Escalate questionable advertising offers or paid placement requests.'],
    commands:['/partnership','/partnership-stats mine','/loa request',
      '/loa return','/help','/ping'],
    note:'**Commission**  Any recorded partnership rewards are subject to management verification; /paid ad is ownership-only.'
  },
  qc:{
    label:'Quality Control Handbook',bannerKey:'portfolio',accent:COLORS.teal,
    intro:'Quality Control checks that work meets the customer brief before delivery.',
    first:['Review service-specific quality standards and client references.',
      'Confirm your QC reviewer role and dedicated review channel.',
      'Understand the difference between revision requests and final approval.'],
    daily:['Review screenshots submitted via /qc submit.',
      'Check spelling, layout, alignment and requested references.',
      'Use the approval/rejection controls on the QC review post.',
      'Give constructive reasons for rework and escalate unclear disputes.'],
    commands:['/qc submit','/portfolio view','/ticket info','/help'],
    note:'**Consistency**  Apply the same standards to every designer. Never approve work you have not inspected.'
  },
  executive:{
    label:'Executive Operations Handbook',bannerKey:'dashboard',accent:COLORS.primary,
    intro:'Executive actions involve staff authority, money controls and important business decisions.',
    first:['Check ownership and executive IDs in the host environment.',
      'Review payout verification, payment controls and backup health.',
      'Confirm that staff discipline, recruitment and service policies are current.'],
    daily:['Review the /health report and any payment monitoring alerts.',
      'Validate payout amounts, receipts and final order state.',
      'Use /activity check only when staff expectations and LOA exemptions are clear.',
      'Review order and staff metrics and ensure support escalations are resolved.'],
    commands:['/health','/payout list','/payout publish','/payout diagnose','/activity check',
      '/discounts create','/discounts disable','/payment create','/dashboard',
      '/order history','/ticket stats','/review queue','/help','/servers list'],
    note:'**Separation of authority**  /paid ad and /servers require explicit ownership; a general executive or Administrator role alone may not qualify.'
  }
});
function paths(client){
  const commands=client?.commands;
  const values=commands && typeof commands.values==='function'?[...commands.values()]:[];
  return values.filter(c=>c?.data?.toJSON).map(c=>c.data.toJSON()).sort((a,b)=>a.name.localeCompare(b.name));
}
function availablePaths(available){
  const result=new Set();
  for(const cmd of available){
    const opts=Array.isArray(cmd.options)?cmd.options:[];
    const subs=opts.filter(o=>o.type===1||o.type===2);
    if(!subs.length)result.add('/'+cmd.name);
    for(const sub of subs){
      if(sub.type===1)result.add('/'+cmd.name+' '+sub.name);
      else if(sub.type===2)for(const leaf of sub.options||[])
        if(leaf.type===1)result.add('/'+cmd.name+' '+sub.name+' '+leaf.name);
    }
  }
  return result;
}
function lines(items,available){
  const exists=availablePaths(available);
  return items.filter(name=>exists.has(name))
      .map(name=>'• \u0060'+name+'\u0060').join('\n');
}
function shortItems(items,maxLength=2800){
  const chunks=[];let current='';
  for(const item of items){
    if(current && current.length+item.length+1>maxLength){chunks.push(current);current='';}
    current+=(current?'\n':'')+item;
  }
  if(current)chunks.push(current);
  return chunks;
}
function directoryCard(cfg,available){
  const description=available.map(cmd=>{
    const children=Array.isArray(cmd.options)?cmd.options.filter(o=>o.type===1||o.type===2):[];
    const names=children.length?children.flatMap(o=>o.type===2
      ?(o.options||[]).filter(c=>c.type===1).map(c=>o.name+' '+c.name)
      :[o.name]).join(', '):'';
    return '\u0060/'+cmd.name+'\u0060'+(names?'  ('+names+')':'')+' — '+String(cmd.description||'Bot command').slice(0,88);
  });
  return makeCard(cfg,{title:'Staff Command Directory',
    subtitle:'LIVE CATALOG  /  '+available.length+' INSTALLED COMMANDS',
    bannerKey:'guidelines',accentColor:COLORS.primary,ephemeral:true,
    intro:'All installed slash commands are listed below. Individual commands and subcommands may require additional permissions.',
    details:shortItems(description,2800).slice(0,4),
    note:'Use /handbook designer, support, moderator, hr, manager, partnership, qc or executive for the role-specific operating guide.'});
}
// Practical, role-specific references. No assessment prerequisite.
const WORKFLOW={
 designer:[
  'Intake: open the correct order channel and check the customer, service, order ID, references, quantity, requested deadline and quoted price. Confirm any unclear requirements before beginning.',
  'Production: communicate delays early, protect source files and use previews or watermarks where appropriate. Never promise a revision, price change or delivery you cannot meet.',
  'Quality and delivery: submit screenshots with /qc submit. Address requested corrections. Confirm payment through the authorized workflow and deliver the agreed files privately. Ask staff to update the order record if your role cannot.',
  'Payment and records: use /tax for estimates, /order status or /order view for the correct ID, and /payout request for eligible earnings with the required payment evidence. Never confuse a generated payment link with a confirmed purchase.'
 ],
 support:[
  'Intake: read the customer request, confirm their order ID and determine whether it belongs in support, a management ticket or a private user report. Keep access limited to the appropriate reviewers.',
  'Resolution: use /ticket info and /ticket claim where authorized. Gather the missing facts, check the relevant order and give a realistic next step. Avoid duplicate answers and do not promise refunds or changes outside your authority.',
  'Handoff: document the issue, steps already taken and remaining action. Escalate sensitive payment issues or complaints to the correct team. Do not copy confidential transcripts into general chat.',
  'Closure: ensure the issue is resolved or follow the authorized closure process. Use /close-request when confirmation is needed; authorized staff can use /close and preserve transcripts.'
 ],
 moderator:[
  'Review the rule that applies, preserve relevant message links and context, and distinguish a report from confirmed misconduct. Do not use another person’s account or permissions.',
  'Keep reports private. Avoid arguments and retaliatory actions. Use only moderation tools your role has been granted and escalate threats, exploitation or sensitive incidents promptly.',
  'If the complaint concerns a staff member, refer it to HR or management with the evidence. Do not use /infract or /promote without the appropriate HR authorization.',
  'Document actions accurately, follow the server rules and offer the established escalation path when a member disputes a decision.'
 ],
 hr:[
  'Before any staff decision, confirm identity, current role, the relevant rule, evidence and whether an independent reviewer is appropriate. Keep case discussions within authorized channels.',
  'Use /logs for permitted history, /infract issue for supported infractions, and /infract void for justified corrections. Record clear reasons rather than personal opinions.',
  'Use /promote issue only after approval and verify the target role and bot hierarchy. Review LOA dates and exemptions; never penalize an employee for approved leave.',
  'Keep staff training scores separate from misconduct records. Refer financial, ownership and exceptional staffing decisions to the appropriate authority.'
 ],
 manager:[
  'Review the ticket queue, open orders, pending reviews, assigned staff tasks and service availability. Prioritize overdue commitments and unresolved customer issues.',
  'Verify the exact order ID before generating a payment link or changing a status. Confirm payment evidence and check authorization before refunds, game-pass release or financial approvals.',
  'Assign staff tasks with a clear deliverable and deadline; review submissions independently. Use /staff dashboard and /staff roster to monitor recorded work and onboarding without treating metrics as proof of productivity.',
  'Maintain customer privacy, investigate complaints fairly and escalate policy edits, sensitive financial decisions and senior-team matters to configured executives.'
 ],
 partnership:[
  'Check that the community meets current partnership criteria, confirm the invite works and record the representatives accurately. Check for an existing partnership before publishing.',
  'Communicate respectfully and do not spam or promise rewards, pings or advertising placements beyond current approval. Use the authorized partnership announcement process.',
  'Keep your own outreach records and review /partnership-stats mine. Escalate disputed or terminated partnerships to management instead of silently duplicating announcements.',
  'Paid advertising and ownership-only tools require the correct authorization. Verify any commission with management rather than treating a statistic as a payout.'
 ],
 qc:[
  'Review the brief, reference images and expected output before inspecting the submitted work. Check spelling, layout, alignment, resolution, missing elements and service-specific requirements.',
  'Use the QC post’s approved review controls. Explain specific corrections constructively and distinguish requested revisions from unrelated preferences.',
  'Do not approve an uninspected design or waive requirements because of a personal relationship. Refer disagreements about the original scope or pricing to management.',
  'Keep customer files private and ensure the designer has a clear next step. QC approval does not independently confirm payment or authorize a payout.'
 ],
 executive:[
  'Review business health, customer escalations, payment evidence, open orders and staff workload. Preserve backups and never reveal credentials in Discord.',
  'Review financial actions against recorded orders, eligible rates and verified payment evidence. Do not use training outcomes as automatic financial or disciplinary decisions.',
  'Manage policy and handbook revisions through the executive-only editor. Use Academy draft question banks and publish separate assessment waves; keep answer keys and individual scores private.',
  'Maintain clear escalation boundaries, preserve audit history and independently verify changes affecting ownership, security, money or staff permissions.'
 ]
};

const SECTIONS={intro:'Overview',first:'Getting started',daily:'Daily operations',workflow:'Practical workflows',standards:'Detailed operating standards',scenarios:'Real-world scenarios',checklist:'Operational checklists',commands:'Command reference',note:'Policies & escalation'};
const sectionKeys=Object.keys(SECTIONS);
const format=steps=>steps.map((step,i)=>String(i+1).padStart(2,'0')+'. '+step).join('\n\n');
function sectionText(role,section,available,record){
  const g=GUIDE[role],custom=record.sections?.[section];
  if(custom)return custom;
  if(section==='first'||section==='daily')return format(g[section]);
  if(section==='workflow')return format(WORKFLOW[role]);
  if(section==='commands'){
    const definitions=new Map(directoryEntries(available).map(e=>[e.name,e.desc]));
    return [...new Set([...g.commands,'/handbook','/staff hub','/staff tasks list','/staff tasks view','/staff tasks complete','/training start','/training quiz','/training progress',...(['manager','hr','executive'].includes(role)?['/staff dashboard','/staff roster','/training results','/training averages']:[]),...(['manager','executive'].includes(role)?['/staff tasks assign','/staff tasks review','/staff tasks queue','/staff onboard']:[]),...(role==='executive'?['/training bank list','/training bank add','/training bank edit','/training bank remove','/training wave publish','/training wave open','/training wave close']:[])])].filter(cmd=>definitions.has(cmd)).map(cmd=>'**'+cmd+'** — '+(definitions.get(cmd)||'See the command options in Discord.')).join('\n\n')||'No matching commands are currently installed.';
  }
  const extra=chapterText(role,section);
  if(extra)return extra;
  return g[section];
}
function id(i,action,...args){return ['hb',i.user.id,action,...args].join(':');}
function button(i,label,action,args=[],style=ButtonStyle.Secondary,disabled=false){
 return new ButtonBuilder().setCustomId(id(i,action,...args)).setLabel(label).setStyle(style).setDisabled(disabled);
}
function row(...components){return new ActionRowBuilder().addComponents(...components);}
function select(i,action,placeholder,options,...args){
 return row(new StringSelectMenuBuilder().setCustomId(id(i,action,...args)).setPlaceholder(placeholder).addOptions(options));
}
function home(i,cfg,roles){
 const allowed=ops.ROLES.filter(r=>require('../utils/staffUI').teamAccess(roles,r));
 const options=allowed.map(r=>({label:GUIDE[r].label,value:r,description:'Open the '+GUIDE[r].label.replace(' Handbook','')+' reference'}));
 options.push({label:'Staff command directory',value:'directory',description:'Browse installed commands and descriptions'});
 return makeCard(cfg,{title:'Staff Handbook Library',subtitle:'ASTRA CUSTOMS  /  KNOWLEDGE CENTRE',bannerKey:'guidelines',ephemeral:true,
 intro:'Everything you need to operate confidently at Astra Customs. Select your department below to get started.',
 details:['**Your reference library**\n'+allowed.map(r=>'• '+GUIDE[r].label).join('\n'),'**Inside each guide**\nNine chapters: onboarding, daily operations, detailed standards, practical workflows, real-world scenarios, checklists, commands and escalation policies. Use Next and Previous to read every page.'],
 note:'Handbooks are independent of Academy quizzes. Staff can return anytime; executives can edit sections directly.',
 rows:[select(i,'team','Choose your handbook',options)]});
}
// Preserve every character in a chapter. Prefer paragraph boundaries, then
// newlines/words; hard-split only unbroken strings. Leave ample room for the
// branded header, footer, page indicator and interactive controls.
const PAGE_TEXT_LIMIT=1450;
function paginateText(text,limit=PAGE_TEXT_LIMIT){
 const source=String(text??'');
 if(!Number.isInteger(limit)||limit<32)throw Error('Invalid handbook page limit.');
 if(!source)return ['No content has been added to this section.'];
 let remaining=source,pages=[];
 while(remaining.length>limit){
  const candidates=[remaining.lastIndexOf('\n\n',limit-2)+2,remaining.lastIndexOf('\n',limit-1)+1,remaining.lastIndexOf(' ',limit-1)+1];
  let cut=candidates.find(n=>n>=Math.floor(limit*0.5)&&n<=limit)||limit;
  // Avoid splitting a Unicode surrogate pair.
  if(/[\uD800-\uDBFF]/.test(remaining[cut-1])&&/[\uDC00-\uDFFF]/.test(remaining[cut]))cut--;
  pages.push(remaining.slice(0,cut));remaining=remaining.slice(cut);
 }
 if(remaining)pages.push(remaining);
 return pages;
}
function bookPages(role,available,record){
 return sectionKeys.flatMap(section=>{
  const chunks=paginateText(sectionText(role,section,available,record));
  return chunks.map((text,index)=>({section,index,count:chunks.length,text}));
 });
}
function guideCard(cfg,key,available,record={version:1,sections:{}},section='intro',i=null,page=0){
 const guide=GUIDE[key];if(!guide||!sectionKeys.includes(section))throw Error('Unknown handbook section.');
 const all=bookPages(key,available,record);
 const sectionPages=all.filter(p=>p.section===section);
 const local=Number.isSafeInteger(Number(page))?Math.max(0,Math.min(sectionPages.length-1,Number(page))):0;
 const current=sectionPages[local],global=all.indexOf(current),prev=all[Math.max(0,global-1)],next=all[Math.min(all.length-1,global+1)];
 const rows=[];
 let status='';
 if(i){
  const ack=ops.progress(i.guildId,i.user.id,key).acknowledged;
  status=ack?'Acknowledged':'Not acknowledged';
  rows.push(select(i,'section','Jump to a chapter',sectionKeys.map((k,index)=>({label:String(index+1).padStart(2,'0')+' · '+SECTIONS[k],value:k,description:all.filter(p=>p.section===k).length+' page(s)',default:k===section})),key));
  const buttons=[button(i,'Library','home'),button(i,'Previous','page',[key,prev.section,prev.index],ButtonStyle.Secondary,global===0),
   button(i,'Next','page',[key,next.section,next.index],ButtonStyle.Primary,global===all.length-1),
   button(i,ack?'Acknowledged':'Acknowledge','ack',[key,section,record.version,local],ButtonStyle.Success,ack)];
  if(section!=='commands'&&require('../utils/staffUI').canEditDocs(i))buttons.push(button(i,'Edit chapter','edit',[key,section,record.version,local]));
  rows.push(row(...buttons));
 }
 return makeCard(cfg,{title:guide.label,subtitle:'REFERENCE GUIDE  /  VERSION '+record.version+'  /  PAGE '+(global+1)+' OF '+all.length,
 bannerKey:guide.bannerKey,accentColor:guide.accent,ephemeral:true,
 intro:'## '+String(sectionKeys.indexOf(section)+1).padStart(2,'0')+' · '+SECTIONS[section]+'\nChapter page '+(local+1)+' of '+sectionPages.length,
 details:[current.text],
 note:(status?'**Guide status:** '+status+'\n':'')+'Use Previous / Next to continue · Staff resources: /staff hub\nTerms: https://astra-customs-terms.vercel.app/',rows});
}
function directoryEntries(available){
 const result=[];
 for(const cmd of available){
  const subs=(cmd.options||[]).filter(o=>o.type===1||o.type===2);
  if(!subs.length)result.push({name:'/'+cmd.name,desc:cmd.description});
  for(const sub of subs){
   if(sub.type===1)result.push({name:'/'+cmd.name+' '+sub.name,desc:sub.description});
   else for(const leaf of (sub.options||[]).filter(o=>o.type===1))result.push({name:'/'+cmd.name+' '+sub.name+' '+leaf.name,desc:leaf.description});
  }
 }
 return result;
}
function portalDirectory(cfg,available,i,page=0){
 const entries=directoryEntries(available),size=15,total=Math.max(1,Math.ceil(entries.length/size));
 page=Math.max(0,Math.min(total-1,Number(page)||0));
 const content=entries.slice(page*size,(page+1)*size).map(e=>'**'+e.name+'** — '+String(e.desc||'Bot command').slice(0,100)).join('\n\n');
 return makeCard(cfg,{title:'Staff Command Directory',subtitle:'LIVE CATALOG  /  '+entries.length+' COMMAND PATHS',bannerKey:'guidelines',ephemeral:true,
 intro:'Browse installed commands. Individual commands still enforce their own permissions.',
 details:[content||'No commands installed.'],note:'Page '+(page+1)+' of '+total,
 rows:[row(button(i,'Library','home'),button(i,'Previous','directory',[page-1],ButtonStyle.Secondary,page===0),button(i,'Next','directory',[page+1],ButtonStyle.Primary,page===total-1))]});
}
function denied(i,content){return i.reply({content,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});}
function update(i,payload){return i.update({...payload,flags:MessageFlags.IsComponentsV2});}
async function handle(i){
 const [prefix,owner,action,role,section,version,offset]=String(i.customId||'').split(':');
 if(prefix!=='hb'||owner!==i.user.id)return denied(i,'Open your own /handbook library to use these controls.');
 const cfg=config.getConfig(i.guildId),roles=memberStatus(i,cfg),ui=require('../utils/staffUI');
 if(!roles.internal)return denied(i,'The handbook library is only available to Astra Customs team members.');
 const available=paths(i.client);
 if(action==='home')return update(i,home(i,cfg,roles));
 if(action==='directory')return update(i,portalDirectory(cfg,available,i,role));
 const team=action==='team'?i.values?.[0]:role;
 if(action==='team'&&team==='directory')return update(i,portalDirectory(cfg,available,i));
 if(!ui.teamAccess(roles,team))return denied(i,'You do not have access to that handbook.');
 const part=action==='team'?'intro':action==='section'?i.values?.[0]:section;
 if(!sectionKeys.includes(part))return denied(i,'That handbook section does not exist.');
 const record=ops.handbook(i.guildId,team);
 const page=action==='page'?Number(version||0):Number(offset||0);
 const render=()=>guideCard(cfg,team,available,ops.handbook(i.guildId,team),part,i,page);
 if(['team','section','page'].includes(action))return update(i,render());
 if(action==='ack'){
  if(Number(version)!==record.version)return denied(i,'The handbook changed. Reopen /handbook and review the current version.');
  ops.acknowledge(i.guildId,i.user.id,team,record.version);
  return update(i,render());
 }
 if(!['edit','save'].includes(action)||part==='commands')return denied(i,'Unknown or unavailable handbook action.');
 if(!ui.canEditDocs(i))return denied(i,'Only configured executives and ownership may edit handbooks.');
 if(Number(version)!==record.version)return denied(i,'The handbook changed. Reopen /handbook before editing.');
 if(action==='edit'){
  const field=new TextInputBuilder().setCustomId('text').setLabel('Replacement text (blank restores default)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4000);
  const existing=sectionText(team,part,available,record);
  if(existing&&existing.length<=4000)field.setValue(existing);
  else if(existing)return denied(i,'This chapter is too large for the Discord editor. Ask an executive to update the source chapter rather than overwriting it with a partial copy.');
  return i.showModal(new ModalBuilder().setCustomId(id(i,'save',team,part,record.version,page)).setTitle('Edit '+SECTIONS[part]).addComponents(row(field)));
 }
 const text=i.fields.getTextInputValue('text').trim();
 ops.editHandbook(i.guildId,team,part,text||null,i.user.id);
 return i.reply(render());
}
module.exports={SECTIONS,paginateText,bookPages,GUIDE,memberStatus,guideCard,directoryCard,paths,availablePaths,home,handle,portalDirectory,
 data:new SlashCommandBuilder().setName('handbook').setDescription('Open the private Astra Customs handbook library.'),
 async execute(i){
  const cfg=config.getConfig(i.guildId),roles=memberStatus(i,cfg);
  if(!roles.internal)return denied(i,'The handbook library is only available to Astra Customs team members.');
  return i.reply(home(i,cfg,roles));
 }
};
