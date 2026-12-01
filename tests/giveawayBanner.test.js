const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const command=require('../commands/giveaway');
test('giveaway uses the supplied dedicated WebP banner for active and ended posts',()=>{
 const bytes=fs.readFileSync(path.join(__dirname,'..','assets','banners','giveaway-banner.webp'));
 assert.equal(bytes.subarray(0,4).toString(),'RIFF');
 assert.equal(bytes.subarray(8,12).toString(),'WEBP');
 for(const status of ['active','ended']){
  const e=command.buildEmbed({brandName:'Astra Customs',bannerUrl:'https://example.com/default.png'},{id:1,prize:'Example',winnerCount:1,entrantIds:[],winnerIds:[],status,hostedBy:'123456789012345678',endsAt:Date.now()+60000});
  assert.match(e.toJSON().image.url,/\/assets\/banners\/giveaway-banner\.webp$/);
 }
});
