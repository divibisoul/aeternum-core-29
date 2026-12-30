import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import type { HortaCore } from '../hortaCore.ts';

export const HORA_PROJECTION_CONTRACT = 'soul.hora.projection/1';
export const HORA_SOURCE_REVISION = '334f4f82d1c7525d29130ced9e6199e3633c0f61';
const MAX_RECORDS = 150;
const MAX_BYTES = 1024 * 1024;
type Query = { query: string; allowedKeys: string[]; scopeId: string; limit: number; fieldSelectors?: Record<string,string[]> };
type RecordRef = {key: string; sequence: number; timestamp: number; valueHash: string; sourceFingerprint: string; projectionMode: 'OBSERVED_CURRENT_TEXT' | 'OBSERVED_CURRENT_SELECTED_FIELDS'; fields: string[]; text: string};
type Exclusion = {key: string; reason: string; lastObservedSequence?: number; lastObservedTimestamp?: number};
type Hit = Omit<RecordRef,'text'> & {score: number};
type Receipt = {
  contract: string; sourceRevision: string; authority: 'N01.HortaCore'; scopeId: string;
  state: 'EXECUTED_LOCAL_PROJECTION' | 'BLOCKED'; durable: false; authorityTransferred: false;
  stateMutated: false; queryHash: string; sourceSnapshotHash: string; relationFingerprint: string;
  hits: Hit[]; exclusions: Exclusion[]; unrankedKeys: string[]; reason?: string;
};

const hash=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const hex=(s:string)=>Buffer.from(s,'utf8').toString('hex');
const FIELD_PATH = /^(?:[A-Za-z0-9_-]+\.){0,3}[A-Za-z0-9_-]+$/;
const reserved = new Set(['__proto__','prototype','constructor']);
function plain(value:unknown):value is Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const proto=Object.getPrototypeOf(value);
  return proto===Object.prototype||proto===null;
}
function selectedValue(value:unknown, field:string):unknown{
  let current=value;
  for(const segment of field.split('.')){
    if(!plain(current))return undefined;
    const descriptor=Object.getOwnPropertyDescriptor(current,segment);
    if(!descriptor||!('value' in descriptor))return undefined;
    current=descriptor.value;
  }
  return current;
}
function selectedText(value:unknown, fields:string[]):string|undefined{
  if(fields.length===0)return typeof value==='string'?value:undefined;
  const terms:string[]=[];
  for(const field of fields){
    const item=selectedValue(value,field);
    if(typeof item==='string'||typeof item==='boolean'||(typeof item==='number'&&Number.isFinite(item))){
      terms.push(field+': '+String(item));
    }else{return undefined;}
  }
  return terms.join(' | ');
}


