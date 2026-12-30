import test from 'node:test';
import assert from 'node:assert/strict';
import { hortaCore } from '../hortaCore';
import { storeRgoStageInHortaCore, createRgoHortaCoreReceipt } from './RgoHortaCore';

function stage(suffix:string) {
  return {stage:'ARA',scale:'MICRO',finding_id:'finding-'+suffix,cycle_id:'cycle',
    parent_stage:'RGO',parent_hash:'sha256:p',input_hash:'sha256:p',
    output_hash:'sha256:o',status:'EXECUTED',data:{nested:{value:1}, arr:[1,2]},
    correlation_id:'corr',source:'N07'};
}
test('retained RGO stage is independent of caller nested mutation',()=>{
  const s=stage('mutation'),r=storeRgoStageInHortaCore(s);
  s.data.nested.value=99; s.data.arr.push(3);
  assert.deepEqual(hortaCore.get<any>(r.key).data,{nested:{value:1},arr:[1,2]});
});
test('read and observer reference cannot edit retained stage snapshot',()=>{
  const s=stage('reader'),r=storeRgoStageInHortaCore(s),v=hortaCore.get<any>(r.key);
  assert.throws(()=>{v.data.nested.value=77;},TypeError);
  assert.throws(()=>{v.data.arr.push(77);},TypeError);
  assert.equal(hortaCore.get<any>(r.key).data.nested.value,1);
});
test('identical replay is idempotent while conflicting content under same identity is rejected',()=>{
  const s=stage('replay'),r=storeRgoStageInHortaCore(s);
  const reordered={...s,data:{arr:[1,2],nested:{value:1}}};
  assert.deepEqual(storeRgoStageInHortaCore(reordered),r);
  const changed={...s,data:{nested:{value:2},arr:[1,2]}};
  assert.throws(()=>storeRgoStageInHortaCore(changed),/RGO_HORTA_IDENTITY_CONFLICT/);
  assert.deepEqual(hortaCore.get<any>(r.key).data,s.data);
  assert.equal(hortaCore.getChangeLog().filter(e=>e.key===r.key).length,1);
});
test('non-wire data is rejected without state mutation',()=>{
  const s=stage('nonwire');
  (s.data as any).bad=Infinity;
  assert.throws(()=>storeRgoStageInHortaCore(s),/RGO_HORTA_JSON_INVALID/);
  assert.equal(hortaCore.keys().some(k=>k.includes('finding-nonwire')),false);
});
test('retained state with an evicted or tampered receipt cannot fabricate replay success',()=>{
  const s=stage('window'),r=storeRgoStageInHortaCore(s);
  for(let i=0;i<2001;i++) hortaCore.set('window.probe',i);
  assert.throws(()=>storeRgoStageInHortaCore(s),/RGO_HORTA_RECEIPT_UNCONFIRMED/);
  assert.equal(hortaCore.has(r.key),true);
});
test('receipt truth remains process-local after idempotent storage',()=>{
  const r=storeRgoStageInHortaCore(stage('receipt'));
  const receipt=createRgoHortaCoreReceipt(r);
  assert.equal(receipt.persisted,false); assert.equal(receipt.durable,false);
  assert.equal(receipt.storedInMemory,true); assert.equal(receipt.storage_authority,'N01.HortaCore');
});

test('local Mesh traffic hooks and RGO storage retain distinct but correlated fruits', async()=>{
  const {HortaCoreMeshBridge}=await import('../mesh/HortaCoreMeshBridge');
  const {createSoulMeshMessage}=await import('../mesh/SoulMeshProtocol');
  const bridge=new HortaCoreMeshBridge(hortaCore);
  const payload=stage('mesh-horta');
  const request=createSoulMeshMessage({source:'N07',target:'N01',kind:'request',capability:'rgo.hortacore.store',payload,correlationId:'mesh-horta-corr'});
  bridge.onReceive(request);
  const stored=storeRgoStageInHortaCore({...payload,correlation_id:request.correlationId});
  const response=createSoulMeshMessage({source:'N01',target:'N07',kind:'response',capability:request.capability,
    correlationId:request.correlationId,payload:createRgoHortaCoreReceipt(stored)});
  const pulse=bridge.beforeSend(response);bridge.afterSend(response,pulse);
  const relation=hortaCore.getRelationCycle('N07','N01',request.correlationId);
  assert.equal(relation.fruit.state,'RECIPROCAL_COMPLETED');
  assert.equal(relation.fruit.scope,'CIRCULATION_ONLY');
  assert.equal(response.payload.persisted,false);
  assert.equal(hortaCore.get<any>(stored.key).correlation_id,request.correlationId);
  assert.equal(hortaCore.get<any>(stored.key).output_hash,stored.output_hash);
});
test('legacy mutable identical state is not silently promoted to immutable replay',()=>{
  const s=stage('legacy-mutable');
  const key=['rgo','trinity',s.finding_id,s.cycle_id,s.stage,s.output_hash].join('.');
  hortaCore.set(key,s);
  assert.throws(()=>storeRgoStageInHortaCore(s),/RGO_HORTA_RECEIPT_UNCONFIRMED/);
  assert.equal(hortaCore.get(key),s);
});
test('reentrant overwrite by generic observer cannot yield a verified receipt',()=>{
  const s=stage('reentrant-overwrite');
  const key=['rgo','trinity',s.finding_id,s.cycle_id,s.stage,s.output_hash].join('.');
  let unsub=()=>{};
  unsub=hortaCore.observe(key,()=>{unsub();hortaCore.set(key,{external:true});});
  assert.throws(()=>storeRgoStageInHortaCore(s),/RGO_HORTA_RECEIPT_UNCONFIRMED/);
  // No automatic rollback of somebody else's intervening write.
  assert.deepEqual(hortaCore.get(key),{external:true});
});
