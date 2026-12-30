import {createHash} from 'node:crypto';
const KIND='ccro.sandhi.observation@1.0.0';
const EVENT='soul.event.deliver@1.0.0';
const CONTROL='soul.vagus.regulate@1.0.0';
type RecordValue=Record<string,unknown>;
export type SandhiPublisher=(observation:RecordValue)=>Promise<unknown>;
const sha=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** Owner effects only. No payload export, no global execution assertion. */
export function makeN01SandhiObservation(cap:string,origin:string,correlation:string,input:RecordValue,receipt:RecordValue):RecordValue|null{
 const event=cap===EVENT;
 if((!event&&cap!==CONTROL)||(event&&receipt.state!=='CONSUMED')||(!event&&(receipt.state!=='APPLIED'||receipt.before===receipt.after)))return null;
 if(event&&(input.data as RecordValue)?.kind===KIND)return null;
 const id=String(event?input.eventId:input.commandId);
 const cycle_id='n01-'+sha([origin,cap,correlation,id]).slice(0,48);
 const phases=[
  {phase:'BEGINNING',outcome:'OBSERVED',evidence:{artifact_sha256:sha({phase:'BEGINNING',origin,correlation,input}),scope:'N01 authenticated ingress payload record',state:'INPUT_RECEIVED',measure:{owner:'N01',operation:cap,id}}},
  {phase:'MIDDLE',outcome:'OBSERVED',evidence:{artifact_sha256:sha({phase:'MIDDLE',origin,correlation,id,cap,admission:'VALIDATED'}),scope:'N01 authenticated validated admission and owner dispatch',state:'VALIDATED_AND_ROUTED',measure:{owner:'N01',origin,capability:cap}}},
  {phase:'END',outcome:'OBSERVED',evidence:{artifact_sha256:sha({phase:'END',receipt}),scope:'N01 process-local native subscriber or Vagus admission effect',state:'EFFECT_APPLIED',measure:event?{state:receipt.state,consumer:receipt.consumer,data_sha256:receipt.dataSha256}:{state:receipt.state,effect:receipt.effect,before:receipt.before,after:receipt.after}}}
 ];
 return {kind:KIND,cycle_id,next_cycle_id:cycle_id+'-next',prior_fruit_id:null,operation:cap,operation_correlation_id:correlation,fruit_poles:{structuring:event?'Authenticated event admission contract':'Authenticated scoped Vagus admission contract',manifesting:event?'Local EventBus subscriber consumed observation':'Local observation admission limit changed'},phases};
}
