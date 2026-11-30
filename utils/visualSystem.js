const {ContainerBuilder,TextDisplayBuilder,SeparatorBuilder,MediaGalleryBuilder,MessageFlags}=require('discord.js');
const {withFooter}=require('./footerBranding');
const fs=require('fs'),path=require('path');

// One recognizable visual language across public panels, customer orders,
// private tickets, and read-only command responses.
const COLORS=Object.freeze({
  primary:0x6178dc,blue:0x4682d8,teal:0x28a88e,
  purple:0x8862d8,amber:0xe3a74a,red:0xde6571,
  muted:0x68788f
});
function safe(value,max=1400){
  return String(value??'Not provided').replace(/@everyone|@here/gi,'[mention]').slice(0,max);
}
function brand(cfg){return safe(cfg?.brandName||'Astra Customs',64);}
function heading(cfg,subtitle){
  return '-# '+brand(cfg)+'\n## '+safe(subtitle,180);
}
function accent(cfg,preferred){
  if(typeof preferred==='number'&&Number.isInteger(preferred)&&preferred>=0&&preferred<=0xffffff)return preferred;
  const candidate=String(cfg?.accentColor||'').replace(/^#/,'');
  return /^[0-9a-f]{6}$/i.test(candidate)?parseInt(candidate,16):COLORS.primary;
}
const TEXT_BUDGET=3400;
function fitText(value,max){
  const text=String(value??'').replace(/@everyone|@here/gi,'[mention]');
  if(text.length<=max)return text;
  const marker='\n… More content omitted. Narrow your selection.';
  return max>marker.length?text.slice(0,max-marker.length)+marker:text.slice(0,max);
}
function textBlock(container,content){
  if(content)container.addTextDisplayComponents(new TextDisplayBuilder().setContent(safe(content,3900)));
}
function makeCard(cfg,{title,subtitle='',intro='',details=[],accentColor=null,rows=[],note='',ephemeral=false,bannerKey='auto'}={}){
  const box=new ContainerBuilder().setAccentColor(accent(cfg,accentColor));
  const headerImage=bannerUrl(bannerKeyFor(title,bannerKey));
  if(headerImage)box.addMediaGalleryComponents(
    new MediaGalleryBuilder().addItems([{media:{url:headerImage}}]));
  const header=heading(cfg,title)+(subtitle?'\n-# '+safe(subtitle,280):'');
  textBlock(box,header);
  const footer=note?fitText(note,Math.min(650,Math.floor(TEXT_BUDGET/4))):'';
  let remaining=TEXT_BUDGET-header.length-footer.length;
  const blocks=[...(intro?[intro]:[]),...details.slice(0,4)].filter(Boolean);
  for(let index=0;index<blocks.length;index++){
    if(remaining<=0)break;
    const later=blocks.slice(index+1).reduce((sum,item)=>sum+Math.min(String(item).length,180),0);
    const capacity=Math.max(0,remaining-later);
    const value=fitText(blocks[index],capacity);
    if(index===0||index===(intro?1:0))box.addSeparatorComponents(new SeparatorBuilder().setDivider(index===0));
    textBlock(box,value);remaining-=value.length;
  }
  if(footer){box.addSeparatorComponents(new SeparatorBuilder());textBlock(box,footer);}
  for(const row of rows.slice(0,2))box.addActionRowComponents(row);
  const result=withFooter({
    flags:MessageFlags.IsComponentsV2|(ephemeral?MessageFlags.Ephemeral:0),
    components:[box],allowedMentions:{parse:[]}
  },cfg);
  if(headerImage?.startsWith('attachment://')){const name=headerImage.slice(13);result.files=[{attachment:path.join(__dirname,'..','assets','banners',name),name}];}
  return result;
}

// Stable, publicly served brand artwork. Using HTTPS URLs (rather than
// attachment:// references) keeps embeds working on replies, edits and DMs.
const ASSET_ROOT='https://raw.githubusercontent.com/nikolaristevski424-commits/Astra-Customs-Management/main/assets/banners/';
const BANNER_KEYS=Object.freeze(['default','dashboard','order','guidelines','tickets',
  'status','applications','prices','portfolio','marketplace','promotion','infraction','bundle','designer-review','suggestion']);
function bannerKeyFor(title='',explicit='auto'){
  if(explicit===null || explicit===false)return null;
  if(explicit!=='auto')return BANNER_KEYS.includes(explicit)?explicit:'default';
  const t=String(title).toLowerCase();
  if(/order|commission|tax|payment|payout|earning|pricing|quote|credit|package|bundle/.test(t))return 'order';
  if(/ticket|support|report/.test(t))return 'tickets';
  if(/designer|portfolio|creative|quality|qc/.test(t))return 'portfolio';
  if(/moderator|infraction|discipline|warning|staff guide/.test(t))return 'infraction';
  if(/handbook|guideline|policy/.test(t))return 'guidelines';
  if(/application|recruit|career/.test(t))return 'applications';
  if(/service status|availability/.test(t))return 'status';
  if(/advertis|promo|partnership/.test(t))return 'promotion';
  return 'default';
}
function bannerUrl(key){
 if(!key)return null;
 const fallback={bundle:'marketplace','designer-review':'portfolio',suggestion:'dashboard'};
 if(fallback[key]){
  const override=process.env[key.toUpperCase().replace(/-/g,'_')+'_BANNER_URL'];
  if(/^https:\/\//i.test(override||''))return override;
  const name=key+'-banner.webp';
  if(fs.existsSync(path.join(__dirname,'..','assets','banners',name)))return 'attachment://'+name;
  return ASSET_ROOT+fallback[key]+'-banner.png';
 }
 return ASSET_ROOT+key+'-banner.png';
}

const ORDER_STATES=Object.freeze({
  'Not Paid':{icon:'◯',label:'Awaiting payment',color:COLORS.muted},
  Paid:{icon:'✓',label:'Payment recorded',color:COLORS.teal},
  'In Progress':{icon:'◆',label:'In production',color:COLORS.blue},
  Completed:{icon:'✓',label:'Ready for delivery',color:COLORS.purple},
  Delivered:{icon:'✓',label:'Delivered',color:COLORS.teal},
  Cancelled:{icon:'×',label:'Cancelled',color:COLORS.red},
  Void:{icon:'×',label:'Voided',color:COLORS.red}
});
module.exports={TEXT_BUDGET,fitText,COLORS,ORDER_STATES,safe,brand,heading,accent,makeCard,bannerUrl,bannerKeyFor};
