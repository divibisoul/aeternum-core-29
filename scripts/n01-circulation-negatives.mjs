import assert from 'node:assert/strict';
import {createServer} from 'vite';
import crypto from 'node:crypto';
import {signN01CirculationPayload,verifyN01CirculationReceipt} from './n01-circulation-wire.mjs';
const s=await createServer({server:{middlewareMode:true},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
const EVENT='soul.event.deliver@1.0.0';
try{
 const {SoulMeshHttpTransport}=await s.ssrLoadModule('/src/core/mesh/SoulMeshHttpTransport.ts');
 const {createSoulMeshMessage}=await s.ssrLoadModule('/src/core/mesh/SoulMeshProtocol.ts');
 for(const target of ['N02','N03']){
   const key=process.env['SOUL_N01_CIRCULATION_'+target+'_KEY'];const corr=crypto.randomUUID();
   const original={eventId:crypto.randomUUID(),origin:'N01',target,correlationId:corr,type:'soul.observation',data:{fixture:true}};
   const signed=signN01CirculationPayload(target,EVENT,corr,original,key);
   async function call(payload,source='N01'){
     const t=new SoulMeshHttpTransport(process.env['SOUL_MESH_'+target+'_URL']+'/api/soul-mesh',{strictPeer:target,hmacSecret:process.env.SOUL_MESH_HMAC_SECRET,timeoutMs:5000,retries:0});
     let reply;t.onMessage(m=>{reply=m});await t.send(createSoulMeshMessage({source,target,kind:'request',capability:EVENT,payload,correlationId:corr}));
     assert.ok(reply);return reply;
   }
   let r=await call({...signed,originProof:'0'.repeat(64)});assert.equal(r.kind,'error');assert.equal(r.payload.code,'CIRCULATION_AUTH_REQUIRED');
   const wrong={...original,target:'JEV'};const wrongProof=crypto.createHmac('sha256',key).update('soul.n01.circulation/1\n'+EVENT+'\n'+corr+'\n'+JSON.stringify(wrong)).digest('hex');
   r=await call({...wrong,originProof:wrongProof});assert.equal(r.kind,'error');assert.equal(r.payload.code,'CIRCULATION_IDENTITY');
   r=await call(signed);assert.equal(r.kind,'response');verifyN01CirculationReceipt(EVENT,corr,r.payload,key);
   assert.throws(()=>verifyN01CirculationReceipt(EVENT,corr,{...r.payload,state:'FORGED'},key),/RECEIPT_AUTH_INVALID/);
   r=await call(signed);assert.equal(r.kind,'error');assert.equal(r.payload.code,'CIRCULATION_DUPLICATE');
   console.log(target,'actual signed wrong origin-proof, logical route, receipt mutation and replay checks PASS');
 }
}finally{await s.close()}
