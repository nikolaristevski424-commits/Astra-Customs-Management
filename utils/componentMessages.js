const {MessageFlags,ContainerBuilder}=require('discord.js');
const {withFooter,footerUrl}=require('./footerBranding');
const {bannerUrl,bannerKeyFor}=require('./visualSystem');
const V2=MessageFlags.IsComponentsV2;
const raw=x=>x?.toJSON?.()||x;
const text=content=>({type:10,content});
const media=url=>({type:12,items:[{media:{url}}]});
const separator=()=>({type:14,divider:true,spacing:1});
const safeMedia=url=>typeof url==='string'&&/^(https:\/\/|attachment:\/\/)/i.test(url);
// Converted embed content was previously inert. Keep sponsor text from introducing
// unintended mass notifications when it becomes a text-display component.
const safeText=v=>String(v||'').replace(/@(everyone|here)\b/gi,'@\u200b$1').replace(/<@([!&]?\d+)>/g,'<@\u200b$1>');
// A caller may restore an exact, server-generated user mention in a specific
// embed field. Never unescape arbitrary text or accept a raw ID from free text.
function fieldValue(field,options){
 const value=String(field.value||'');
 const trusted=options.trustedFieldMentions;
 if(trusted&&Object.hasOwn(trusted,field.name)&&trusted[field.name]===value&&/^<@&?\d{17,20}>(?:, <@&?\d{17,20}>)*$/.test(value))return value;
 return safeText(value);
}
function count(list){return list.reduce((n,x)=>n+1+(x.components?count(x.components):0)+(x.accessory?1:0),0);}
function textSize(list){return list.reduce((n,x)=>n+(x.type===10?x.content.length:0)+(x.components?textSize(x.components):0),0);}
function isV2(payload){return (Number(payload?.flags||0)&V2)!==0;}
function asV2(payload,cfg={},options={}){
 if(!payload||typeof payload!=='object'||!payload.embeds?.length||payload.poll||payload.stickers?.length)return payload;
 const classic=withFooter(payload,cfg), embeds=classic.embeds.map(raw), children=[];
 const main=embeds.find(e=>e.title||e.description||e.fields?.length);
 const foot=footerUrl(cfg);
 const explicitHeader=embeds.find(e=>!e.title&&!e.description&&!e.fields?.length&&safeMedia(e.image?.url)&&e.image.url!==foot);
 const header=explicitHeader?.image.url||(main?.image?.url?.includes('/assets/banners/')?main.image.url:bannerUrl(bannerKeyFor(main?.title||'')));
 if(safeMedia(header))children.push(media(header));
 if(payload.content)children.push(text(String(payload.content)));
 for(const e of embeds){
  if(e.image?.url===foot||e===explicitHeader)continue;
  const heading=[e.author?.name?'-# '+safeText(e.author.name):'',e.title?'## '+safeText(e.title):'',safeText(e.description)].filter(Boolean).join('\n');
  if(heading){
   if(safeMedia(e.thumbnail?.url))children.push({type:9,components:[text(heading)],accessory:{type:11,media:{url:e.thumbnail.url}}});
   else children.push(text(heading));
  }
  if(e.fields?.length){
   children.push(separator());
   children.push(text(e.fields.map(f=>'**'+safeText(f.name)+'**\n'+fieldValue(f,options)).join('\n\n')));
  }
  if(safeMedia(e.image?.url)&&e.image.url!==header)children.push(media(e.image.url));
  if(e.url&&safeMedia(e.url))children.push(text(safeText(e.url)));
  const ts=Date.parse(e.timestamp||'');
  const meta=[safeText(e.footer?.text),Number.isFinite(ts)?'<t:'+Math.floor(ts/1000)+':f>':''].filter(Boolean).join(' · ');
  if(meta)children.push(text('-# '+meta));
 }
 if(safeMedia(foot))children.push(media(foot));
 const rows=(payload.components||[]).map(raw);
 // Never discard existing controls or truncate records to fit a new layout.
 if(rows.some(r=>r.type!==1)||!children.length)return classic;
 const container={type:17,accent_color:main?.color??0x6178dc,components:children};
 const components=[container,...rows];
 if(count(components)>40||textSize(components)>3800){
  if(options.alreadyV2)throw Error('Components V2 message exceeds safe display budget; existing message preserved.');
  return classic;
 }
 const {content,embeds:ignored,components:old,flags,ephemeral,...rest}=payload;
 return {...rest,flags:(Number(flags||0)|V2|(ephemeral?MessageFlags.Ephemeral:0)),components:[new ContainerBuilder(container),...rows],allowedMentions:payload.allowedMentions||{parse:[]}};
}
// Existing classic messages may safely be converted only when their edit flow
// has been migrated as well. Explicitly clear legacy fields on conversion.
function editV2(payload,message,cfg={},options={}){
 const result=asV2(payload,cfg,{...options,alreadyV2:message?.flags?.has?.(V2)});
 if(!isV2(result))return result;
 const flags=Number(message?.flags?.bitfield||0);
 return {...result,flags:flags|V2,content:null,embeds:[],allowedMentions:{parse:[]}};
}
module.exports={asV2,editV2,isV2,textSize,count};
