import {createHmac,timingSafeEqual} from 'node:crypto';
const ops=new Set(['soul.event.deliver@1.0.0','soul.vagus.regulate@1.0.0']);
const v2=(key,part,cap,corr,b64)=>createHmac('sha256',key).update('soul.n01.circulation/2'+part+'\n'+cap+'\n'+corr+'\n'+b64).digest('hex');
const mac=(key,part,cap,corr,p)=>createHmac('sha256',key).update('soul.n01.circulation/1'+part+'\n'+cap+'\n'+corr+'\n'+JSON.stringify(p)).digest('hex');
export function signN01CirculationPayload(target,cap,corr,payload,key){
 if(!ops.has(cap)||typeof key!=='string'||Buffer.byteLength(key)<32||payload?.origin!=='N01'||payload.target!==target||Object.hasOwn(payload,'originProof'))throw new Error('N01_CIRCULATION_ORIGIN_PROOF_INVALID');
 if(target==='N07'||target==='JEV'){
   const body_b64=Buffer.from(JSON.stringify(payload),'utf8').toString('base64');
   return {origin:'N01',target,body_b64,originProof:v2(key,'',cap,corr,body_b64)};
 }
 return {...payload,originProof:mac(key,'',cap,corr,payload)};
}
export function verifyN01CirculationReceipt(cap,corr,payload,key){
 if(payload&&Object.hasOwn(payload,'receipt_b64')){
   const {receipt_b64,consumerProof}=payload;
   if(Object.keys(payload).length!==2||!ops.has(cap)||typeof receipt_b64!=='string'||receipt_b64.length>65536||typeof consumerProof!=='string'||!/^[a-f0-9]{64}$/.test(consumerProof)||!timingSafeEqual(Buffer.from(consumerProof,'hex'),Buffer.from(v2(key,'/receipt',cap,corr,receipt_b64),'hex')))throw new Error('N01_CIRCULATION_RECEIPT_AUTH_INVALID');
   return JSON.parse(Buffer.from(receipt_b64,'base64').toString('utf8'));
 }
 const {consumerProof,...p}=payload??{};
 if(!ops.has(cap)||typeof consumerProof!=='string'||!/^[a-f0-9]{64}$/.test(consumerProof)||!timingSafeEqual(Buffer.from(consumerProof,'hex'),Buffer.from(mac(key,'/receipt',cap,corr,p),'hex')))throw new Error('N01_CIRCULATION_RECEIPT_AUTH_INVALID');
 return payload;
}
