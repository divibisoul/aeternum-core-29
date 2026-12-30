import {createHash} from 'node:crypto';
import {readVerifiedN01Receipt} from './sara-federation.mjs';
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const safe=value=>typeof value==='string'&&/^[A-Za-z0-9_.:@-]{1,128}$/.test(value);
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const gap=reason=>({state:'LACUNA',reason});
/** Existing signed legacy SARA route; no route ownership transfer. */
export function createN01LegacySandhiRoute(requestSara,linkConfirmed){
 return async e=>{
  if(e.origin!=='N01'||e.target!=='CCRO'||e.data?.kind!=='ccro.sandhi.observation@1.0.0')throw Error('SANDHI_ORIGIN_OR_TARGET');
  const r=await requestSara('sara.vagus.publish',{vagus_version:'1.0',message_id:e.eventId,correlation_id:e.correlationId,source:'N01',target:'CCRODomainAdapter',priority:50,ttl:30000,type:'soul.event.observation@1.0.0',payload:e.data,provenance:{mechanism:'EVENT_BUS',logical_target:'CCRO'}},e.correlationId,{strictCorrelation:true,requireCorrelationEvidence:true,n01Circulation:true});
  const receipt=r.payload?.event_receipt;
  if(receipt?.eventId!==e.eventId||receipt?.consumer!=='CCRO'||receipt?.correlationId!==e.correlationId||receipt?.state!=='CONSUMED'||receipt?.ccro_validation!==true)throw Error('SANDHI_LEGACY_CONSUMPTION_UNCONFIRMED');
  const fruit=receipt.sandhi;
  if(fruit?.status!=='SANDHI_COMMIT'||fruit.local_record_complete!==true||typeof fruit.fruit_id!=='string')return {state:'UNCONFIRMED',detail:'SANDHI_LEGACY_RECEIPT_NOT_COMMITTED',evidence:receipt,identityLink:gap('FRUIT_UNCONFIRMED')};
  let identityLink=gap('IDENTITY_REGISTRATION_UNCONFIRMED');
  const proof=readVerifiedN01Receipt(r);
  if(proof&&r.provider==='SARA'&&r.correlationId===e.correlationId&&
   [e.eventId,e.correlationId,e.data.cycle_id,e.data.operation_correlation_id].every(safe)&&
   fruit.owner_attested===true&&fruit.external_execution_verified===false&&fruit.canonical_promotion===false&&
   fruit.fruit_id==='SANDHI-FRUIT:'+sha(['n01',e.data.cycle_id])&&fruit.identity_registration_status==='LOCAL_IDENTITY_REGISTERED'&&
   [fruit.record_sha256,fruit.snapshot_sha256,fruit.identity_registration_sha256].every(hash)&&
   ['FILE_PERSISTED_NOT_RESTART_VERIFIED','PROCESS_LOCAL_NOT_DURABLE'].includes(fruit.durability_state)&&typeof linkConfirmed==='function'){
    try{identityLink=linkConfirmed({owner:'N01',logical_target:'CCRO',provider:'SARA',cycle_id:e.data.cycle_id,fruit_id:fruit.fruit_id,
      record_sha256:fruit.record_sha256,snapshot_sha256:fruit.snapshot_sha256,identity_registration_sha256:fruit.identity_registration_sha256,
      operation_correlation_id:e.data.operation_correlation_id,event_id:e.eventId,event_correlation_id:e.correlationId,
      sara_durability_state:fruit.durability_state,transport_proof:proof});}
    catch{identityLink=gap('LOCAL_REFERENCE_UNCONFIRMED');}
  }
  return {state:'SANDHI_COMMIT',evidence:receipt,identityLink};
 };
}
