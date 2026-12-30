import assert from 'node:assert/strict';
import {createServer} from 'vite';
import crypto from 'node:crypto';
import {signN01CirculationPayload,verifyN01CirculationReceipt} from './n01-circulation-wire.mjs';
const s=await createServer({server:{middlewareMode:true},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
const EVENT='soul.event.deliver@1.0.0';
try{
 const {SoulMeshHttpTransport}=await s.ssrLoadModule('/src/core/mesh/SoulMeshHttpTransport.ts');
 const {createSoulMeshMessage}=await s.ssrLoadModule('/src/core/mesh/SoulMeshProtocol.ts');
 const {createAuthenticatedMeshRequest}=await s.ssrLoadModule('/src/core/mesh/SoulMeshHttpWireAuth.ts');
 for(const target of (process.env.N01_THREE_TARGETS??'N02,N03').split(',')){
   const key=process.env['SOUL_N01_CIRCULATION_'+target+'_KEY'];const corr=crypto.randomUUID();
   const wireTarget=target==='JEV'?'N07':target;
   const original={eventId:crypto.randomUUID(),origin:'N01',target,correlationId:corr,type:'soul.observation',data:{fixture:true}};
   const signed=signN01CirculationPayload(target,EVENT,corr,original,key);
   async function call(payload,source='N01'){
     const t=new SoulMeshHttpTransport(process.env['SOUL_MESH_'+wireTarget+'_URL']+'/api/soul-mesh',{strictPeer:wireTarget,hmacSecret:process.env.SOUL_MESH_HMAC_SECRET,timeoutMs:5000,retries:0,headers:{authorization:"Bearer "+process.env.SOUL_MESH_TOKEN}});
     let reply;t.onMessage(m=>{reply=m});await t.send(createSoulMeshMessage({source,target:wireTarget,kind:'request',capability:EVENT,payload,correlationId:corr}));
     assert.ok(reply);return reply;
   }
   let r=await call({...signed,originProof:'0'.repeat(64)});assert.equal(r.kind,'error');assert.equal(r.payload.code,'CIRCULATION_AUTH_REQUIRED');
   const wrong={...original,target:target==='JEV'?'N07':'JEV'};
   let wrongWire;
   if(target==='N07'||target==='JEV'){
     const body_b64=Buffer.from(JSON.stringify(wrong)).toString('base64');
     wrongWire={origin:'N01',target,body_b64,originProof:crypto.createHmac('sha256',key).update('soul.n01.circulation/2\n'+EVENT+'\n'+corr+'\n'+body_b64).digest('hex')};
   }else{wrongWire={...wrong,originProof:crypto.createHmac('sha256',key).update('soul.n01.circulation/1\n'+EVENT+'\n'+corr+'\n'+JSON.stringify(wrong)).digest('hex')};}
   r=await call(wrongWire);assert.equal(r.kind,'error');assert.equal(r.payload.code,'CIRCULATION_IDENTITY');
   r=await call(signed);assert.equal(r.kind,'response');verifyN01CirculationReceipt(EVENT,corr,r.payload,key);
   assert.throws(()=>verifyN01CirculationReceipt(EVENT,corr,{...r.payload,state:'FORGED'},key),/RECEIPT_AUTH_INVALID/);
   r=await call(signed);assert.equal(r.kind,'error');assert.equal(r.payload.code,'CIRCULATION_DUPLICATE');
   if(['N04','N05','N06'].includes(target)){
     const unsigned=createSoulMeshMessage({source:'N01',target,kind:'request',capability:EVENT,payload:signed,correlationId:corr});
     const refused=await fetch(process.env['SOUL_MESH_'+wireTarget+'_URL']+'/api/soul-mesh',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+process.env.SOUL_MESH_TOKEN},body:JSON.stringify(unsigned)});
     assert.equal(refused.status,401,'bearer alone must not admit circulation');
     if(target==='N04'||target==='N06'){
       const business=target==='N04'?'document.create':'support.documents';
       const m=createSoulMeshMessage({source:'N01',target,kind:'request',capability:business,payload:{},correlationId:crypto.randomUUID()});
       const wire=createAuthenticatedMeshRequest(m,target,process.env.SOUL_MESH_HMAC_SECRET);
       const resp=await fetch(process.env['SOUL_MESH_'+wireTarget+'_URL']+'/api/soul-mesh',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+process.env.SOUL_MESH_TOKEN,'x-soul-mesh-nonce':wire.nonce,'x-soul-mesh-hmac':wire.hmac,'x-soul-correlation-id':m.correlationId},body:JSON.stringify(wire.wire)});
       assert.equal(resp.status,401,'existing user-context barrier must remain');
     }
     console.log(target,'bearer-only denied; applicable historical session barrier verified');
   }
   console.log(target,'actual signed wrong origin-proof, logical route, receipt mutation and replay checks PASS');
 }
}finally{await s.close()}
