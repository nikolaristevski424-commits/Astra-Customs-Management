// Operational guidance, not new contractual terms or permission grants.
// Existing executive overrides take precedence over these default chapters.
const CHAPTERS={
 designer:{
  standards:[
   ['Before accepting an order','Check the service category, the requested assets and your actual skill level. Review the quoted price, reference images, intended use, delivery format and deadline. If the brief is unclear, ask the customer for clarification in the order channel. Do not claim work you cannot reasonably finish. Claim or request assignment through the existing authorized ticket workflow.'],
   ['Prepare a clear brief','Record the vehicle or clothing type, base template, colors, logos, text, variants, and final file requirements. For banners and logos, confirm intended dimensions and usage. Repeat the agreed scope back to the customer; confirm changes before producing additional work. Save reference material privately and avoid using third-party assets without permission.'],
   ['Design and file quality','For ER:LC liveries, check the correct vehicle template, left and right sides, alignment around doors and body panels, readable unit numbers, and consistent emergency-service markings. For uniforms, inspect seams, front/back alignment and transparency on the correct Roblox template. For logos and banners, check legibility at small sizes, spacing and export dimensions. Check spelling and inspect the final export, not just the editable source.'],
   ['Price and payment','Use /quote or /tax to estimate pricing; confirm the current price list and agreed amount with authorized staff. A generated payment link does not prove payment. Do not ask for passwords, cookies or account access. Never independently change the agreed fee, refund terms or commission percentage. Escalate any disputed amount.'],
   ['Delivery and revision','Submit work using /qc submit as applicable. Address feedback and keep a clear final version. Follow the approved payment and delivery workflow; send only the files agreed in the brief, privately, after authorization. Confirm receipt and record any remaining revision. Do not close an unresolved order just to clear your queue.']
  ],
  scenarios:[
   ['Customer changes the design halfway through','A customer asks to replace the entire color scheme or add another vehicle after work begins. Acknowledge the request, identify whether it changes the original scope, and refer any price or deadline adjustment to authorized staff before proceeding. Keep the original agreed scope visible in the order channel.'],
   ['Payment is unclear','A customer sends a screenshot but the order still shows unpaid. Thank them, check the order ID and use the approved verification process or ask management to confirm. Do not accuse them of fraud or mark the order paid based only on an image. Explain the next step without promising immediate delivery.'],
   ['Quality control requests corrections','Read the specific feedback, compare it to the brief, correct the issue and resubmit. If the requested correction conflicts with the customer’s instructions, ask the QC reviewer or manager to resolve the scope. Do not bypass a required review.'],
   ['You cannot finish on time','Notify the customer and management before the agreed deadline. State what is complete, what remains and what a realistic next step could be. If reassignment is necessary, hand over authorized files and the brief in the private channel. Do not disappear or make a new promise without agreement.'],
   ['Customer is unhappy after delivery','Ask which requirement was missed and compare the delivered version with the brief. Be polite and collect examples. Resolve permitted corrections or escalate refund and major scope disputes. Keep the conversation in the correct ticket.']
  ],
  checklist:[
   ['Start of your working session','Open /staff hub and check /staff tasks list, assigned order channels and relevant announcements. Review deadlines, messages, QC feedback and any waiting payment confirmation. Choose the most urgent authorized work you can realistically complete.'],
   ['Before submitting for QC','Correct template and dimensions; requested logos and wording; alignment, contrast and readability; intended variants; correct export format; no unintended watermark in the final paid version; reference screenshots attached where appropriate.'],
   ['Before delivering','Correct customer and order ID; verified payment and authorization; required QC complete; final version and file count checked; delivery method and agreed revisions clear.'],
   ['Before stepping away','Leave a short progress update in each active order. Record next steps and outstanding blockers. If you need an extended absence, use /loa request and coordinate reassignment with management.'],
   ['After completing work','Keep eligible earnings and payout evidence accurate; use /earnings and /payout request where authorized. Add portfolio work only when permitted, attribute it to yourself and avoid exposing private customer files or references.']
  ]
 },
 support:{
  standards:[
   ['Triage and ownership','Read the full ticket before responding. Identify the issue type, urgency, customer and relevant order ID. Check whether another staff member is already handling it. Claim only when authorized; use /ticket info and /ticket list to avoid duplicate work. Management tickets and reports must remain with their designated reviewers.'],
   ['Communication','Acknowledge the issue, ask focused questions and explain the next action in plain language. Avoid multiple unanswered pings, sarcasm and unsupported delivery promises. Distinguish what you have confirmed from what you are checking. Keep private data in the correct ticket.'],
   ['Order and payment inquiries','Locate the exact order and compare its recorded status, designer and payment evidence. Use /order view or authorized verification commands as appropriate. If a payment is missing or disputed, escalate to management rather than changing the order arbitrarily. Never request passwords or authentication codes.'],
   ['Ticket access and routing','Use /ticket add or /ticket remove only for people who are authorized to access the issue. Do not move confidential reports into general support or add unrelated members. Use /ticket priority to reflect actual urgency, not friendships or pressure.'],
   ['Resolution and closing','Summarize the resolution and verify any promised follow-up is complete. Use /close-request when confirmation is needed, or /close if authorized and appropriate. Preserve the transcript and escalate failures rather than manually deleting channels or losing evidence.']
  ],
  scenarios:[
   ['Customer asks where an order is','Check its ID and latest recorded progress, then contact the assigned designer in the appropriate channel if necessary. Give the customer a factual update and a next step. Do not invent an estimated delivery date.'],
   ['Duplicate tickets','Customers may open multiple orders or tickets; that alone is not a violation. Determine whether two tickets concern the same issue. Coordinate with staff and the customer before consolidating or closing a genuinely duplicate request. Never close a separate valid order.'],
   ['Refund request','Collect the order ID, payment status, agreed brief and reason for the request. Refer to current terms and send the matter to authorized management. Do not offer or deny a refund outside your authority.'],
   ['Report involving a staff member','Avoid discussing the report with the accused staff member in public. Preserve relevant evidence and refer the ticket to the authorized HR or management team. Do not distribute transcripts outside the designated reviewers.'],
   ['A ticket is stuck or the bot fails','Do not repeatedly run destructive commands. Check the recorded status, report the error and keep the channel open if archiving or closure fails. Ask management to use diagnostics and confirm the next action.']
  ],
  checklist:[
   ['Beginning of work','Check unclaimed tickets, urgent requests, existing assignments, escalations and team announcements. Prioritize unresolved customer-impacting issues.'],
   ['For each request','Confirm the customer, issue, related order, authorized access, evidence, owner and next action. Update the ticket when facts change.'],
   ['Handoff format','Summarize the issue; relevant order ID; verified facts; actions taken; remaining problem; responsible team; any agreed deadline. Include private evidence links only where authorized.'],
   ['Before closure','Customer issue resolved or authorized closure procedure followed; no outstanding payment question; transcript archived; correct channel; no unrelated customer data exposed.'],
   ['End of session','Leave clear notes on unresolved tickets. Coordinate coverage before extended leave using the approved LOA process.']
  ]
 },
 moderator:{
  standards:[
   ['Rule-based decisions','Read the current server rules and identify the relevant provision before acting. A report, rumor or screenshot is not automatically proof. Consider surrounding conversation, timestamps and whether an innocent explanation is plausible.'],
   ['Evidence collection','Save message links, IDs, dates and necessary context in authorized moderation records. Avoid unnecessary personal data and do not post sensitive evidence publicly. Never solicit credentials, private account access or unrelated information.'],
   ['Proportionate enforcement','Use only Discord permissions and moderation procedures assigned to your role. Follow the current server punishment policy rather than inventing punishments. When uncertain, seek a senior reviewer. Do not threaten sanctions to win an argument.'],
   ['Serious incidents','For spam, scams, threats, raids or exploitation, use authorized immediate protective measures if needed and escalate promptly. Preserve evidence without spreading harmful content. Refer platform violations through appropriate Discord reporting tools.'],
   ['Staff boundaries','Staff discipline and promotions belong to authorized HR or leadership. Escalate staff-related reports with the facts, not personal judgments. Avoid reviewing cases involving close friends or personal conflicts without independent oversight.']
  ],
  scenarios:[
   ['A member insults another member','Review context and the current rule, use permitted de-escalation and document the relevant messages. If action is justified, follow the established punishment policy. Do not escalate because of personal dislike.'],
   ['Conflicting screenshots','Request relevant message links or additional context where available. Keep both accounts separate from confirmed facts. If evidence is insufficient, ask a senior reviewer rather than inventing a conclusion.'],
   ['Suspicious links or phishing','Discourage members from opening suspicious links, preserve necessary evidence and use authorized controls to protect the server. Never test the link by signing in or sharing a token. Escalate to management.'],
   ['A friend is reported','Disclose the conflict privately and ask an independent moderator or senior reviewer to handle it. Do not protect or punish someone because of your relationship.'],
   ['A member disputes an action','Provide the rule and reason where appropriate, direct them to the established appeal or management process and avoid arguing in public. Keep the original record intact unless an authorized reviewer corrects it.']
  ],
  checklist:[
   ['Start','Check moderation announcements, active reports and relevant policy updates. Make sure you understand the permissions actually granted to you.'],
   ['During review','Identify rule, member, evidence, context and appropriate action. Preserve relevant records and avoid unnecessary exposure of private data.'],
   ['Before action','Confirm target identity and role hierarchy, authority, reason and any required reviewer approval. Do not execute a higher-rank action using someone else’s credentials.'],
   ['After action','Record the reason, evidence and outcome in the appropriate place. Escalate unresolved cases and use established dispute procedures.'],
   ['Availability','Communicate extended absences through /loa request if eligible; do not leave an active serious incident without an appropriate handoff.']
  ]
 },
 hr:{
  standards:[
   ['Recruitment and onboarding','Review applications against current published criteria. Avoid promising acceptance before a decision is authorized. Verify the correct team role and route accepted staff into the handbook library and any available Academy wave. Training does not automatically confer additional permissions.'],
   ['Staff conduct records','Use /logs where authorized to review relevant history. Before /infract issue, confirm the person, rule, facts and reason. Follow current disciplinary standards; do not create penalties solely from low quiz scores, rumors or task statistics.'],
   ['Corrections and promotions','Use /infract void or /promote void only for justified corrections under the existing procedure. Preserve the original decision trail. For /promote issue, confirm approval, correct target role, hierarchy and authority before applying changes.'],
   ['Leave and activity','Review LOA records using permitted commands and confirm approved leave dates and role exemptions. Coordinate activity-check exceptions with management. Staff on approved leave must not be penalized for the exempt period. There is no shift-tracking requirement.'],
   ['Confidentiality and review','Keep personnel records, quiz scores, reports and application evidence restricted to authorized reviewers. Avoid conflicts of interest; obtain independent review for disputed or sensitive decisions. Share only information necessary to resolve the case.']
  ],
  scenarios:[
   ['A designer has low quiz scores','Check the specific assessment wave and results using authorized /training commands. Offer guidance or training as appropriate. Do not treat an assessment result as an automatic infraction, demotion or pay decision.'],
   ['An activity notice appears during LOA','Check approved dates, the LOA role and the actual activity-check window. Refer incorrect records for authorized correction. Do not assume the staff member intentionally missed a requirement.'],
   ['A promotion is requested','Confirm the target member and approval, evaluate the relevant criteria and check role hierarchy. If authority is unclear, escalate before using /promote issue. Record the factual reason.'],
   ['A disputed infraction','Review the original evidence and reason, invite authorized independent review where appropriate and use the approved correction procedure if necessary. Do not erase the record by manually deleting messages.'],
   ['Application is accepted but role assignment fails','Inspect the configured role and bot hierarchy through authorized management. Verify the decision already recorded before retrying; do not duplicate acceptance announcements. Coordinate manual onboarding if necessary.']
  ],
  checklist:[
   ['Daily review','Check recruitment queues, pending staff cases, LOA requests and relevant management communications. Prioritize time-sensitive matters and confidential reports.'],
   ['Before a staff action','Verify member ID, current role, applicable criteria, evidence, reviewer authority, reason and possible conflict of interest.'],
   ['After a staff action','Confirm the record and actual role outcome, explain the decision through the authorized channel, and document any correction or escalation.'],
   ['Training review','Use /training results, /training averages or /training progress only within authorized scope. Distinguish completed and incomplete assessments and compare the correct wave.'],
   ['Handoff','Summarize case status, evidence location, decision authority and next step without including unnecessary personal details.']
  ]
 },
 manager:{
  standards:[
   ['Operational queue','Use /staff dashboard, /ticket list and /ticket stats to inspect open work. Check the order ID and responsible designer before contacting customers. Identify blocked payments, urgent reports, outstanding QC and overdue commitments; assign a clear owner for follow-up.'],
   ['Order and financial controls','Verify order scope and price against current records. Use /payment create and /payment status only if authorized. Confirm actual payment before marking paid, releasing a reserved pass or approving delivery. Escalate refunds, disputes and financial approvals beyond your authority; never change payout percentages independently.'],
   ['Staff tasks and accountability','Use /staff tasks assign with a specific deliverable, acceptance criteria and optional deadline. Review submitted evidence using /staff tasks review. Return tasks with specific corrections where necessary; never self-approve. Work records and quiz scores are informational, not automatic performance grades.'],
   ['Recruitment and coverage','Review application status, current staff capacity and LOAs. Onboard existing role-holders with /staff onboard when appropriate. Confirm required permissions before role changes. Coordinate coverage for open orders rather than promising more services than the team can deliver.'],
   ['Policy and system boundaries','Manage available operational settings only within delegated authority. Document and panel text changes, handbook editing and Academy question or wave controls require configured executive or ownership access. Use /health for diagnostics and escalate unresolved service or database problems.']
  ],
  scenarios:[
   ['Payment link generated but no purchase found','Check the actual order, reserved game pass and approved verification source. Do not generate duplicate links or mark payment complete just because the link exists. Document the discrepancy and escalate if the service is unavailable.'],
   ['Multiple overdue orders','Review deadlines and work remaining. Coordinate with designers, communicate realistic updates to customers, and reassign only through authorized workflows. Do not close valid orders to improve statistics.'],
   ['Customer requests a refund','Collect records and assess current terms and facts. Refer the decision to the authorized financial reviewer. Do not promise a particular outcome or alter the original records before approval.'],
   ['Designer needs coverage while on leave','Respect the LOA, check existing commitments and arrange approved handover. Preserve customer expectations and assign tasks to an available authorized team member.'],
   ['Supabase or Roblox service fails','Check /health and /purchases diagnose if authorized. Avoid deleting local data or retrying payments repeatedly. Preserve backups, document impacted records and escalate to ownership. Distinguish bot code errors from external connectivity.']
  ],
  checklist:[
   ['Start of review','Inspect open orders, ticket backlog, submitted staff tasks, QC requests, payment issues, LOAs and current service availability.'],
   ['Assign responsibilities','Use clear task titles, specific deliverables, deadlines when needed and an authorized assignee. Confirm ownership of the next action.'],
   ['Financial review','Verify exact order ID, customer, evidence of payment, agreed amount and appropriate authorization. Do not assume a pending purchase is settled.'],
   ['Staff review','Inspect onboarding and task records privately. Coordinate activity exceptions with HR and use independent reviewers for conflicts.'],
   ['End of review','Record decisions and follow-ups, ensure customers have factual updates and escalate unresolved security, policy or payment issues.']
  ]
 },
 partnership:{
  standards:[
   ['Prospecting','Look for communities relevant to Astra Customs and current partnership criteria. Check that they allow partnership outreach and follow their server rules. Use respectful contact methods; avoid unsolicited bulk DMs or repeated pings.'],
   ['Verification','Check the server name, invite destination and representative identities. Confirm the invite works and that the representative has authority to agree to the partnership. Look for duplicates and flag suspicious links or inconsistent information.'],
   ['Agreement and announcement','Confirm the agreed announcement text, channels and any permitted mutual promotion before posting. Use /partnership when authorized and enter the correct details. Do not invent member counts, reach, rewards or guaranteed sales.'],
   ['Tracking','Use /partnership-stats mine to review your recorded partnerships. Keep a clear record of the server, contact, date, agreement and any follow-up. Avoid duplicating entries or claiming another member’s outreach.'],
   ['Paid promotion boundaries','Do not offer paid advertising, custom pings or commission rates beyond current approved terms. Refer paid placement and disputed commissions to the correct management or ownership reviewer.']
  ],
  scenarios:[
   ['Partner requests an unapproved ping','Explain that promotional placement depends on current approval. Refer the request to management or ownership rather than agreeing to a new benefit.'],
   ['Invite expires','Verify the current destination with the representative, then coordinate a correction through the authorized announcement workflow. Do not replace it with an unrelated server link.'],
   ['Another staff member already contacted the server','Check the existing record and coordinate who will respond. Avoid duplicate messages or claiming credit for someone else’s work.'],
   ['Suspicious partnership offer','Do not open unknown files or sign into unfamiliar links. Verify the representative and server identity, and escalate if the offer appears fraudulent or unsafe.'],
   ['Partnership ends','Record the reason and follow the established removal or update procedure with management. Do not publicly attack the former partner.']
  ],
  checklist:[
   ['Before outreach','Check criteria, relevance, prior contact, server rules and approved promotional wording.'],
   ['Before posting','Verify invite, representative, correct server, agreement and permission to publish. Check the announcement text and permitted mentions.'],
   ['After posting','Confirm the announcement is correct, retain the record and coordinate the promised follow-up within approved terms.'],
   ['Rewards','Check /partnership-stats mine. Refer reward eligibility and any discrepancies to management for verification; recorded statistics are not proof of payout.'],
   ['Availability','Communicate unfinished outreach and pending agreements before an extended absence using the appropriate LOA process.']
  ]
 },
 qc:{
  standards:[
   ['Review preparation','Identify the exact order, customer brief, service type, requested references and submission version. Confirm the material is sufficient to judge the work; request missing screenshots or file details rather than guessing.'],
   ['Visual checks','Inspect spelling, hierarchy, alignment, proportions, readability, consistency and unintended artifacts. Check the export at its intended size. For liveries, review template alignment and both sides; for uniforms, inspect seams and the correct template; for logos and banners, inspect small-scale legibility and cropping.'],
   ['Scope and technical checks','Compare requested variants, quantities, colors, logo placement and file format against the approved brief. Distinguish a missed requirement from an optional personal preference. Do not expand the scope without management and customer agreement.'],
   ['Review decisions','Use the approval or rejection controls on the authorized QC post. Give concrete feedback: identify the element, describe the issue, reference the brief and state what needs correction. Approve only work actually inspected.'],
   ['Final authorization','QC approval confirms review of the submitted work, not confirmed payment, refund eligibility or permission to deliver. Keep customer files private and ensure the designer knows the next step.']
  ],
  scenarios:[
   ['Livery text wraps across a seam','Identify the vehicle side, panel and affected wording. Compare against the intended design and request an alignment correction with a clear example. Recheck the corrected export.'],
   ['Logo is hard to read at small size','Explain which lettering or contrast becomes unclear and request an appropriate adjustment consistent with the brief. Do not require a completely different style unless the brief supports it.'],
   ['Customer requested three variants but only two are submitted','Identify the missing variant and ask for it before approval. If scope changed, obtain authorized confirmation rather than assuming it was removed.'],
   ['Designer disputes feedback','Explain the objective criterion and original reference. Seek a second reviewer or management for ambiguous scope, rather than turning the review into a personal dispute.'],
   ['Submission approved but payment pending','Keep the approval distinct from payment verification. Remind the designer to follow the authorized delivery procedure; do not mark an order paid or approve a payout based on QC alone.']
  ],
  checklist:[
   ['Intake','Check order ID, version, brief, references, screenshots and expected deliverables.'],
   ['Inspection','Review template, spelling, alignment, contrast, spacing, seams where relevant, exports and all requested variants.'],
   ['Feedback','State the specific issue, its location, relevant requirement and expected correction. Avoid vague rejection messages.'],
   ['Approval','Confirm corrections, verify the exact final submitted version and use authorized controls. Never approve incomplete or uninspected work.'],
   ['Handoff','Keep review notes and evidence private; communicate the designer’s next step and escalate scope or payment disagreements.']
  ]
 },
 executive:{
  standards:[
   ['Business oversight','Review customer commitments, order backlog, support escalations, service availability and staff capacity. Make policy and pricing decisions with the actual business records, and communicate approved changes clearly. Avoid unsupported revenue, sales or service promises.'],
   ['Financial authority','Check the order ID, actual payment, eligible payout amount, commission rules and evidence before financial approvals. Separate reviewer authority from requester interest. Use /payout list and /payout diagnose as applicable; ownership-only actions retain their own checks.'],
   ['Document governance','Open /handbook, select a team and use Edit section for approved changes. Review the full section, preserve existing scope and avoid introducing conflicting rules. Use /text edit only for approved panel content. Guide acknowledgements are independent of Academy assessments.'],
   ['Academy governance','Use /training bank list, add, edit or remove to maintain draft questions; use /training wave publish for a named team wave with an approved pass mark and optional deadline. Close or reopen the current wave with authorized controls. Published questions remain unchanged by draft edits. Keep answer keys and scores private.'],
   ['Operational security','Review /health, keep private backups and check role configuration and access before deploying updates. Never share API secrets or bot tokens. If cloud writes fail, preserve local records and investigate connectivity before destructive recovery actions. Test changes in a controlled channel or test server where supported.']
  ],
  scenarios:[
   ['A manager requests handbook editing access','Document edits remain restricted to configured executives and ownership. Ask the manager to propose changes through the authorized process; review and apply approved content without granting unnecessary privileges.'],
   ['A quiz question is wrong after publication','Close the current wave if necessary, preserve completed results, fix the draft question and decide how to communicate the correction. Publish a new wave only after reviewing it. Do not silently alter historical results.'],
   ['A payout is disputed','Pause the approval while checking actual receipts, order status, eligible amount and previous records. Ask an independent reviewer when appropriate and document the final authorized decision.'],
   ['Database outage or stale sync','Inspect diagnostics and preserve the local data and backups. Determine whether updates are pending and avoid wiping data or rotating unrelated credentials. Verify restoration and recent records after connectivity returns.'],
   ['Staff activity or task metrics look concerning','Review context, LOAs, responsibilities and supporting evidence with HR or management. Do not impose automatic sanctions or pay changes based solely on metrics or quiz results.']
  ],
  checklist:[
   ['Regular operational review','Check /health, customer issues, order and task queues, pending payout reviews, recruitment and service capacity.'],
   ['Before policy changes','Confirm approval, affected teams, current terms and operational impact. Review the entire document section and communicate relevant changes.'],
   ['Before a quiz wave','Check the team, draft answers, question wording, pass mark, deadline and privacy. Use /training results or /training averages afterward for authorized analysis.'],
   ['Before financial or security actions','Confirm authorization, target, evidence, expected outcome, backups and any necessary independent review. Never disclose credentials.'],
   ['After significant changes','Verify the change actually worked, check affected records and staff instructions, document follow-ups and preserve the audit trail.']
  ]
 }
};
function chapterText(role,section){
 const entries=CHAPTERS[role]?.[section];
 return entries?entries.map(([title,body])=>'**'+title+'**\n'+body).join('\n\n'):'';
}
module.exports={CHAPTERS,chapterText};
