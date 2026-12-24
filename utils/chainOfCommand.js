// Official owner-supplied Chain of Command, December 24, 2026.
// Role IDs are authoritative. Do not infer financial permissions from rank.
const COC={
  "ownership": [
    [
      "Ownership Team",
      "1538963559986372719"
    ],
    [
      "Founder",
      "1566940786170405065"
    ],
    [
      "Owner",
      "1516789574905368636"
    ],
    [
      "Co-Owner",
      "1507954469499961417"
    ]
  ],
  "executive": [
    [
      "Executive Team",
      "1565167431666769970"
    ],
    [
      "Head Executive",
      "1583157564076458125"
    ],
    [
      "Senior Executive",
      "1565167662252953600"
    ],
    [
      "Executive",
      "1583157769475981453"
    ],
    [
      "Junior Executive",
      "1583158054013374604"
    ],
    [
      "Trial Executive",
      "1583158134757924965"
    ]
  ],
  "management": [
    [
      "Management Team",
      "1577349836728959158"
    ],
    [
      "Head Manager",
      "1555683709389111398"
    ],
    [
      "Senior Manager",
      "1583158337900388382"
    ],
    [
      "Manager",
      "1583158551260692590"
    ],
    [
      "Junior Manager",
      "1583158659545043004"
    ],
    [
      "Trial Manager",
      "1583158727282925722"
    ]
  ],
  "qualityControl": [
    [
      "Quality Control Team",
      "1585680390826233970"
    ],
    [
      "Senior Quality Controller",
      "1583160262846840852"
    ],
    [
      "Quality Controller",
      "1497416896600080445"
    ],
    [
      "Junior Quality Controller",
      "1585690459068436612"
    ],
    [
      "Trial Quality Controller",
      "1583160544972767243"
    ]
  ],
  "supervisory": [
    [
      "Supervisory Team",
      "1497415634915561603"
    ],
    [
      "Head Supervisor",
      "1584910908734578861"
    ],
    [
      "Senior Supervisor",
      "1584911076284305488"
    ],
    [
      "Supervisor",
      "1577350441434615918"
    ],
    [
      "Junior Supervisor",
      "1584911579798052934"
    ],
    [
      "Trial Supervisor",
      "1584911646214725813"
    ]
  ],
  "designer": [
    [
      "Design Team",
      "1566227474688381088"
    ],
    [
      "Senior Designer",
      "1585527571985076264"
    ],
    [
      "Designer",
      "1497420194807808174"
    ],
    [
      "Junior Designer",
      "1497420310599700560"
    ],
    [
      "Trial Designer",
      "1497420258900709426"
    ]
  ],
  "packages": [
    [
      "Packaging Team",
      "1555683022244683846"
    ],
    [
      "Head Packaging Supervisor",
      "1584909834484973700"
    ],
    [
      "Packaging Supervisor",
      "1584909936624926851"
    ],
    [
      "Trial Packaging Supervisor",
      "1584910141847904358"
    ]
  ],
  "partnership": [
    [
      "Partnership Team",
      "1565689738906574940"
    ],
    [
      "Partnership Directors",
      "1565690301115404390"
    ]
  ]
};
// Only deleted IDs with a clear same-rank successor are translated. Active IDs
// (including reused IDs) retain their exact meaning; unknown extra roles are untouched.
const ROLE_REPLACEMENTS=Object.freeze({
  "1565167883888234516": "1583157564076458125",
  "1577347494222766204": "1565167662252953600",
  "1577347609373315083": "1583157769475981453",
  "1577347660648685580": "1583158054013374604",
  "1577347710724608184": "1583158134757924965",
  "1577344801316147220": "1555683709389111398",
  "1538963485667500144": "1583158551260692590",
  "1555683672651464715": "1583158659545043004",
  "1577344991368450099": "1583158727282925722",
  "1497417085507342387": "1583160262846840852",
  "1497417017848889375": "1585690459068436612",
  "1562136063923851415": "1583160544972767243",
  "1497415721301442660": "1584910908734578861",
  "1497415858031427715": "1584911076284305488",
  "1497415787324112977": "1584911579798052934",
  "1497415910472945687": "1584911646214725813",
  "1497420135814791301": "1585527571985076264",
  "1555683296975921283": "1584909834484973700",
  "1555683236636663834": "1584909936624926851",
  "1555683138833883238": "1584910141847904358",
  "1497420088456777859": "1566227474688381088"
});
const RETIRED_WITHOUT_REPLACEMENT=Object.freeze(["1577344862536339488", "1577097121377554583"]);
function replacementFor(id){return Object.hasOwn(ROLE_REPLACEMENTS,id)?ROLE_REPLACEMENTS[id]:null;}
function normalizeRoleId(id){return RETIRED_WITHOUT_REPLACEMENT.includes(id)?null:replacementFor(id)||id;}
function normalizeRoleIds(value){
 const list=Array.isArray(value)?value:value?[value]:[];
 return [...new Set(list.map(normalizeRoleId).filter(Boolean))];
}
function normalizeCommissionRates(rates){
 const result={};
 // A current ID explicitly configured by ownership wins over any legacy entry.
 for(const [id,rate] of Object.entries(rates||{})){
  const target=normalizeRoleId(id);if(target&&target!==id&&!Object.hasOwn(rates,target))result[target]=rate;
 }
 for(const [id,rate] of Object.entries(rates||{}))if(normalizeRoleId(id)===id)result[id]=rate;
 return result;
}
const ids=team=>COC[team].map(r=>r[1]);
const MANAGEMENT_PLUS=Object.freeze([...ids('management'),...ids('executive'),...ids('ownership')]);
const SUPERVISORY=Object.freeze(ids('supervisory'));
const has=(member,roles)=>roles.some(id=>member?.roles?.cache?.has?.(id)===true);
function canInfract(i){return !!i?.member&&(i.guild?.ownerId===i.user?.id&&!!i.user?.id||has(i.member,MANAGEMENT_PLUS));}
module.exports={COC,ids,MANAGEMENT_PLUS,SUPERVISORY,has,canInfract,ROLE_REPLACEMENTS,RETIRED_WITHOUT_REPLACEMENT,replacementFor,normalizeRoleId,normalizeRoleIds,normalizeCommissionRates};
