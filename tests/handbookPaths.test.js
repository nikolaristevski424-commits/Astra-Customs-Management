const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const handbook=require('../commands/handbook');
test('every command printed in a role handbook exists with its exact slash-subcommand path',()=>{
  const dir=path.join(__dirname,'..','commands');
  const entries=fs.readdirSync(dir).filter(name=>name.endsWith('.js'));
  const definitions=[];
  for(const filename of entries){
    const module=require(path.join(dir,filename));
    if(module?.data?.toJSON)definitions.push(module.data.toJSON());
  }
  const supported=handbook.availablePaths(definitions);
  for(const [rank,guide] of Object.entries(handbook.GUIDE)){
    const missing=guide.commands.filter(cmd=>!supported.has(cmd));
    assert.deepEqual(missing,[],rank+' handbook contains a nonexistent command path');
  }
});
