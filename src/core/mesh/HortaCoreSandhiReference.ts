import {createHash} from 'node:crypto';
import {hortaCore,type HortaCore} from '../hortaCore';
import {consumeV3Attested} from './HortaCoreV3Attestation';
const PREFIX='identity.sandhi.reference.';
const LIMIT=128;
const hex=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_.:@-]{1,128}$/.test(s);
const sha=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail=(reason:string)=>({state:'LACUNA' as const,reason});
type Proof={scheme:string;verified:boolean;request_body_sha256:string;response_body_sha256:string;receipt_mac_sha256:string};
type ReferenceInput={
 owner:string;logical_target:string;provider:string;cycle_id:string;fruit_id:string;record_sha256:string;snapshot_sha256:string;
 identity_registration_sha256:string;operation_correlation_id:string;event_id:string;event_correlation_id:string;
 sara_durability_state:string;transport_proof:Proof;
};
type Reference=ReferenceInput&{
 schema:string;storage_scope:string;durable:false;partner_state:'LACUNA';circulation_scope:'CIRCULATION_ONLY';
 link_sha256:string;participant_roles:{send:string;receive:string;return:string;mediator?:string;ingress_source?:string};attestation_scope?:string;version_id?:number;
};
/** Process-local index only. SARA owns facts, CCRO evaluates them.
 * The internal signed route is the trusted writer; no control or new pulse. */
export class HortaCoreSandhiReference{
 constructor(private readonly state:HortaCore=hortaCore){}
 record(ref:ReferenceInput){
  if(!ref||ref.owner!=='N01'||ref.logical_target!=='CCRO'||ref.provider!=='SARA'||
   ![ref.cycle_id,ref.operation_correlation_id,ref.event_id,ref.event_correlation_id].every(id)||
   ref.fruit_id!=='SANDHI-FRUIT:'+sha(['n01',ref.cycle_id])||
   ![ref.record_sha256,ref.snapshot_sha256,ref.identity_registration_sha256].every(hex)||
   !['FILE_PERSISTED_NOT_RESTART_VERIFIED','PROCESS_LOCAL_NOT_DURABLE'].includes(ref.sara_durability_state)||
   ref.transport_proof?.scheme!=='N01_SARA_LEGACY_HMAC_SHA256'||ref.transport_proof.verified!==true||
   ![ref.transport_proof.request_body_sha256,ref.transport_proof.response_body_sha256,ref.transport_proof.receipt_mac_sha256].every(hex))return fail('INVALID_REFERENCE');
  const key=PREFIX+ref.fruit_id;
  if(this.state.has(key)){
   const old=this.read(ref.fruit_id);
   if(!old||old.owner!==ref.owner||old.operation_correlation_id!==ref.operation_correlation_id||
    old.record_sha256!==ref.record_sha256||old.snapshot_sha256!==ref.snapshot_sha256||
    old.identity_registration_sha256!==ref.identity_registration_sha256)return fail('REFERENCE_IDENTITY_CONFLICT');
   return {state:'LOCAL_REFERENCE_ALREADY_RECORDED' as const,reference:old};
  }
  if(this.state.keys().filter(k=>k.startsWith(PREFIX)).length>=LIMIT)return fail('REFERENCE_CAPACITY');
  const body=Object.freeze({schema:'soul.horta.sandhi.reference/1',owner:ref.owner,logical_target:ref.logical_target,provider:ref.provider,
   cycle_id:ref.cycle_id,fruit_id:ref.fruit_id,record_sha256:ref.record_sha256,snapshot_sha256:ref.snapshot_sha256,
   identity_registration_sha256:ref.identity_registration_sha256,operation_correlation_id:ref.operation_correlation_id,
   event_id:ref.event_id,event_correlation_id:ref.event_correlation_id,sara_durability_state:ref.sara_durability_state,
   transport_proof:Object.freeze({scheme:ref.transport_proof.scheme,verified:true,request_body_sha256:ref.transport_proof.request_body_sha256,
    response_body_sha256:ref.transport_proof.response_body_sha256,receipt_mac_sha256:ref.transport_proof.receipt_mac_sha256}),
   participant_roles:Object.freeze({send:'N01',receive:'CCRO_VIA_SARA',return:'SARA_SIGNED_RECEIPT_TO_N01'}),
   storage_scope:'PROCESS_LOCAL_N01_HORTACORE_REFERENCE_ONLY',durable:false as const,partner_state:'LACUNA' as const,circulation_scope:'CIRCULATION_ONLY' as const});
  this.state.set(key,Object.freeze({...body,link_sha256:sha(body)}));
  const stored=this.read(ref.fruit_id);
  return stored?{state:'LOCAL_REFERENCE_RECORDED' as const,reference:stored}:fail('REFERENCE_READBACK_UNCONFIRMED');
 }
 recordV3Attested(token:unknown){
  const ref=consumeV3Attested(token);
  if(!ref)return fail('SARA_ATTESTATION_UNCONFIRMED');
  const key=PREFIX+ref.fruit_id;
  if(this.state.has(key)){
   const old=this.read(ref.fruit_id);
   if(!old||old.schema!=='soul.horta.sandhi.reference/2'||old.owner!==ref.owner||old.logical_target!==ref.logical_target||
     old.operation_correlation_id!==ref.operation_correlation_id||old.record_sha256!==ref.record_sha256||
     old.snapshot_sha256!==ref.snapshot_sha256||old.identity_registration_sha256!==ref.identity_registration_sha256||
     old.version_id!==ref.version_id)return fail('REFERENCE_IDENTITY_CONFLICT');
   return {state:'LOCAL_REFERENCE_ALREADY_RECORDED' as const,reference:old};
  }
  if(this.state.keys().filter(k=>k.startsWith(PREFIX)).length>=LIMIT)return fail('REFERENCE_CAPACITY');
  const {physical_mediator,...value}=ref;
  const body=Object.freeze({schema:'soul.horta.sandhi.reference/2',...value,
   transport_proof:Object.freeze(value.transport_proof),attestation_scope:'SARA_ATTESTED_OWNER_AUTH_NOT_N01_INDEPENDENT',
   participant_roles:Object.freeze({send:ref.owner,mediator:physical_mediator==='N01'||physical_mediator===ref.owner?'N01':physical_mediator+'_VIA_N01',ingress_source:physical_mediator,receive:ref.logical_target+'_VIA_SARA',return:'SARA_ATTESTATION_TO_N01'}),
   storage_scope:'PROCESS_LOCAL_N01_HORTACORE_REFERENCE_ONLY',durable:false as const,partner_state:'LACUNA' as const,circulation_scope:'CIRCULATION_ONLY' as const});
  this.state.set(key,Object.freeze({...body,link_sha256:sha(body)}));
  const stored=this.read(ref.fruit_id);return stored?{state:'LOCAL_REFERENCE_RECORDED' as const,reference:stored}:fail('REFERENCE_READBACK_UNCONFIRMED');
 }
 read(fruitId:string):Reference|null{
  if(typeof fruitId!=='string'||!/^SANDHI-FRUIT:[a-f0-9]{64}$/.test(fruitId))return null;
  const stored=this.state.get<Reference>(PREFIX+fruitId);
  try{
   if(!stored||stored.fruit_id!==fruitId)return null;
   const {link_sha256,...body}=stored;
   return hex(link_sha256)&&sha(body)===link_sha256?structuredClone(stored):null;
  }catch{return null;}
 }
}
