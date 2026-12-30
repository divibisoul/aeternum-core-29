import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
export const LOGICAL_ORIGIN_PATH='/mesh/origin/circulation';
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,fields)=>record(v)&&Object.keys(v).length===fields.length&&fields.every(f=>Object.hasOwn(v,f));
const id=v=>typeof v==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(v);
const targets=new Set(['N01','N02','N03','N04','N05','N06','N07','SARA','CCRO','JEV']);
const caps=new Set(['mesh.ping','soul.event.deliver@1.0.0','soul.vagus.regulate@1.0.0']);
const hash=b=>createHash('sha256').update(b).digest('hex');
const mac=(key,raw)=>createHmac('sha256',key).update(raw).digest('hex');
const signed=(key,raw,sig)=>typeof sig==='string'&&/^[a-f0-9]{64}$/.test(sig)&&timingSafeEqual(Buffer.from(mac(key,raw),'hex'),Buffer.from(sig,'hex'));
export function signLogicalReceipt(key,raw){return mac(key,Buffer.concat([Buffer.from('soul.logical.gateway/1/receipt\n'),raw]));}
export function createLogicalOriginGateway({keys,dispatch,clock=()=>Date.now()}){
 const seen=new Map();let active=0;
 return async(raw,sig)=>{
  const reject=(status,code,key,common={})=>({status,key,receipt:{...common,state:'REJECTED',code}});
  if(!Buffer.isBuffer(raw)||raw.length>16384)return reject(413,'CIRCULATION_PAYLOAD_BOUND');
  let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{return reject(422,'CIRCULATION_IDENTITY')}
  const key=record(r)&&typeof r.origin==='string'&&Object.hasOwn(keys,r.origin)?keys[r.origin]:null;
  if(typeof key!=='string'||Buffer.byteLength(key)<32||!signed(key,raw,sig))return reject(403,'CIRCULATION_AUTH_REQUIRED');
  const common={origin:r.origin,target:r.target,capability:r.capability,correlationId:r.correlation_id,requestSha256:hash(raw),gateway:'N01'};
  if(!exact(r,['origin','target','capability','correlation_id','issued_at_ms','id','payload'])||!['SARA','CCRO'].includes(r.origin)||!targets.has(r.target)||r.target===r.origin||!caps.has(r.capability)||!id(r.id)||!id(r.correlation_id)||!Number.isSafeInteger(r.issued_at_ms)||Math.abs(clock()-r.issued_at_ms)>30000||!record(r.payload))return reject(422,'CIRCULATION_IDENTITY',key,common);
  if(r.capability!=='mesh.ping'&&(!exact(r.payload,['origin','target','body_b64','originProof'])||r.payload.origin!==r.origin||r.payload.target!==r.target||typeof r.payload.body_b64!=='string'||r.payload.body_b64.length>10924||!(/^[a-f0-9]{64}$/.test(r.payload.originProof))))return reject(422,'CIRCULATION_IDENTITY',key,common);
  if(r.capability==='mesh.ping'&&!exact(r.payload,r.target==='JEV'?['request','response']:[]))return reject(422,'CIRCULATION_IDENTITY',key,common);
  const now=clock();for(const [k,v] of seen)if(now-v>=120000)seen.delete(k);
  const index=JSON.stringify([r.origin,r.id]);if(seen.has(index))return reject(409,'CIRCULATION_DUPLICATE',key,common);
  if(seen.size>=4096||active>=3)return reject(429,'CIRCULATION_CAPACITY',key,common);
  seen.set(index,now);active++;
  try{const payload=await dispatch(r);if(!record(payload))throw Error('CIRCULATION_OWNER_RECEIPT_TYPE_INVALID');if(Buffer.byteLength(JSON.stringify(payload))>65536)throw Error('CIRCULATION_OWNER_RECEIPT_BOUND');return {status:200,key,receipt:{...common,state:'RECEIPT_RECEIVED',payload}}}
  catch(e){const status=Number.isInteger(e?.status)&&e.status>=400&&e.status<500?e.status:502;const code=typeof e?.message==='string'&&/^[A-Z][A-Z0-9_]{1,95}$/.test(e.message)?e.message:'CIRCULATION_OWNER_REJECTED';return reject(status,code,key,common)}
  finally{active--}
 };
}
// The complete native envelope was authenticated by Mesh before this bounded projection.
// Preserve the exact typed guardrail receipt plus full-result digest; do not copy unrelated history.
export function projectJevGuardrail(full,corr,observedCorr){
 if(!record(full)||full.status!=='ok'||!record(full.metadata)||typeof full.metadata.jev_evidence_json!=='string'||Buffer.byteLength(full.metadata.jev_evidence_json)>8192)throw Error('JEV_OWNER_VALIDATION_INVALID');
 // N07 protocol.Result serializes correlation_id; accept the native version precisely.
 if(observedCorr!==corr||((full.correlation_id??full.correlationId)!==undefined&&(full.correlation_id??full.correlationId)!==corr))throw Error('JEV_OWNER_CORRELATION_INVALID');
 const proof=JSON.parse(full.metadata.jev_evidence_json);
 if(proof.valid!==true||proof.provider_executed!==false||proof.source_pin!=='6bc07cf18b0641ea92343d8c589cfb922108b802'||proof.policy_state!=='STRUCTURAL_ONLY_NO_ACTION_AUTHORIZED')throw Error('JEV_OWNER_VALIDATION_INVALID');
 return {status:'ok',correlationId:corr,metadata:{jev_evidence_json:full.metadata.jev_evidence_json,native_owner:'JEV',gateway:'N07'},nativeResultSha256:hash(Buffer.from(JSON.stringify(full))),nativeResultBytes:Buffer.byteLength(JSON.stringify(full)),scope:'BOUNDED_NATIVE_JEV_GUARDRAIL_PROOF'};
}
