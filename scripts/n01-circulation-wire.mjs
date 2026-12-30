import {createHmac,timingSafeEqual} from 'node:crypto';
const ops=new Set(['soul.event.deliver@1.0.0','soul.vagus.regulate@1.0.0']);
const mac=(key,part,cap,corr,p)=>createHmac('sha256',key).update('soul.n01.circulation/1'+part+'\n'+cap+'\n'+corr+'\n'+JSON.stringify(p)).digest('hex');
export function signN01CirculationPayload(target,cap,corr,payload,key){
 if(!ops.has(cap)||typeof key!=='string'||Buffer.byteLength(key)<32||payload?.origin!=='N01'||payload.target!==target||Object.hasOwn(payload,'originProof'))throw new Error('N01_CIRCULATION_ORIGIN_PROOF_INVALID');
 return {...payload,originProof:mac(key,'',cap,corr,payload)};
}
export function verifyN01CirculationReceipt(cap,corr,payload,key){
 const {consumerProof,...p}=payload??{};
 if(!ops.has(cap)||typeof consumerProof!=='string'||!/^[a-f0-9]{64}$/.test(consumerProof)||!timingSafeEqual(Buffer.from(consumerProof,'hex'),Buffer.from(mac(key,'/receipt',cap,corr,p),'hex')))throw new Error('N01_CIRCULATION_RECEIPT_AUTH_INVALID');
 return payload;
}
