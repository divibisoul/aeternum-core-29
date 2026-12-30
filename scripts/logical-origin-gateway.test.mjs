import test from 'node:test';import assert from 'node:assert/strict';import {createHmac,createHash} from 'node:crypto';import {createLogicalOriginGateway} from './logical-origin-gateway.mjs';
const key='sara-gateway-test-key-xxxxxxxxxxxxxxxxxxxx',clock=()=>10000;
const msg={origin:'SARA',target:'N02',capability:'soul.event.deliver@1.0.0',correlation_id:'corr',issued_at_ms:10000,id:'id-1',payload:{origin:'SARA',target:'N02',body_b64:'e30=',originProof:'a'.repeat(64)}};
const sign=raw=>createHmac('sha256',key).update(raw).digest('hex');
test('exact identity gateway auth, replay, no substitution, receipt bound bytes',async()=>{
 let calls=0;const dispatch=async r=>{calls++;assert.deepEqual(r,msg);return {receipt_b64:'e30=',consumerProof:'b'.repeat(64)}};
 const g=createLogicalOriginGateway({keys:{SARA:key},dispatch,clock});const raw=Buffer.from(JSON.stringify(msg));
 const x=await g(raw,sign(raw));assert.equal(x.status,200);assert.equal(x.receipt.origin,'SARA');assert.equal(x.receipt.target,'N02');assert.equal(x.receipt.requestSha256,createHash('sha256').update(raw).digest('hex'));assert.equal(x.receipt.payload.consumerProof,'b'.repeat(64));
 assert.equal((await g(raw,sign(raw))).status,409);
 const wrong=Buffer.from(JSON.stringify({...msg,id:'id-2',origin:'CCRO'}));assert.equal((await g(wrong,sign(wrong))).status,403);
 const altered=Buffer.from(JSON.stringify({...msg,id:'id-3',payload:{...msg.payload,target:'N04'}}));assert.equal((await g(altered,sign(altered))).status,422);assert.equal(calls,1);
});
test('bounded JEV proof keeps verified native owner evidence, correlation and full result hash',async()=>{
 const {projectJevGuardrail}=await import('./logical-origin-gateway.mjs');
 const full={status:'ok',correlationId:'corr',metadata:{jev_evidence_json:JSON.stringify({valid:true,provider_executed:false,source_pin:'6bc07cf18b0641ea92343d8c589cfb922108b802',policy_state:'STRUCTURAL_ONLY_NO_ACTION_AUTHORIZED'}),unrelated_trace:'x'.repeat(70000)}};
 const p=projectJevGuardrail(full,'corr','corr');
 assert.equal(p.metadata.jev_evidence_json,full.metadata.jev_evidence_json);assert.equal(p.nativeResultSha256,createHash('sha256').update(JSON.stringify(full)).digest('hex'));assert.ok(JSON.stringify(p).length<10000);
 assert.throws(()=>projectJevGuardrail({...full,status:'blocked'},'corr','corr'));assert.throws(()=>projectJevGuardrail(full,'different','corr'));
});
