import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
export const SARA_TASK_PATH='/mesh/sara/task';
const bound=64*1024, replayMs=120000, maxIdentities=4096;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const hash=b=>createHash('sha256').update(b).digest('hex');
const mac=(key,b)=>createHmac('sha256',key).update(b).digest('hex');
const signed=(key,b,s)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)&&timingSafeEqual(Buffer.from(mac(key,b),'hex'),Buffer.from(s,'hex'));
const result=(status,code)=>({status,receipt:{version:'1.0.0',state:'REJECTED',code}});
export function planSaraTask(r){
 const p=r.payload;
 if(r.target==='N01'&&r.capability==='clareira.ingest'&&exact(p,['data'])&&typeof p.data==='string'&&p.data.length>0&&p.data.length<=4096)
   return {wireTarget:'N01',capability:r.capability,payload:{packet:{id:r.task_id,data:p.data,informationalValue:1,criticality:0,packetType:'StateReport',sourceId:'SARA',destinationHint:'N01',timestamp:r.issued_at_ms,correlationId:r.correlation_id,metadata:{logical_origin:'SARA',mediator:'N01'}}}};
 if(r.target==='N03'&&r.capability==='audio.transform'&&exact(p,['data','mimeType','operation'])&&p.mimeType==='audio/wav'&&p.operation==='mono-pcm16'&&typeof p.data==='string'&&p.data.length<=32768&&/^[A-Za-z0-9+/]+={0,2}$/.test(p.data))
   return {wireTarget:'N03',capability:r.capability,payload:p};
 if(r.target==='N06'&&r.capability==='support.context'&&exact(p,['context'])&&typeof p.context==='string'&&p.context.length>0&&p.context.length<=4096)
   return {wireTarget:'N06',capability:r.capability,payload:p};
 if(r.target==='N07'&&r.capability==='mesh.supergpu.execute@1.0.0'&&exact(p,['values'])&&Array.isArray(p.values)&&p.values.length>0&&p.values.length<=64&&p.values.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))
   return {wireTarget:'N07',capability:r.capability,payload:{values:p.values,metadata:{operation:'square',device:'cpu-0',require_accelerator:false}}};
 if(r.target==='JEV'&&r.capability==='jev.guardrail.validate@1.0.0'&&exact(p,['request','response'])&&record(p.request)&&record(p.response))
   return {wireTarget:'N07',capability:r.capability,payload:p};
 throw new Error('SARA_TASK_POLICY_DENIED');
}
// Transport authentication alone is not operation evidence. Match a scoped native result.
function effectOf(r,p){
 if(r.target==='N01'&&p.accepted===true&&p.sourceId==='SARA'&&p.correlationId===r.correlation_id&&Number.isSafeInteger(p.queued)&&p.queued>0)return 'INGRESS_ACCEPTED_NOT_PROCESSED';
 if(r.target==='N03'&&p.transformed===true&&p.operation==='mono-pcm16'&&p.targetMimeType==='audio/wav'&&typeof p.data==='string'&&p.data!==r.payload.data&&Number.isSafeInteger(p.bytes)&&p.bytes>0&&Buffer.from(p.data,'base64').length===p.bytes)return 'PCM_TRANSFORMATION_RETURNED';
 if(r.target==='N06'&&p.nucleus==='N06'&&p.input?.context===r.payload.context)return 'CONTEXT_RECEIVED_NOT_PERSISTED';
 if(r.target==='N07'&&p.status==='ok'&&p.metadata?.backend==='cpu'&&Array.isArray(p.values)&&p.values.length===r.payload.values.length&&p.values.every((v,i)=>v===r.payload.values[i]**2))return 'CPU_SQUARING_RESULT_VERIFIED';
 if(r.target==='JEV'&&p.status==='ok'&&typeof p.metadata?.jev_evidence_json==='string'){
  const j=JSON.parse(p.metadata.jev_evidence_json);
  if(j.valid===true&&j.provider_executed===false&&j.policy_state==='STRUCTURAL_ONLY_NO_ACTION_AUTHORIZED'&&j.source_pin==='6bc07cf18b0641ea92343d8c589cfb922108b802')return 'JEV_STRUCTURAL_VALIDATION_NOT_PROVIDER_EXECUTION';
 }
 throw new Error('SARA_TASK_EFFECT_UNCONFIRMED');
}
export function createSaraOutboundGateway({key,dispatch,clock=Date.now}){
 if(typeof key!=='string'||Buffer.byteLength(key)<32)throw new Error('SARA_TASK_KEY_REQUIRED');
 const seen=new Map();let active=0;
 return async(raw,signature)=>{
  if(!Buffer.isBuffer(raw)||raw.length>bound)return result(413,'SARA_TASK_INPUT_BOUND');
  if(!signed(key,raw,signature))return result(403,'SARA_TASK_AUTH_REQUIRED');
  let r,plan;
  try{
   r=JSON.parse(raw.toString('utf8'));
   if(!exact(r,['version','origin','target','capability','task_id','correlation_id','issued_at_ms','payload'])||r.version!=='1.0.0'||r.origin!=='SARA'||!id(r.task_id)||!id(r.correlation_id)||!Number.isSafeInteger(r.issued_at_ms)||Math.abs(clock()-r.issued_at_ms)>30000)throw new Error('SARA_TASK_CONTRACT_INVALID');
   plan=planSaraTask(r);
  }catch(e){return result(422,e.message==='SARA_TASK_POLICY_DENIED'?e.message:'SARA_TASK_CONTRACT_INVALID');}
  for(const [k,v] of seen)if(!v.active&&clock()-v.at>=replayMs)seen.delete(k);
  if(seen.has(r.task_id)||[...seen.values()].some(x=>x.correlation===r.correlation_id))return result(409,'SARA_TASK_ALREADY_ADMITTED');
  if(seen.size>=maxIdentities||active>=3)return result(429,'SARA_TASK_BOUNDED_CAPACITY');
  const entry={at:clock(),active:true,correlation:r.correlation_id};seen.set(r.task_id,entry);active++;
  const common={version:'1.0.0',origin:'SARA',mediator:'N01',target:r.target,wire_source:'N01',wire_target:plan.wireTarget,capability:r.capability,task_id:r.task_id,correlation_id:r.correlation_id,request_sha256:hash(raw),scope:plan.wireTarget==='N01'?'LOCAL_N01_INGRESS':'AUTHENTICATED_MEDIATED_MESH',durability:'PROCESS_LOCAL'};
  try {
   const out=await dispatch(plan,r);
   if(!record(out)||!id(out.responseId)||!record(out.payload)||Buffer.byteLength(JSON.stringify(out.payload))>bound)throw new Error('SARA_TASK_RECEIPT_INVALID');
   return {status:200,receipt:{...common,state:'RECEIPT_VERIFIED',response_id:out.responseId,effect:effectOf(r,out.payload),result:out.payload}};
  }catch{return {status:502,receipt:{...common,state:'UNCONFIRMED',code:'SARA_TASK_DISPATCH_UNCONFIRMED'}};}
  finally{entry.active=false;entry.at=clock();active--;}
 };
}
export function signSaraReceipt(key,body){return mac(key,body);}
export async function readSaraTaskBody(req){
 const chunks=[];let length=0;
 for await(const c of req){length+=c.length;if(length>bound)throw new Error('SARA_TASK_INPUT_BOUND');chunks.push(c);}
 return Buffer.concat(chunks);
}
