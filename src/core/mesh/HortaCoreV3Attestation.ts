/** SARA attests its owner-authenticated ledger receipt. N01 does NOT verify
 * the remote owner pair's HMAC. Token is local, opaque and single-consumption. */
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
const HEADER='X-SARA-N01-Sandhi-Attestation',DOMAIN='soul.horta.sandhi.attestation/1\n',CAP='soul.event.deliver@1.0.0';
const OWNERS=new Set(['N02','N03','N04','N05','N06','N07','SARA','CCRO','JEV']);
const sha=(b:string|Buffer)=>createHash('sha256').update(b).digest('hex');
const hex=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const safe=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:@-]{1,128}$/.test(v);
const canonical=(v:Record<string,unknown>)=>JSON.stringify(v,Object.keys(v).sort());
const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:unknown,keys:string[])=>object(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const utf8=(raw:Buffer)=>new TextDecoder('utf-8',{fatal:true}).decode(raw);
function decode(s:unknown,limit=10924):Buffer {
 if(typeof s!=='string'||s.length>limit)throw Error('ATTESTATION_BOUND');
 const b=Buffer.from(s,'base64');if(b.toString('base64')!==s)throw Error('ATTESTATION_BASE64');return b;
}
type Context={message:Record<string,any>;requestBytes:Buffer;responseBytes:Buffer;headers:Headers};
export type VerifiedV3Reference={owner:string;logical_target:string;provider:'SARA';cycle_id:string;fruit_id:string;record_sha256:string;snapshot_sha256:string;
 identity_registration_sha256:string;operation_correlation_id:string;event_id:string;event_correlation_id:string;sara_durability_state:string;version_id:number;
 physical_mediator:string;transport_proof:{scheme:'SARA_N01_LEDGER_ATTESTATION_HMAC_SHA256';verified:true;request_body_sha256:string;
 response_body_sha256:string;receipt_mac_sha256:string;attestation_sha256:string;owner_body_sha256:string;owner_receipt_sha256:string;consumer_proof_sha256:string}};
const accepted=new WeakMap<object,{reference:VerifiedV3Reference;deadline:number}>();
export function consumeV3Attested(token:unknown):VerifiedV3Reference|null{
 if(!object(token))return null;const v=accepted.get(token);accepted.delete(token);
 return v&&performance.now()<v.deadline?structuredClone(v.reference):null;
}
export function configuredV3AttestationKey(host:string,v3Ready:boolean):string|null{
 if(process.env.SOUL_HORTACORE_V3_ATTESTATION_ENABLED!=='true')return null;
 const name='SOUL_SARA_N01_SANDHI_ATTESTATION_KEY',key=process.env[name]??'';
 if(host!=='127.0.0.1'||!v3Ready||Buffer.byteLength(key)<32||Buffer.byteLength(key)>256||
    Object.entries(process.env).some(([n,v])=>n!==name&&/KEY|TOKEN|SECRET/.test(n)&&v===key))throw Error('HORTA_ATTESTATION_REQUIRES_DISTINCT_KEY_AND_V3');
 return key;
}
export function verifyV3Attestation(ctx:Context,key:string,clock=Date.now):object|null{
 try{
  if(Buffer.byteLength(key)<32||Buffer.byteLength(key)>256||ctx.requestBytes.length>16384||ctx.responseBytes.length>16384)return null;
  const b64=ctx.headers.get(HEADER),sig=ctx.headers.get(HEADER+'-Hmac');
  if(!b64||!hex(sig)||b64.length>4096||!timingSafeEqual(Buffer.from(sig,'hex'),createHmac('sha256',key).update(DOMAIN+b64).digest()))return null;
  const raw=decode(b64,4096),text=utf8(raw),a=JSON.parse(text);
  const keys=['schema','issuer','audience','owner','target','capability','event_id','event_correlation_id','cycle_id','operation_correlation_id','request_sha256','response_sha256','owner_body_sha256','owner_receipt_sha256','consumer_proof_sha256','fruit_id','record_sha256','snapshot_sha256','identity_registration_sha256','version_id','status','durability_state','issued_at_ms','expires_at_ms'];
  if(!exact(a,keys)||canonical(a)!==text||a.schema!=='soul.horta.sandhi.attestation/1'||a.issuer!=='SARA'||a.audience!=='N01'||a.capability!==CAP||a.status!=='SANDHI_COMMIT')return null;
  const now=clock();if(!Number.isSafeInteger(a.issued_at_ms)||!Number.isSafeInteger(a.expires_at_ms)||a.expires_at_ms-a.issued_at_ms!==10000||a.issued_at_ms>now+1000||a.expires_at_ms<=now)return null;
  const message=ctx.message,outer=JSON.parse(utf8(ctx.requestBytes)),result=JSON.parse(utf8(ctx.responseBytes));
  const packet=outer.payload,owner=a.owner,target=a.target,corr=a.event_correlation_id;
  if(!OWNERS.has(owner)||target!==(owner==='CCRO'?'SARA':'CCRO')||!exact(outer,['source','gateway','capability','correlation_id','payload'])||
      outer.source!==owner||outer.gateway!=='N01'||outer.capability!==CAP||outer.correlation_id!==corr||
      !exact(packet,['origin','target','body_b64','originProof'])||packet.origin!==owner||packet.target!==target||!hex(packet.originProof))return null;
  const source=owner==='JEV'?'N07':['SARA','CCRO'].includes(owner)?'N01':owner;
  if(message.source!==source||message.target!=='N01'||message.kind!=='request'||message.capability!=='sara.origin.circulation@1.0.0'||message.correlationId!==corr||
      message.payload?.capability!==CAP||JSON.stringify(message.payload.packet)!==JSON.stringify(packet))return null;
  const inner=decode(packet.body_b64),p=JSON.parse(utf8(inner)),data=p.data;
  if(!exact(p,['origin','target','eventId','correlationId','type','data'])||p.origin!==owner||p.target!==target||p.type!=='soul.observation'||p.correlationId!==corr||p.eventId!==a.event_id||
      data?.kind!=='ccro.sandhi.observation@1.0.0'||data.cycle_id!==a.cycle_id||data.operation_correlation_id!==a.operation_correlation_id||
      ![corr,a.event_id,a.cycle_id,a.operation_correlation_id].every(safe))return null;
  if(!exact(result,['receipt_b64','consumerProof'])||!hex(result.consumerProof))return null;
  const ownerReceipt=decode(result.receipt_b64),r=JSON.parse(utf8(ownerReceipt)),f=r.sandhi;
  if(r.state!=='CONSUMED'||r.origin!==owner||r.consumer!==target||r.correlationId!==corr||r.eventId!==a.event_id||r.bodySha256!==sha(inner)||(target==='CCRO'&&r.ccro_validation!==true)||
      !object(f)||f.status!=='SANDHI_COMMIT'||f.appended!==true||f.local_record_complete!==true||f.owner_attested!==true||f.external_execution_verified!==false||f.canonical_promotion!==false||f.recovery_trace_verified!==false||
      f.identity_registration_status!=='LOCAL_IDENTITY_REGISTERED'||f.fruit_id!=='SANDHI-FRUIT:'+sha(JSON.stringify([owner.toLowerCase(),a.cycle_id]))||
      f.fruit_id!==a.fruit_id||f.version_id!==a.version_id||!Number.isSafeInteger(a.version_id)||a.version_id<=0||
      !['FILE_PERSISTED_NOT_RESTART_VERIFIED','PROCESS_LOCAL_NOT_DURABLE'].includes(a.durability_state)||f.durability_state!==a.durability_state||
      !['record_sha256','snapshot_sha256','identity_registration_sha256'].every(k=>hex(a[k])&&a[k]===f[k]))return null;
  const domainEvent=f.domain_event;
  if(domainEvent?.event_type!=='SANDHI_COMMIT'||domainEvent.origin!==owner||domainEvent.target!==target||domainEvent.cycle_id!==a.cycle_id||domainEvent.fruit_id!==a.fruit_id)return null;
  if(a.request_sha256!==sha(ctx.requestBytes)||a.response_sha256!==sha(ctx.responseBytes)||a.owner_body_sha256!==sha(inner)||a.owner_receipt_sha256!==sha(ownerReceipt)||a.consumer_proof_sha256!==sha(result.consumerProof))return null;
  const token=Object.freeze({});
  const reference:VerifiedV3Reference={owner,logical_target:target,provider:'SARA',cycle_id:a.cycle_id,fruit_id:a.fruit_id,record_sha256:a.record_sha256,snapshot_sha256:a.snapshot_sha256,
   identity_registration_sha256:a.identity_registration_sha256,operation_correlation_id:a.operation_correlation_id,event_id:a.event_id,event_correlation_id:corr,sara_durability_state:a.durability_state,version_id:a.version_id,physical_mediator:source,
   transport_proof:{scheme:'SARA_N01_LEDGER_ATTESTATION_HMAC_SHA256',verified:true,request_body_sha256:a.request_sha256,response_body_sha256:a.response_sha256,
   receipt_mac_sha256:sha(Buffer.from(sig,'hex')),attestation_sha256:sha(raw),owner_body_sha256:a.owner_body_sha256,owner_receipt_sha256:a.owner_receipt_sha256,consumer_proof_sha256:a.consumer_proof_sha256}};
  accepted.set(token,{reference,deadline:performance.now()+a.expires_at_ms-now});return token;
 }catch{return null;}
}
