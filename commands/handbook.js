const {SlashCommandBuilder,MessageFlags}=require('discord.js');
const config=require('../utils/config');
const perms=require('../utils/permissions');
const {isExecutive}=require('../utils/env');
const {isOwner}=require('../utils/ownership');
const {makeCard,COLORS}=require('../utils/visualSystem');
const ops=require('../utils/staffOperations');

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

function guideCard(cfg,key,available,record={version:1,sections:{}}){
  const guide=GUIDE[key];
  if(!guide)throw Error('Unknown handbook');
  const format=steps=>steps.map((step,i)=>String(i+1).padStart(2,'0')+'. '+step).join('\n');
  return makeCard(cfg,{title:guide.label,subtitle:'ASTRA CUSTOMS  /  INTERNAL PLAYBOOK  /  VERSION '+record.version,
    bannerKey:guide.bannerKey,accentColor:guide.accent,ephemeral:true,intro:record.sections.intro||guide.intro,
    details:[
      '**01  /  GETTING STARTED**\n'+(record.sections.first||format(guide.first)),
      '**02  /  DAY-TO-DAY OPERATIONS**\n'+(record.sections.daily||format(guide.daily)),
      '**03  /  PRACTICAL WORKFLOW**\n'+(record.sections.workflow||format(WORKFLOW[key])),
      '**04  /  COMMANDS FOR YOUR WORKFLOW**\n'+lines(guide.commands,available)
    ],
    note:(record.sections.note||guide.note)+'\n\n**Full command catalog:** /handbook directory  ·  **Terms:** https://astra-customs-terms.vercel.app/'+'\n\n**Acknowledge this version:** /handbook acknowledge team:'+key+' version:'+record.version+'\n**Staff resources:** /staff hub  ·  /staff tasks list'});
}
module.exports={GUIDE,memberStatus,guideCard,directoryCard,paths,availablePaths,
  data:new SlashCommandBuilder().setName('handbook')
    .setDescription('Private role-specific onboarding and operational command guides.')
    .addSubcommand(s=>s.setName('designer').setDescription('Design Team: orders, QC, earnings and payouts'))
    .addSubcommand(s=>s.setName('support').setDescription('Support: tickets and customer service'))
    .addSubcommand(s=>s.setName('moderator').setDescription('Moderators: reports and policy escalations'))
    .addSubcommand(s=>s.setName('hr').setDescription('HR: staff records and discipline'))
    .addSubcommand(s=>s.setName('manager').setDescription('Managers: daily shop operations'))
    .addSubcommand(s=>s.setName('partnership').setDescription('Partnership Team: outreach and verification'))
    .addSubcommand(s=>s.setName('qc').setDescription('Quality Control: review workflow'))
    .addSubcommand(s=>s.setName('executive').setDescription('Executives: approvals, checks and oversight'))
    .addSubcommand(s=>s.setName('directory').setDescription('All installed slash commands (staff only)'))
    .addSubcommand(s=>s.setName('acknowledge').setDescription('Confirm you read a specific handbook version')
       .addStringOption(o=>o.setName('team').setDescription('Your team').setRequired(true).addChoices(...ops.ROLES.map(value=>({name:value,value}))))
       .addIntegerOption(o=>o.setName('version').setDescription('Version shown on the handbook').setRequired(true).setMinValue(1)))
    .addSubcommand(s=>s.setName('edit').setDescription('Executive-only: revise a handbook section or restore its default')
       .addStringOption(o=>o.setName('team').setDescription('Team handbook').setRequired(true).addChoices(...ops.ROLES.map(value=>({name:value,value}))))
       .addStringOption(o=>o.setName('section').setDescription('Section to revise').setRequired(true)
          .addChoices({name:'Introduction',value:'intro'},{name:'Getting started',value:'first'},{name:'Daily operations',value:'daily'},{name:'Practical workflow',value:'workflow'},{name:'Escalation and notes',value:'note'}))
       .addStringOption(o=>o.setName('text').setDescription('Replacement text; omit only when reset is true').setMaxLength(1600))
       .addBooleanOption(o=>o.setName('reset').setDescription('Restore this section to its built-in default'))),
  async execute(interaction){
    const cfg=config.getConfig(interaction.guildId);
    const key=interaction.options.getSubcommand();
    const roles=memberStatus(interaction,cfg);
    if(key==='acknowledge'||key==='edit'){
      const ui=require('../utils/staffUI');
      const role=interaction.options.getString('team',true);
      try{
        if(key==='acknowledge'){
          if(!ui.teamAccess(roles,role))return ui.deny(interaction);
          const entry=ops.acknowledge(interaction.guildId,interaction.user.id,role,interaction.options.getInteger('version',true));
          return interaction.reply(ui.card(cfg,'Handbook Acknowledged',GUIDE[role].label+' · Version '+entry.version,
            ['**Recorded:** '+ui.timestamp(entry.at),'You can return to the guide anytime.'],
            'This records your acknowledgement of the handbook, not a new role or contract.'));
        }
        if(!ui.canEditDocs(interaction))return ui.deny(interaction,'Only configured executives and ownership may edit handbooks.');
        const reset=interaction.options.getBoolean('reset')===true,text=interaction.options.getString('text');
        if((reset&&text)||(!reset&&!text?.trim()))return ui.deny(interaction,'Provide replacement text or reset:true, not both.');
        const result=ops.editHandbook(interaction.guildId,role,interaction.options.getString('section',true),reset?null:text,interaction.user.id);
        return interaction.reply(ui.card(cfg,'Handbook Updated',GUIDE[role].label+' · New version '+result.version,
           ['The guide has been revised. Previous acknowledgements are retained; quiz results and published waves are unaffected.'],
           'Assessment settings and command permissions remain unchanged. View the result with /handbook '+role+'.'));
      }catch(e){return ui.expectedError(interaction,e);}
    }
    if(key==='directory'){
      if(!roles.internal)return interaction.reply({content:'The staff directory is available to Astra Customs team members only. Use /help for public commands.',flags:MessageFlags.Ephemeral});
      return interaction.reply(directoryCard(cfg,paths(interaction.client)));
    }
    if(!roles[key] && !roles.ownership && !roles.executive){
      return interaction.reply({content:'This handbook is for the '+GUIDE[key].label+' role. Ask management if you need the appropriate team role.',flags:MessageFlags.Ephemeral});
    }
    return interaction.reply(guideCard(cfg,key,paths(interaction.client),ops.handbook(interaction.guildId,key)));
  }
};
