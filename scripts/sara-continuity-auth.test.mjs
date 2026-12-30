import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createSaraMeshRelay} from './sara-mesh-contract.mjs';
const shared='0123456789abcdef0123456789abcdef', key='continuity-local-test-key-32-bytes!';
const clock=()=>1700000000000;
const config=()=>({key,user:'test-user',agent:'SOUL.N07'});
const cap='sara.continuity.record@1.0.0';
const sign=(body,{correlationId='corr',nonce='1'.repeat(32),timestamp=clock(),capability=cap}={})=>{
 const encoded=Buffer.from(JSON.stringify(body)).toString('base64');
 const mac=createHmac('sha256',key).update(['soul-continuity/1/request','N07','N01',capability,Buffer.from(correlationId).toString('base64'),timestamp,nonce,encoded].join('\n')).digest('hex');
 return {encoded,mac,nonce,timestamp};
};
const body={record:{scope_user:'test-user',scope_agent:'SOUL.N07',record_id:'fixture'},require_durable:true};
const make=(payload,extra={})=>({id:'id-1',source:'N07',target:'N01',kind:'request',correlationId:'corr',capability:cap,payload,...extra});
test('continuity only dispatches authentic authorized scoped N07 request and signs result',async()=>{
 let calls=0;
 const relay=createSaraMeshRelay({clock,continuityConfig:config,call:async(c,p,cor)=>{calls++;assert.equal(c,'sara.continuity.record');assert.deepEqual(p,body);return {provider:'SARA',correlationId:cor,correlationVerified:true,payload:{saved:true}};}});
 await assert.rejects(relay(make(body),shared),/CONTINUITY/);
 await assert.rejects(relay(make(sign(body),{source:'N06'}),shared),/CONTINUITY/);
 await assert.rejects(relay(make(sign({...body,record:{...body.record,scope_user:'other'}})),shared),/CONTINUITY_SCOPE/);
 await assert.rejects(relay(make(sign(body,{correlationId:'other'})),shared),/CONTINUITY_AUTH/);
 await assert.rejects(relay(make(sign(body,{timestamp:clock()-31000})),shared),/CONTINUITY_AUTH/);
 const request=sign(body);const receipt=await relay(make(request),shared);
 assert.equal(calls,1);
 const reply=receipt.payload;assert.equal(reply.nonce,request.nonce);
 assert.deepEqual(JSON.parse(Buffer.from(reply.encoded,'base64')), {saved:true});
 assert.equal(reply.mac,createHmac('sha256',key).update(['soul-continuity/1/response','N01','N07',cap,Buffer.from('corr').toString('base64'),reply.timestamp,reply.nonce,reply.encoded].join('\n')).digest('hex'));
 await assert.rejects(relay(make(request,{id:'id-2'}),shared),/CONTINUITY_REPLAY/);assert.equal(calls,1);
});
test('unconfigured continuity and shared-secret substitution fail before dispatch',async()=>{
 const relay=createSaraMeshRelay({clock,continuityConfig:()=>({key:shared,user:'test-user',agent:'SOUL.N07'}),call:async()=>{throw new Error('unexpected dispatch')}});
 await assert.rejects(relay(make(sign(body)),shared),/CONTINUITY_NOT_CONFIGURED/);
});
