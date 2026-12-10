// Accept the existing bare or named cookie format without logging credentials.
function normalize(value){
 let s=String(value||'').trim();
 if(s.length>=2&&((s[0]==='"'&&s.at(-1)==='"')||(s[0]==="'"&&s.at(-1)==="'")))s=s.slice(1,-1).trim();
 s=s.replace(/^\.ROBLOSECURITY\s*=\s*/i,'').trim();
 if(s.length>=2&&((s[0]==='"'&&s.at(-1)==='"')||(s[0]==="'"&&s.at(-1)==="'")))s=s.slice(1,-1);
 // Reject pasted full header lists, whitespace, placeholders and header injection.
 if(!s||/[\s;\x00-\x1f\x7f"']/.test(s)||/^\.ROBLOSECURITY=/i.test(s))return null;
 return s;
}
module.exports={normalize};