// Server-side capability adapter. The caller must be an authorized N01
// consumer that has already resolved allowed keys within its own scope.
// This method never grants authorization or exposes a public Mesh route.
export function queryHortaHoraProjection(state: HortaCore, request: Query): Receipt {
  if(typeof request.scopeId!=='string'||!request.scopeId.trim()||request.scopeId.length>128||
    typeof request.query!=='string'||!request.query.trim()||Buffer.byteLength(request.query)>512||
    !Array.isArray(request.allowedKeys)||request.allowedKeys.length>MAX_RECORDS||
    request.allowedKeys.some(k=>typeof k!=='string'||!k.trim()||k.length>512)||
    new Set(request.allowedKeys).size!==request.allowedKeys.length||
    !Number.isInteger(request.limit)||request.limit<1||request.limit>50) throw new Error('HORA_PROJECTION_REQUEST_INVALID');
  const receipt:Receipt={contract:HORA_PROJECTION_CONTRACT,sourceRevision:HORA_SOURCE_REVISION,
    authority:'N01.HortaCore',scopeId:request.scopeId,state:'BLOCKED',durable:false,authorityTransferred:false,
    stateMutated:false,queryHash:hash(request.query),sourceSnapshotHash:'',relationFingerprint:'',hits:[],exclusions:[],unrankedKeys:[]};
  const records:RecordRef[]=[];
  const permitted=new Set(request.allowedKeys);
  const selectors=new Map<string,string[]>();
  if(request.fieldSelectors!==undefined){
    if(!plain(request.fieldSelectors))throw new Error('HORA_FIELD_SELECTION_INVALID');
    for(const key of Object.keys(request.fieldSelectors)){
      const descriptor=Object.getOwnPropertyDescriptor(request.fieldSelectors,key);
      if(!permitted.has(key)||!descriptor||!('value' in descriptor))throw new Error('HORA_FIELD_SELECTION_INVALID');
      const fields=descriptor.value;
      if(!Array.isArray(fields)||fields.length===0||fields.length>12||
        fields.some(f=>typeof f!=='string'||f.length>128||!FIELD_PATH.test(f)||f.split('.').some((segment:string)=>reserved.has(segment)))||
        new Set(fields).size!==fields.length)throw new Error('HORA_FIELD_SELECTION_INVALID');
      selectors.set(key,[...fields].sort());
    }
  }
  const latest=new Map<string,ReturnType<HortaCore['getChangeLog']>[number]>();
  for(const change of state.getChangeLog()) if(permitted.has(change.key)) latest.set(change.key,change);
  for(const key of [...request.allowedKeys].sort()){
    const change=latest.get(key);
    if(!state.has(key)){
      // A previous retained observation is not proof of present availability,
      // nor is a missing present value proof it never existed.
      receipt.exclusions.push({key,reason:'NO_CURRENT_VALUE',...(change?{lastObservedSequence:change.sequence,lastObservedTimestamp:change.timestamp}:{})});
      continue;
    }
    const fields=selectors.get(key)??[];
    if(!change){receipt.exclusions.push({key,reason:'NO_PROVENANCE_IN_WINDOW'});continue;}
    const text=selectedText(state.get(key),fields);
    const indexedVersion=selectedText(change.newValue,fields);
    if(typeof text!=='string'||typeof indexedVersion!=='string'||text!==indexedVersion||
      !text.trim()||Buffer.byteLength(text)>4096){receipt.exclusions.push({key,reason:'NON_ELIGIBLE_OR_UNMATCHED_VALUE'});continue;}
    const valueHash=hash(text);
    const projectionMode=fields.length?'OBSERVED_CURRENT_SELECTED_FIELDS':'OBSERVED_CURRENT_TEXT';
    // Structured objects in HortaCore may be mutable references; this is
    // the observed projection at query-time, not a historical content seal.
    const sourceFingerprint=hash(JSON.stringify([key,change.sequence,change.timestamp,projectionMode,fields,valueHash]));
    records.push({key,sequence:change.sequence,timestamp:change.timestamp,valueHash,sourceFingerprint,projectionMode,fields,text});
  }
  receipt.sourceSnapshotHash=hash(JSON.stringify(records.map(r=>r.sourceFingerprint)));
  receipt.relationFingerprint=hash(JSON.stringify([HORA_PROJECTION_CONTRACT,request.scopeId,
    receipt.queryHash,receipt.sourceSnapshotHash,[...request.allowedKeys].sort(),[...selectors.entries()].sort(([a],[b])=>a.localeCompare(b)),request.limit,receipt.exclusions]));
  receipt.unrankedKeys=records.map(r=>r.key);
  // A live value may have fallen out of the retained provenance window.
  // That is a bounded evidence gap, not proof of forgetting/non-existence.
  if(records.length===0){receipt.reason='NO_ELIGIBLE_RECORDS';return receipt;}
  const path=process.env.N01_HORA_BINARY;
  const expected=process.env.N01_HORA_BINARY_SHA256;
  if(!path||!expected||!/^[a-f0-9]{64}$/.test(expected)){
    receipt.reason='HORA_BINARY_OR_DIGEST_UNCONFIGURED';return receipt;
  }
  try {
    const binary=realpathSync(path);
    const stat=statSync(binary);
    if(!stat.isFile()||stat.size>64*1024*1024||hash(readFileSync(binary))!==expected) {
      receipt.reason='HORA_BINARY_DIGEST_MISMATCH';return receipt;
    }
    const input='SOUL_HORA/1\t'+request.limit+'\t'+hex(request.query)+'\n'+records.map((r,i)=>i+'\t'+hex(r.text)).join('\n')+'\n';
    if(Buffer.byteLength(input)>MAX_BYTES){receipt.reason='HORA_BOUNDED_INPUT_EXCEEDED';return receipt;}
    // Explicit local executable, no shell and no inherited connector credentials.
    const result=spawnSync(binary,[],{input,encoding:'utf8',timeout:5000,maxBuffer:128*1024,env:{LANG:'C.UTF-8'}});
    if(result.error||result.status!==0){receipt.reason='HORA_LOCAL_RUNNER_FAILED';return receipt;}
    const lines=result.stdout.trimEnd().split('\n');
    if(lines.shift()!=='SOUL_HORA/1'||lines.length>request.limit){receipt.reason='HORA_INVALID_RECEIPT';return receipt;}
    const hits:Hit[]=[];const seen=new Set<number>();
    for(const line of lines){
      const parts=line.split('\t');
      const idx=Number(parts[0]);const score=Number(parts[1]);
      if(parts.length!==2||!/^\d+$/.test(parts[0])||!parts[1].trim()||!Number.isInteger(idx)||!records[idx]||seen.has(idx)||!Number.isFinite(score)){
        receipt.reason='HORA_UNVERIFIED_RESULT_IDENTITY';return receipt;
      }
      seen.add(idx);
      const {text:_,...ref}=records[idx];hits.push({...ref,score});
    }
    receipt.hits=hits;
    receipt.unrankedKeys=records.filter((_,i)=>!seen.has(i)).map(r=>r.key);
    receipt.state='EXECUTED_LOCAL_PROJECTION';
    return receipt;
  } catch {
    receipt.reason='HORA_LOCAL_ADAPTER_UNAVAILABLE';return receipt;
  }
}
