import { createHash } from 'node:crypto';
import {createContinuityAuth,continuityCapability} from './sara-continuity-auth.mjs';
import { requestSara,SARA_MESH_BASE_OPERATIONS } from './sara-federation.mjs';

const READ_ONLY=new Set(['sara.health','sara.capabilities','sara.state','sara.trace','sara.ccro.describe']);
export const SARA_MESH_CAPABILITIES=Object.freeze(SARA_MESH_BASE_OPERATIONS.map(x=>x+'@1.0.0'));
const WINDOW_MS=60_000,MAX_IDENTITIES=4096,MAX_PAYLOAD_BYTES=256*1024;
export function isSaraMeshCapability(capability){return SARA_MESH_CAPABILITIES.includes(capability);}
export function createSaraMeshRelay({clock=()=>Date.now(),call=requestSara,continuityConfig}={}){
 const seen=new Map();
 const continuityAuth=createContinuityAuth(clock,continuityConfig);
 return async function relay(message,secret){
  if(typeof secret!=='string'||Buffer.byteLength(secret,'utf8')<32)throw new Error('SARA_MESH_AUTH_REQUIRED');
  if(!message||message.kind!=='request'||message.target!=='N01'||!/^N0[2-7]$/.test(message.source)||!isSaraMeshCapability(message.capability)||typeof message.id!=='string'||!message.id.trim()||message.id.length>128||typeof message.correlationId!=='string'||!message.correlationId.trim()||message.correlationId.length>512)throw new Error('SARA_MESH_IDENTITY_INVALID');
  const base=message.capability.slice(0,-'@1.0.0'.length);
  let payload=message.payload??{};
  if(typeof payload!=='object'||Array.isArray(payload)||Buffer.byteLength(JSON.stringify(payload),'utf8')>MAX_PAYLOAD_BYTES)throw new Error('SARA_MESH_PAYLOAD_INVALID');
  const continuity=continuityCapability(base)?continuityAuth(message,secret):null;
  if(continuity)payload=continuity.body;
  if(typeof payload.correlation_id==='string'&&payload.correlation_id!==message.correlationId)throw new Error('SARA_SIGNED_CORRELATION_MISMATCH');
  if(!READ_ONLY.has(base)){
   const now=clock();
   for(const [id,at] of seen)if(now-at>=WINDOW_MS)seen.delete(id);
   const key=JSON.stringify([message.source,message.id]);
   if(seen.has(key))throw new Error('SARA_MESH_EFFECT_ID_ALREADY_OBSERVED');
   if(seen.size>=MAX_IDENTITIES)throw new Error('SARA_MESH_EFFECT_WINDOW_FULL');
   seen.set(key,now); // remember before dispatch; do not retry an ambiguous effect
  }
  const started=clock();
  const result=await call(base,payload,message.correlationId,{strictCorrelation:true,requireCorrelationEvidence:true});
  if(result.provider!=='SARA'||result.correlationId!==message.correlationId||result.correlationVerified!==true||!result.payload||typeof result.payload!=='object'||Array.isArray(result.payload))throw new Error('SARA_MESH_UPSTREAM_RECEIPT_INVALID');
  console.info(JSON.stringify({event:'sara.mesh.relay',source:message.source,target:'N01',owner:'SARA',capability:message.capability,correlationSha256:createHash('sha256').update(message.correlationId).digest('hex'),status:'UPSTREAM_CORRELATION_VERIFIED',latencyMs:Math.max(0,clock()-started),scope:'LOCAL_GATEWAY_OBSERVATION'}));
  return {contract:'soul.sara.mesh-relay/1',owner:'SARA',provider:'SARA',gateway:'N01',capability:message.capability,correlationId:message.correlationId,upstreamCorrelationVerified:true,scope:'AUTHENTICATED_MESH_GATEWAY_AND_CONFIGURED_SARA_HTTP_CORRELATION_NOT_INDEPENDENT_SARA_SIGNATURE',payload:continuity?continuity.signResponse(result.payload):result.payload};
 };
}
export const relaySaraMesh=createSaraMeshRelay();
