// Official owner-supplied Chain of Command, December 5, 2026.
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
      "1565167883888234516"
    ],
    [
      "Assistant Head Executive",
      "1565167662252953600"
    ],
    [
      "Senior Executive",
      "1577347494222766204"
    ],
    [
      "Executive",
      "1577347609373315083"
    ],
    [
      "Junior Executive",
      "1577347660648685580"
    ],
    [
      "Trial Executive",
      "1577347710724608184"
    ]
  ],
  "management": [
    [
      "Management Team",
      "1577349836728959158"
    ],
    [
      "Head Manager",
      "1577344801316147220"
    ],
    [
      "Assistant Head Manager",
      "1577344862536339488"
    ],
    [
      "Senior Manager",
      "1555683709389111398"
    ],
    [
      "Manager",
      "1538963485667500144"
    ],
    [
      "Junior Manager",
      "1555683672651464715"
    ],
    [
      "Trial Manager",
      "1577344991368450099"
    ]
  ],
  "qualityControl": [
    [
      "Quality Control Team",
      "1497416896600080445"
    ],
    [
      "Senior Quality Controller",
      "1497417085507342387"
    ],
    [
      "Unknown role (as supplied)",
      "1577097121377554583"
    ],
    [
      "Junior Quality Controller",
      "1497417017848889375"
    ],
    [
      "Trial Quality Controller",
      "1562136063923851415"
    ]
  ],
  "supervisory": [
    [
      "Supervisory Team",
      "1497415634915561603"
    ],
    [
      "Head Supervisor",
      "1497415721301442660"
    ],
    [
      "Senior Supervisor",
      "1497415858031427715"
    ],
    [
      "Supervisor",
      "1577350441434615918"
    ],
    [
      "Junior Supervisor",
      "1497415787324112977"
    ],
    [
      "Trial Supervisor",
      "1497415910472945687"
    ]
  ],
  "designer": [
    [
      "Designer Team",
      "1566227474688381088"
    ],
    [
      "Senior Designer",
      "1497420135814791301"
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
      "Packages Department",
      "1555683022244683846"
    ],
    [
      "Head Packages Supervisor",
      "1555683296975921283"
    ],
    [
      "Packages Supervisor",
      "1555683236636663834"
    ],
    [
      "Trial Packages Supervisor",
      "1555683138833883238"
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
const ids=team=>COC[team].map(r=>r[1]);
const MANAGEMENT_PLUS=Object.freeze([...ids('management'),...ids('executive'),...ids('ownership')]);
const SUPERVISORY=Object.freeze(ids('supervisory'));
const has=(member,roles)=>roles.some(id=>member?.roles?.cache?.has?.(id)===true);
function canInfract(i){return !!i?.member&&(i.guild?.ownerId===i.user?.id&&!!i.user?.id||has(i.member,MANAGEMENT_PLUS));}
module.exports={COC,ids,MANAGEMENT_PLUS,SUPERVISORY,has,canInfract};
