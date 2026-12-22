// Exercise the compiled guard in isolation without starting any Coopanion process.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=path.join(__dirname,process.argv.includes('--r2')?'generated-r2':'generated');
const [ui,cache]=[0,1].map(n=>require('node:zlib').gunzipSync(fs.readFileSync(path.join(dir,n+'.gz'))));
const s=JSON.parse(cache).sources['core/companion.ts'];
const fn=s.slice(s.indexOf('function dutyPayloadReady(')).split('\n}')[0]+'\n}';
const root=path.join(__dirname,'base'),app=path.join(root,'resources/app');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
let state='ACTIVE '+digest(cache),update=false,drift='';
const read=f=>{
  const p=path.relative(root,f).replaceAll('\\','/');
  if(p===drift)return Buffer.from('updated');
  if(p==='.duty-0230/state')return state;
  if(p==='resources/app/build/core-modules.json')return cache;
  if(p==='resources/app/build/console/index.js')return ui;
  return fs.readFileSync(f);
};
const ready=Function('join','dutyRead','dutyExists','dutyHash','__name',fn+';return dutyPayloadReady')(
  path.join,read,()=>update,crypto.createHash,x=>x);
assert(ready(app));
update=true;assert(!ready(app));update=false;
for(drift of ['Coopanion.exe','resources/app/package.json','resources/app/build/core-modules.json','resources/app/build/console/index.js'])assert(!ready(app));
drift='';
for(state of ['PREPARE','APPLY','RESTORE','DONE',''])assert(!ready(app));
console.log('PASS compiled guard: active, updater, image/version/cache/UI drift, incomplete states');
