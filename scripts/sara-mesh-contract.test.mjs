import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaraMeshRelay} from './sara-mesh-contract.mjs';
const secret='0123456789abcdef0123456789abcdef';
const original={id:'op1',correlationId:'signed-corr',source:'N06',target:'N01',kind:'request',capability:'sara.cycle@1.0.0',payload:{input:'local',cycle_id:'cycle-independent'}};
test('versioned relay preserves SARA authority and accepts independent cycle identity',async()=>{
 let seen;
 const r=createSaraMeshRelay({call:async(c,p,cor,o)=>{seen={c,p,cor,o};return {provider:'SARA',correlationId:cor,correlationVerified:true,payload:{cycle_id:p.cycle_id}}}});
 const x=await r(original,secret);
 assert.equal(x.owner,'SARA');assert.equal(x.gateway,'N01');assert.equal(x.upstreamCorrelationVerified,true);
 assert.equal(seen.c,'sara.cycle');assert.equal(seen.cor,'signed-corr');assert.equal(x.payload.cycle_id,'cycle-independent');
 await assert.rejects(r(original,secret),/EFFECT_ID_ALREADY_OBSERVED/);
});
test('uncertain dispatch is never replayed; signed correlation cannot be overwritten',async()=>{
 let count=0;
 const r=createSaraMeshRelay({call:async()=>{count++;throw new Error('timeout')}});
 await assert.rejects(r(original,secret),/timeout/);
 await assert.rejects(r(original,secret),/EFFECT_ID_ALREADY_OBSERVED/);assert.equal(count,1);
 await assert.rejects(r({...original,id:'op2',payload:{...original.payload,correlation_id:'wrong'}},secret),/CORRELATION_MISMATCH/);assert.equal(count,1);
 await assert.rejects(r({...original,id:'op3'},'weak'),/AUTH_REQUIRED/);
});
test('read-only can repeat but unverified SARA receipt is not accepted',async()=>{
 let calls=0;const r=createSaraMeshRelay({call:async(c,p,cor)=>({provider:'SARA',correlationId:cor,correlationVerified:++calls===1,payload:{ok:true}})});
 const msg={...original,capability:'sara.state@1.0.0',payload:{}};
 assert.equal((await r(msg,secret)).payload.ok,true);
 await assert.rejects(r(msg,secret),/UPSTREAM_RECEIPT_INVALID/);
});

test('candidate shared contract has exactly the implemented relay capabilities',async()=>{
 const fs=await import('node:fs/promises');
 const {SARA_MESH_CAPABILITIES}=await import('./sara-mesh-contract.mjs');
 const manifest=JSON.parse(await fs.readFile(new URL('../contracts/mesh/sara-mesh-relay.v1.json',import.meta.url),'utf8'));
 assert.deepEqual(manifest.capabilities.map(x=>x.id),SARA_MESH_CAPABILITIES);
 assert.equal(manifest.native_owner,'SARA');assert.equal(manifest.authority_transfer,false);
});

test('Vagus source identity cannot be borrowed by another signed peer',async()=>{
 let calls=0;
 const relay=createSaraMeshRelay({call:async(c,p,cor)=>{calls++;return{provider:'SARA',correlationId:cor,correlationVerified:true,payload:{operation:'vagus',event:{source_module:p.source,provenance:p.provenance}}}}});
 const message={...original,id:'vagus-foreign',capability:'sara.vagus.publish@1.0.0',payload:{vagus_version:'1.0',message_id:'event-1',correlation_id:original.correlationId,source:'N02',target:'SARA',type:'soul.test.observation',priority:1,ttl:1000,payload:{}}};
 await assert.rejects(relay(message,secret),/VAGUS_SOURCE_IDENTITY_MISMATCH/);
 assert.equal(calls,0);
 const owned={...message,id:'vagus-own',payload:{...message.payload,source:'N06'}};
 const own=await relay(owned,secret);
 assert.equal(own.payload.event.provenance.mesh_relay.reported_by,'N06');
 assert.equal(own.payload.event.provenance.mesh_relay.scope,'SIGNED_MESH_SOURCE_BOUND');
 assert.equal(calls,1);
 const forged={...owned,id:'vagus-forged-provenance',payload:{...owned.payload,provenance:{mesh_relay:{reported_by:'N02'}}}};
 await assert.rejects(relay(forged,secret),/VAGUS_RELAY_PROVENANCE_RESERVED/);
 assert.equal(calls,1);
 const scheduler={...message,id:'vagus-g7',source:'N07',payload:{...message.payload,source:'G7',type:'signal.throttle'}};
 const slot=await relay(scheduler,secret);
 assert.equal(slot.payload.event.source_module,'G7');
 assert.equal(slot.payload.event.provenance.mesh_relay.reported_by,'N07');
 assert.equal(slot.payload.event.provenance.mesh_relay.scope,'OCTACORE_SLOT_REPORTED_BY_N07_NOT_NATIVE_ORIGIN');
});
