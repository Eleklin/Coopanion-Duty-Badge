const fs=require('fs'),p=require('path'),cp=require('child_process');
const csc=p.join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const suffix=process.argv.includes('--r2')?'-r2':'';
for(const qa of [false,true]){
  const out=(qa?'DutyTest':'../artifacts/DutyPatch')+suffix+'.exe';
  cp.execFileSync(csc,['/nologo','/platform:x64','/optimize+','/codepage:65001','/win32manifest:asInvoker.manifest',
    ...['manifest.tsv,manifest','0.gz,0.gz','1.gz,1.gz'].map(x=>`/resource:generated${suffix}/${x}`),
    '/out:'+out,...qa?['/define:QA']:[],'Installer.cs'],{cwd:__dirname,stdio:'inherit'});
  console.log(out,require('crypto').createHash('sha256').update(fs.readFileSync(p.join(__dirname,out))).digest('hex'));
}
