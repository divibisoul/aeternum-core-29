/** Canonical peer-specific compatibility, not a second transport.
 * Sources: N02 api/soul-mesh.ts; N03 src/mesh/SoulMeshHmac.ts;
 * N04/N05/N06 lib/soul-mesh/SoulMeshHmac.ts; N07 Go Mesh + N06PeerAdapter.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isSoulMeshMessage, type SoulMeshMessage, type SoulNucleus } from './SoulMeshProtocol';

export type AuthenticatedMeshResponse = SoulMeshMessage & {nonce?:string;hmac?:string};
import { nativeCanonical, goRequest, legacyResponse } from '../../../scripts/soul-mesh-wire-canonical.mjs';
function digest(s:string,key:string){return createHmac('sha256',key).update(s,'utf8').digest('hex');}
export function createAuthenticatedMeshRequest(message:SoulMeshMessage,peer:SoulNucleus,secret:string) {
  if(Buffer.byteLength(secret,'utf8')<32)throw new Error('MESH_AUTHENTICATION_SECRET_REQUIRED');
  if(message.target!==peer||message.source===peer||message.kind!=='request'||!isSoulMeshMessage(message))throw new Error('MESH_ROUTE_INVALID');
  const nonce=randomBytes(24).toString('base64url');
  const wire={...message,nonce,timestamp:Date.now(),meta:{...message.meta,transport:'HTTP' as const,nonce}};
  const hmac=digest(peer==='N07'?goRequest(wire,nonce):nativeCanonical(wire,nonce),secret);
  return {wire:{...wire,hmac},nonce,hmac};
}
export function verifyAuthenticatedMeshResponse(request:SoulMeshMessage,body:unknown,peer:SoulNucleus,secret:string):AuthenticatedMeshResponse {
  if(!isSoulMeshMessage(body)||body.source!==peer||body.target!==request.source||body.capability!==request.capability||
    (body.kind!=='response'&&body.kind!=='error'))throw new Error('MESH_RESPONSE_ROUTE_OR_CONTRACT_INVALID');
  if(body.correlationId!==request.correlationId)throw new Error('MESH_CORRELATION_MISMATCH');
  const r=body as AuthenticatedMeshResponse;
  const nonce=String(r.nonce??r.meta?.nonce??'').trim(),signature=String(r.hmac??'').trim();
  if(Buffer.byteLength(secret,'utf8')<32||!nonce||!/^[a-f0-9]{64}$/i.test(signature)||Math.abs(Date.now()-r.timestamp)>30000)
    throw new Error('MESH_RESPONSE_AUTHENTICATION_INVALID');
  // The signature dialect is pinned by owner. Do not try a weaker variant after a failure.
  const modern=peer==='N05'||peer==='N06';
  if(modern&&r.meta?.nonce&&r.meta.nonce!==nonce)throw new Error('MESH_RESPONSE_AUTHENTICATION_NONCE_MISMATCH');
  const expected=digest(modern?nativeCanonical(r,nonce):legacyResponse(r,nonce,peer==='N07'),secret);
  if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(expected,'hex')))throw new Error('MESH_RESPONSE_AUTHENTICATION_INVALID');
  return r;
}
