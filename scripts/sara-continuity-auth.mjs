// Scoped, separate N07<->N01 credential; shared Mesh HMAC is not a user identity.
import {createHmac,timingSafeEqual} from 'node:crypto';
const AUTH_WINDOW=30_000, RETAIN=60_000, MAX_NONCES=4096, MAX_DATA=512*1024;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const text64=x=>Buffer.from(x,'utf8').toString('base64');
const macFor=(key,direction,cap,cor,timestamp,nonce,encoded)=>createHmac('sha256',key).update([
 'soul-continuity/1/'+direction,...(direction==='request'?['N07','N01']:['N01','N07']),cap,text64(cor),timestamp,nonce,encoded
].join('\n')).digest('hex');
export const continuityCapability=base=>['sara.continuity.record','sara.continuity.recover','sara.continuity.status'].includes(base);
export function createContinuityAuth(clock,config=()=>({
 key:process.env.SOUL_CONTINUITY_MESH_KEY||'',user:process.env.SOUL_CONTINUITY_SCOPE_USER||'',agent:process.env.SOUL_CONTINUITY_SCOPE_AGENT||''
})){
 const nonces=new Map();
 return function authenticate(message,shared){
  const {key,user,agent}=config();
  if(typeof key!=='string'||Buffer.byteLength(key)<32||key===shared||[process.env.SOUL_MESH_TOKEN,process.env.SARA_SERVICE_TOKEN,process.env.SARA_API_TOKEN].includes(key)||!user||!agent||user!==user.trim()||agent!==agent.trim()||user.length>256||agent.length>128)throw Error('CONTINUITY_NOT_CONFIGURED');
  if(message.source!=='N07')throw Error('CONTINUITY_SOURCE_DENIED');
  const e=message.payload;
  if(!object(e)||Object.keys(e).sort().join(',')!=='encoded,mac,nonce,timestamp'||typeof e.encoded!=='string'||!e.encoded||e.encoded.length>256*1024||typeof e.mac!=='string'||!/^([0-9a-f]{64})$/.test(e.mac)||typeof e.nonce!=='string'||!/^([0-9a-f]{32})$/.test(e.nonce)||!Number.isSafeInteger(e.timestamp)||Math.abs(clock()-e.timestamp)>AUTH_WINDOW)throw Error('CONTINUITY_AUTH_INVALID');
  const expected=macFor(key,'request',message.capability,message.correlationId,e.timestamp,e.nonce,e.encoded);
  if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(e.mac,'hex')))throw Error('CONTINUITY_AUTH_INVALID');
  let body;try{const raw=Buffer.from(e.encoded,'base64');if(raw.toString('base64')!==e.encoded)throw Error();body=JSON.parse(raw.toString('utf8'));}catch{throw Error('CONTINUITY_BODY_INVALID');}
  if(!object(body))throw Error('CONTINUITY_BODY_INVALID');
  const scope=message.capability==='sara.continuity.record@1.0.0'?body.record:body;
  if(!object(scope)||scope.scope_user!==user||scope.scope_agent!==agent)throw Error('CONTINUITY_SCOPE_DENIED');
  if(message.capability==='sara.continuity.record@1.0.0'&&body.require_durable!==true)throw Error('CONTINUITY_DURABILITY_REQUIRED');
  const now=clock();for(const [nonce,at] of nonces)if(now-at>RETAIN)nonces.delete(nonce);
  if(nonces.has(e.nonce))throw Error('CONTINUITY_REPLAY');
  if(nonces.size>=MAX_NONCES)throw Error('CONTINUITY_NONCE_WINDOW_FULL');
  nonces.set(e.nonce,now);
  return {body,signResponse(payload){
   // Status has aggregate process counts, not scoped task data; do not expose them.
   if(message.capability==='sara.continuity.status@1.0.0'&&object(payload.continuity)){
    const {records,open_records,closed_records,...status}=payload.continuity;
    payload={...payload,continuity:status};
   }
   const raw=Buffer.from(JSON.stringify(payload));if(raw.length>MAX_DATA)throw Error('CONTINUITY_RESPONSE_BOUND');
   const encoded=raw.toString('base64'),timestamp=clock();
   return {encoded,timestamp,nonce:e.nonce,mac:macFor(key,'response',message.capability,message.correlationId,timestamp,e.nonce,encoded)};
  }};
 };
}
