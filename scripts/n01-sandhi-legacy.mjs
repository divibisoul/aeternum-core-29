/** The existing signed legacy SARA route is not the V3 per-origin protocol.
 * EventBus bridge preserves source identity; no route ownership transfer. */
export function createN01LegacySandhiRoute(requestSara){
 return async e=>{
  if(e.origin!=='N01'||e.target!=='CCRO'||e.data?.kind!=='ccro.sandhi.observation@1.0.0')throw Error('SANDHI_ORIGIN_OR_TARGET');
  const r=await requestSara('sara.vagus.publish',{vagus_version:'1.0',message_id:e.eventId,correlation_id:e.correlationId,source:'N01',target:'CCRODomainAdapter',priority:50,ttl:30000,type:'soul.event.observation@1.0.0',payload:e.data,provenance:{mechanism:'EVENT_BUS',logical_target:'CCRO'}},e.correlationId,{strictCorrelation:true,requireCorrelationEvidence:true,n01Circulation:true});
  const receipt=r.payload?.event_receipt;
  if(receipt?.eventId!==e.eventId||receipt?.consumer!=='CCRO'||receipt?.correlationId!==e.correlationId||receipt?.state!=='CONSUMED'||receipt?.ccro_validation!==true)throw Error('SANDHI_LEGACY_CONSUMPTION_UNCONFIRMED');
  const fruit=receipt.sandhi;
  if(fruit?.status!=='SANDHI_COMMIT'||fruit.local_record_complete!==true||typeof fruit.fruit_id!=='string')return {state:'UNCONFIRMED',detail:'SANDHI_LEGACY_RECEIPT_NOT_COMMITTED',evidence:receipt};
  return {state:'SANDHI_COMMIT',evidence:receipt};
 };
}
