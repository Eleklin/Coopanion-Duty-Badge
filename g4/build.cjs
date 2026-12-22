// Run via stage1.cjs with host- prefix. All inputs and outputs are project-local.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),z=require('node:zlib');
const assert=require('node:assert/strict'),esbuild=require('../host/node_modules/esbuild');
const r2=process.argv.includes('--r2');
const root=path.resolve(__dirname,'..'),out=path.join(__dirname,r2?'generated-r2':'generated');
const app='resources/app/',cache=app+'build/core-modules.json',ui=app+'build/console/index.js';
const read=p=>fs.readFileSync(path.join(root,p));
const digest=(b)=>crypto.createHash('sha256').update(b).digest('hex');
const base=p=>read('g4/base/'+p);
const setup='Coopanion-Setup-0.2.30.exe';
const sha512='AxB4ESNhbd72G0HpnA5tPdVvfUkWu8EG1+3TQ+RZ3EdAmfJWBKSYoYN4/HJrALAe50LV1Ok6O2us76C9n9M6Xg==';
const bytes=read('artifacts/'+setup);
assert.equal(bytes.length,202771807);
assert.equal(crypto.createHash('sha512').update(bytes).digest('base64'),sha512);
assert(read('artifacts/latest.yml').toString().includes(`path: ${setup}\nsha512: ${sha512}`));
const seven=path.join(__dirname,'7z.exe');
function extract(file,args){
  require('child_process').execFileSync(seven,[...args,file,'-y','-bso0','-bsp0'],{cwd:__dirname});
}
extract('../artifacts/'+setup,['e','-ir!payload.7z','-ir!Uninstall Coopanion.exe']);
extract('payload.7z',['x','-obase']);
const hashes=new Map();
for(const line of base('coopanion-payload.sha256').toString('utf16le').slice(1).split('\r\n')){
  if(!line||line==='END')continue;
  const name=line.slice(65).replaceAll('\\','/');
  assert(!hashes.has(name)&&/^[\w.@+ /-]+$/.test(name)&&!name.split('/').includes('..'));
  hashes.set(name,line.slice(0,64));
}
assert.equal(hashes.size,5164);
// Skip even bundled paths with these names when examining an installation.
for(const [p,h] of hashes){
  if (/(^|\/)(data|extensions)(\/|$)/i.test(p)){hashes.delete(p);continue}
  assert.equal(digest(base(p)),h,p);
}
hashes.set('resources/elevate.exe',digest(base('resources/elevate.exe')));
hashes.set('Uninstall Coopanion.exe',digest(read('g4/Uninstall Coopanion.exe')));
assert(base(ui).equals(read('stock/build/console/index.js')));
const targetUI=read('host/build/console/index.js');
assert(!targetUI.equals(base(ui))&&targetUI.includes('hostEnable'));
const manifest=JSON.parse(read('artifacts/duty-v1-manifest.json'));
const pack=JSON.parse(base(cache)),patched=[];
const anchors=['Coopanion.exe','resources/app-update.yml',app+'package.json',app+'app/main.cjs',
  app+'app/core-host.cjs',app+'core/modules.mjs',app+'core/boot.ts',app+'core/companion.ts',
  app+'build/console/index.html',app+'node_modules/cortico-provider-coo/package.json'];
const checks=Object.fromEntries(anchors.map(p=>{assert(hashes.has(p),p);return [p,hashes.get(p)]}));
checks[ui]=digest(targetUI);
for(const [repo,info] of Object.entries(manifest)){
  for(const [file,h] of Object.entries(info.files)){
    const src=read('host/'+(repo==='cortico'?'vendor/cortico/':'')+file);
    assert.equal(digest(src),h.after,file);
    if(file.startsWith('console/'))continue;
    const key=(repo==='cortico'?'build/cortico/':'')+file;
    let text=src.toString();
    if(r2 && key==='core/duty.ts'){
      const next=read('market/compat-r2/duty.ts').toString();
      assert.equal(next,text.replace("record.version === '0.1.0'", "(record.version === '0.1.0' || record.version === '0.1.1' || record.version === '0.1.2')"));
      assert.notEqual(next,text);
      text=next;
    }
    const transform=s=>esbuild.transformSync(s,{loader:'ts',format:'esm',target:'node24',platform:'node',
      keepNames:true,sourcemap:'inline',sourcesContent:false,sourcefile:path.basename(key)}).code;
    if(h.before){
      assert.equal(hashes.get(app+key),h.before,key);
      assert.equal(transform(base(app+key).toString()),pack.sources[key],key+' compiler drift');
    }else assert.equal(pack.sources[key],undefined);
    if(key==='core/companion.ts'){
      assert(text.includes('const connectDuty = !cooLoaded'));
      text=text.replace('const connectDuty = !cooLoaded','const connectDuty = dutyPayloadReady(APP_ROOT) && (!cooLoaded')
        .replace('    ? await prepareDuty(extensions)', '    ) ? await prepareDuty(extensions)');
      text+='\n'+read('g4/gate.ts').toString().replace('__CHECKS__',JSON.stringify(checks));
    }
    pack.sources[key]=transform(text);
    patched.push(key);
  }
}
fs.mkdirSync(out,{recursive:true});
const targets=new Map([[ui,targetUI],[cache,Buffer.from(JSON.stringify(pack))]]);
for(const [i,b] of [...targets.values()].entries())fs.writeFileSync(path.join(out,i+'.gz'),z.gzipSync(b,{level:9}));
const rows=[...targets.keys(),...[...hashes.keys()].filter(p=>!targets.has(p)).sort()].map(p=>
  [hashes.get(p),targets.has(p)?digest(targets.get(p)):'-',p].join('\t'));
fs.writeFileSync(path.join(out,'manifest.tsv'),rows.join('\n')+'\n');
console.log('Official SHA-512 OK',sha512,'\nFingerprints:',rows.length,'\n',rows.slice(0,2),'\nCompiled modules:',patched);
