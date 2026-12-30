import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const PIN='334f4f82d1c7525d29130ced9e6199e3633c0f61';
const SOURCE='https://github.com/Vivien83/hora-graph-core';
function run(cmd,args,cwd){
  const r=spawnSync(cmd,args,{cwd,encoding:'utf8',timeout:120000,maxBuffer:1024*1024});
  if(r.error||r.status!==0)throw new Error(cmd+' failed: '+(r.error?.message||r.stderr||r.status));
  return r.stdout.trim();
}
const args=process.argv.slice(2);
if(args.length!==1&&args.length!==2)throw new Error('usage: node scripts/hora-projection-build.mjs [verified upstream checkout] <local output directory>');
const defaultSource=fileURLToPath(new URL('../integrations/soul-upstream/hora-graph-core/',import.meta.url));
const upstream=realpathSync(args.length===1?defaultSource:args[0]);
const out=path.resolve(args[args.length-1]);
if(args.length===1){
  const root=fileURLToPath(new URL('../',import.meta.url));
  const staged=run('git',['ls-files','--stage','integrations/soul-upstream/hora-graph-core'],root);
  if(!staged.startsWith('160000 '+PIN+' 0\t'))throw new Error('HORA_OWNER_GITLINK_PIN_MISMATCH');
}
const rustc=process.env.SOUL_RUSTC||'rustc';
if(run('git',['rev-parse','HEAD'],upstream)!==PIN)throw new Error('HORA_SOURCE_PIN_MISMATCH');
if(run('git',['status','--porcelain','--untracked-files=all','--','src','Cargo.toml'],upstream))throw new Error('HORA_SOURCE_TREE_DIRTY');
mkdirSync(out,{recursive:true});
const rlib=path.join(out,'libhora_graph_core.rlib');
const binary=path.join(out,'soul-hora-projection');
const runner=fileURLToPath(new URL('./hora-projection-runner.rs',import.meta.url));
run(rustc,['--crate-name','hora_graph_core','--crate-type','rlib','--edition=2021','--cfg','feature="embedded"',path.join(upstream,'src/lib.rs'),'-o',rlib],upstream);
run(rustc,['--crate-name','soul_hora_projection','--edition=2021',runner,'--extern','hora_graph_core='+rlib,'-o',binary],out);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const receipt={contract:'soul.hora.projection/1',source:SOURCE,sourceRevision:PIN,sourceTree:run('git',['rev-parse','HEAD:src'],upstream),rustc:run(rustc,['--version'],out),binary,sha256:sha(readFileSync(binary)),runnerSha256:sha(readFileSync(runner)),sourceStatus:'VERIFIED_PIN_FOR_LOCAL_BUILD',runtimeState:'NOT_TESTED_BY_BUILD'};
writeFileSync(path.join(out,'build-receipt.json'),JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
