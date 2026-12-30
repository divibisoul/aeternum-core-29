import test from 'node:test';import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';
import {createSaraOutboundGateway} from './sara-outbound-mesh.mjs';
const key='local-fixture-sara-distinct-xxxxxxxxxxx';
const req=(over={})=>({version:'1.0.0',origin:'SARA',target:'N07',capability:'mesh.supergpu.execute@1.0.0',task_id:'task-1',correlation_id:'corr-1',issued_at_ms:10000,payload:{values:[2,3]},...over});
const raw=x=>Buffer.from(JSON.stringify(x));const sign=b=>createHmac('sha256',key).update(b).digest('hex');
test('verified independent scoped relay, replay and spoof rejected before dispatch',async()=>{
 let called=0;const g=createSaraOutboundGateway({key,clock:()=>10000,dispatch:async(plan)=>{called++;assert.equal(plan.wireTarget,'N07');assert.deepEqual(plan.payload,{values:[2,3],metadata:{operation:'square',device:'cpu-0',require_accelerator:false}});return {responseId:'id',payload:{status:'ok',values:[4,9],metadata:{backend:'cpu'}}}}});
 const b=raw(req());const a=await g(b,sign(b));assert.equal(a.status,200);assert.equal(a.receipt.origin,'SARA');assert.equal(a.receipt.wire_source,'N01');assert.equal(a.receipt.result.values[1],9);
 assert.equal((await g(b,sign(b))).status,409);
 for(const x of [req({origin:'CCRO'}),req({target:'N04'}),req({payload:{values:[1],metadata:{operation:'anything'}}}),req({capability:'mesh.ping'}),req({issued_at_ms:90000})]){
 const z=raw(x);assert.notEqual((await g(z,sign(z))).status,200)}
 assert.equal((await g(b,'0'.repeat(64))).status,403);assert.equal(called,1);
});
test('ambiguous dispatch failure is not retried and cannot be represented as success',async()=>{
 let called=0;const g=createSaraOutboundGateway({key,clock:()=>10000,dispatch:async()=>{called++;throw new Error('lost response')}});
 const b=raw(req());const a=await g(b,sign(b));assert.equal(a.status,502);assert.equal(a.receipt.state,'UNCONFIRMED');assert.equal((await g(b,sign(b))).status,409);assert.equal(called,1);
});

test('authenticated incorrect computation does not complete the task',async()=>{const g=createSaraOutboundGateway({key,clock:()=>10000,dispatch:async()=>({responseId:'id',payload:{status:'ok',values:[5,9],metadata:{backend:'cpu'}}})});const b=raw(req());const a=await g(b,sign(b));assert.equal(a.status,502);assert.equal(a.receipt.state,'UNCONFIRMED');});
