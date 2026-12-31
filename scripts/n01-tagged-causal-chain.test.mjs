import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHmac} from 'node:crypto';
import {N01CirculationReceiver,EVENT} from '../src/core/mesh/FederatedCirculationReceiver.ts';
import {validateCausalObservation,deriveCausalObservation} from '../src/core/mesh/FederatedCausalChain.ts';
const tag='soul_causal_chain_v1';
const root=(eventId,origin,now)=>({schema:'soul.causal-chain/1',root_event_id:eventId,root_origin:origin,issued_at_ms:now,path:[origin],hop:0,remaining_hops:8,parent_event_id:null});
test('signed N01 owner observations reject a renewed ID at the same root and a visited owner',async()=>{
 const now=Date.now(),receivers=new Map();
 for(const o of ['N02','N03','N07'])receivers.set(o,{key:'causal-fixture-'+o+'-xxxxxxxxxxxxxxxxxxxxxxxx',owner:null});
 for(const [o,r] of receivers)r.owner=new N01CirculationReceiver('N01',r.key,()=>now,o);
 const send=async(origin,eventId,chain)=>{
   const r=receivers.get(origin),corr='causal-'+eventId;
   const payload={origin,target:'N01',eventId,correlationId:corr,type:'soul.observation',data:chain?{[tag]:chain,value:1}:{value:1}};
   const b64=Buffer.from(JSON.stringify(payload)).toString('base64');
   const mac=(part,value)=>createHmac('sha256',r.key).update('soul.circulation/3'+part+'\n'+origin+'\nN01\n'+EVENT+'\n'+corr+'\n'+value).digest('hex');
   const response=await r.owner.receive({source:origin,target:'N01',kind:'request',capability:EVENT,correlationId:corr,timestamp:Date.now(),payload:{origin,target:'N01',body_b64:b64,originProof:mac('',b64)}});
   assert.equal(response.consumerProof,mac('/receipt',response.receipt_b64));return JSON.parse(Buffer.from(response.receipt_b64,'base64').toString());
 };
 try {
  const first=root('root-n01-chain','N02',now);
  assert.equal((await send('N02',first.root_event_id,first)).state,'CONSUMED');
  const newMessage={...first,path:['N02','N03'],hop:1,remaining_hops:7,parent_event_id:first.root_event_id};
  await assert.rejects(send('N03','new-independent-wire-id',newMessage),/CAUSAL_CHAIN_ROOT_DUPLICATE/);
  const back={...root('root-loop-n01','N01',now),path:['N01','N07'],hop:1,remaining_hops:7,parent_event_id:'root-loop-n01'};
  await assert.rejects(send('N07','new-id-on-return',back),/CAUSAL_CHAIN_REVISIT/);
  await assert.rejects(send('N02','expired-id',root('expired-id','N02',now-30001)),/CAUSAL_CHAIN_EXPIRED/);
  assert.equal((await send('N03','legacy-no-tag',null)).state,'CONSUMED');
  assert.equal((await send('N03','new-root-other',root('new-root-other','N03',now))).state,'CONSUMED');
  console.log(JSON.stringify({scope:'ACTUAL_N01_TAGGED_CAUSAL_ADMISSION',signedRootConsumed:true,renewedIdDuplicateRootRejected:true,visitedReturnRejected:true,expiredRejected:true,legacyPreserved:true,independentRootConsumed:true,globalDistributedProof:false,persisted:false}));
 }finally{for(const r of receivers.values())r.owner.dispose()}
});
test('derive uses the declared prior root, rejects back-route, and maintains fixed budget',()=>{
 const now=Date.now(),p=root('root-derive','N02',now);
 assert.ok(validateCausalObservation({[tag]:p},'root-derive','N02','N01',now));
 const child=deriveCausalObservation(p,'root-derive','N01','N07',now);
 assert.deepEqual(child.path,['N02','N01']);assert.equal(child.parent_event_id,'root-derive');assert.equal(child.remaining_hops,7);
 assert.throws(()=>deriveCausalObservation(p,'root-derive','N01','N02',now),/CAUSAL_CHAIN_REVISIT/);
 assert.throws(()=>validateCausalObservation({[tag]:{...child,remaining_hops:99}},'child-new','N01','N07',now),/CAUSAL_CHAIN_BUDGET/);
});
