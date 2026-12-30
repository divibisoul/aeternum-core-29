import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {N01CirculationReceiver,EVENT,CONTROL} from './FederatedCirculationReceiver';
const key='local-N02-to-N01-distinct-0000000000000';
const seen:any[]=[];
const make=(cap:string,i:number,factor=.5,bad=false,kind?:string)=>{
 const corr='c-'+i, origin='N02',target='N01';
 const p=cap===EVENT?{origin,target,eventId:'e-'+i,correlationId:corr,type:'soul.observation',data:{value:i,...(kind?{kind}:{})}}:{origin,target,commandId:'cmd-'+i,causationId:corr,command:'calm',processingRateFactor:factor,priority:.85};
 const body_b64=Buffer.from(JSON.stringify(p)).toString('base64');
 const originProof=bad?'0'.repeat(64):createHmac('sha256',key).update('soul.circulation/3\nN02\nN01\n'+cap+'\n'+corr+'\n'+body_b64).digest('hex');
 return {source:origin,target,kind:'request',capability:cap,correlationId:corr,timestamp:Date.now(),payload:{origin,target,body_b64,originProof}};
};
(async()=>{
 const owner=new N01CirculationReceiver('N01',key,Date.now,'N02',async data=>{seen.push(data);throw Error('unconfirmed fixture')});
 try{
  const call=async(m:ReturnType<typeof make>)=>JSON.parse(Buffer.from(String((await owner.receive(m)).receipt_b64),'base64').toString());
  const event=make(EVENT,1),result=await call(event);
  assert.equal(result.state,'CONSUMED');assert.equal(seen.length,1);
  assert.equal(seen[0].kind,'ccro.sandhi.observation@1.0.0');assert.equal(seen[0].operation_correlation_id,'c-1');
  assert.deepEqual(seen[0].phases.map((p:any)=>p.evidence.state),['INPUT_RECEIVED','VALIDATED_AND_ROUTED','EFFECT_APPLIED']);
  assert.equal(new Set(seen[0].phases.map((p:any)=>p.evidence.artifact_sha256)).size,3);
  await assert.rejects(owner.receive(event),/DUPLICATE/);
  await assert.rejects(owner.receive(make(EVENT,3,.5,true)),/AUTH_REQUIRED/);
  assert.equal((await call(make(CONTROL,4))).state,'APPLIED');assert.equal(seen.length,2);
  assert.equal((await call(make(CONTROL,5))).state,'NO_EFFECT');assert.equal(seen.length,2);
  await call(make(EVENT,6,.5,false,'ccro.sandhi.observation@1.0.0'));assert.equal(seen.length,2);
  console.log('PASS N01 actual subscriber/gate effect, no duplicate/no effect/Sandhi recursion; publisher failure does not repeat owner effect');
 }finally{owner.dispose()}
})().catch(e=>{console.error(e);process.exitCode=1});
