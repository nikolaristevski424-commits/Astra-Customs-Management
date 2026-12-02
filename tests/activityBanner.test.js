const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const activity=require('../commands/activity');
test('activity checks use original dedicated WebP banner and retain it when refreshed or closed',()=>{
 const bytes=fs.readFileSync(path.join(__dirname,'..','assets','banners','activity-check-banner.webp'));
 assert.equal(bytes.subarray(0,4).toString(),'RIFF');
 assert.equal(bytes.subarray(8,12).toString(),'WEBP');
 for(const status of ['active','completed']){
  const record={id:1,roleId:'123456789012345678',voterIds:['123456789012345679'],createdAt:Date.now(),status};
  const embed=activity.buildEmbed({brandName:'Astra Customs',bannerUrl:'https://example.com/default.png'},record,2).toJSON();
  assert.match(embed.image.url,/\/assets\/banners\/activity-check-banner\.webp$/);
  assert.equal(embed.fields.find(x=>x.name==='Participation').value,'50%');
  assert.equal(activity.buildRow(record).toJSON().components[0].disabled,status==='completed');
 }
});
