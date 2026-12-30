import test from 'node:test';import assert from 'node:assert/strict';import {relayOriginCirculation} from './sara-origin-circulation.mjs';
test('forward opaque distinct proof, reject transport source mismatch, no substitution',async()=>{
const payload={origin:'N02',target:'CCRO',body_b64:'e30=',originProof:'d'.repeat(64)},corr='test-corr';
const msg={source:'N02',target:'N01',kind:'request',capability:'sara.origin.circulation@1.0.0',correlationId:corr,payload:{capability:'soul.event.deliver@1.0.0',packet:payload}};
let called=0;const config={base:'http://127.0.0.1:1234',token:'local-token',fetcher:async(url,options)=>{called++;const body=JSON.parse(options.body);assert.deepEqual(body,{source:'N02',gateway:'N01',capability:'soul.event.deliver@1.0.0',correlation_id:corr,payload});return new Response(JSON.stringify({receipt_b64:'abc',consumerProof:'b'.repeat(64)}),{headers:{'X-Correlation-ID':corr}})}};
assert.equal((await relayOriginCirculation(msg,config)).consumerProof,'b'.repeat(64));
await assert.rejects(relayOriginCirculation({...msg,source:'N03'},config),/CIRCULATION_IDENTITY/);
await assert.rejects(relayOriginCirculation(msg,{...config,base:'https://example.com'}),/CIRCULATION_ROUTE/);
assert.equal(called,1);
});
