// Run after npm run build. Fail on missing dependencies or any failed assertion.
import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const mode=process.argv[2];
if(!['canvas','browser'].includes(mode)) throw Error('Usage: node scripts/capture-evidence.mjs canvas|browser [new-output-directory]');
const out=resolve(process.argv[3] || `docs/evidence/stage-06/replay-${mode}`);
if(existsSync(out))throw Error('Refusing to overwrite existing evidence: '+out+'; choose a new directory');
mkdirSync(out,{recursive:true});
function run(cmd,args,env){
  const res=spawnSync(cmd,args,{stdio:'inherit',env:{...process.env,...env}});
  if(res.error)throw res.error;
  if(res.status!==0)throw Error(`${args.join(' ')} exited ${res.status ?? res.signal}`);
}
if(mode==='canvas'){
  run(process.execPath,['artwork/00b/canvas_smoke_stage06.mjs'],{CIV_STAGE06_ROADS_OUT:resolve(out,'roads')});
  run(process.execPath,['artwork/00b/canvas_smoke_stage03.mjs'],{CIV_STAGE03_OUT:resolve(out,'donkey')});
  run(process.execPath,['artwork/00b/canvas_smoke_stage04.mjs'],{CIV_STAGE04_OUT:resolve(out,'orders')});
}else{
  if(!existsSync('packages/web/dist/index.html'))throw Error('Run npm run build first');
  const python=process.env.PYTHON || 'python3';
  run(python,['artwork/00b/browser_smoke_stage01.py'],{CIV_STAGE01_BROWSER_OUT:resolve(out,'roads')});
  run(python,['artwork/00b/browser_smoke_stage02.py'],{CIV_STAGE02_BROWSER_OUT:resolve(out,'road-interaction')});
  run(python,['artwork/00b/browser_smoke_stage03.py'],{CIV_STAGE03_BROWSER_OUT:resolve(out,'pointer')});
}
console.log('Evidence commands completed: '+out+' (human visual review still required)');
