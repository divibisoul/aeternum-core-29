import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SoulMeshMessage, SoulMeshTransport } from './SoulMeshProtocol';
import { isSoulMeshMessage } from './SoulMeshProtocol';
import { canonicalLegacyMeshResponse, canonicalModernMeshRequest } from './GoCanonicalJson';

export type SoulMeshCircuitState='CLOSED'|'OPEN'|'HALF-OPEN';
export type SoulMeshHttpTransportOptions={headers?:Record<string,string>;timeoutMs?:number;retries?:number;retryDelayMs?:number;requestIdFactory?:()=>string;failureThreshold?:number;openMs?:number;hmacSecret?:string};
function cloneForWire(message:SoulMeshMessage):SoulMeshMessage{const clone={...message,meta:{...(message.meta??{})}};return clone;}
export function canonicalN07Request(message: SoulMeshMessage, nonce: string): string {
  return canonicalModernMeshRequest(message, nonce);
}
type AuthenticatedMeshMessage = SoulMeshMessage & { nonce?: string; hmac?: string };

export function verifyN07LegacyResponse(
  request: SoulMeshMessage,
  response: AuthenticatedMeshMessage,
  secret: string,
  nonce = response.nonce ?? response.meta?.nonce ?? '',
  signature = response.hmac ?? '',
  now = Date.now(),
): boolean {
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32 || !nonce || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  if (request.target !== 'N07' || response.source !== 'N07' || response.target !== request.source) return false;
  if (response.correlationId !== request.correlationId || (response.kind !== 'response' && response.kind !== 'error')) return false;
  if (!Number.isFinite(response.timestamp) || Math.abs(now - response.timestamp) > 30_000) return false;
  const canonical = canonicalLegacyMeshResponse({
    contractVersion: response.contractVersion,
    id: response.id,
    source: response.source,
    target: response.target,
    timestamp: response.timestamp,
    correlationId: response.correlationId,
    kind: response.kind,
    capability: response.capability,
    payload: response.payload,
  }, nonce);
  const expected = createHmac('sha256', secret).update(canonical, 'utf8').digest();
  const actual = Buffer.from(signature, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function verifyModernMeshResponse(
  request: SoulMeshMessage,
  response: AuthenticatedMeshMessage,
  secret: string,
  nonce = response.nonce ?? response.meta?.nonce ?? '',
  signature = response.hmac ?? '',
  now = Date.now(),
): boolean {
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32 || !nonce || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  if (response.source !== request.target || response.target !== request.source) return false;
  if (response.correlationId !== request.correlationId || (response.kind !== 'response' && response.kind !== 'error')) return false;
  if (!Number.isFinite(response.timestamp) || Math.abs(now - response.timestamp) > 30_000) return false;
  const canonical = canonicalN07Request(response, nonce);
  const expected = createHmac('sha256', secret).update(canonical, 'utf8').digest();
  const actual = Buffer.from(signature, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function meshNonce(){const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);return Buffer.from(bytes).toString('base64url');}
function sign(message:SoulMeshMessage,secret:string,nonce:string){return createHmac('sha256',secret).update(canonicalN07Request(message,nonce),'utf8').digest('hex');}

export class SoulMeshHttpTransport implements SoulMeshTransport{
 private readonly listeners=new Set<(message:SoulMeshMessage)=>void|Promise<void>>();
 private readonly headers:Record<string,string>;private readonly timeoutMs:number;private readonly retries:number;private readonly retryDelayMs:number;private readonly requestIdFactory:()=>string;private readonly failureThreshold:number;private readonly openMs:number;private readonly hmacSecret:string;private failures=0;private openedAt=0;private state:SoulMeshCircuitState='CLOSED';
 constructor(private readonly endpoint:string,options:SoulMeshHttpTransportOptions={}){if(!/^https?:\/\//i.test(endpoint))throw new Error('Soul Mesh HTTP endpoint must be an absolute http(s) URL');this.headers=options.headers??{};this.timeoutMs=Math.max(1000,options.timeoutMs??15000);this.retries=Math.max(0,Math.min(3,options.retries??1));this.retryDelayMs=Math.max(50,options.retryDelayMs??250);this.requestIdFactory=options.requestIdFactory??(()=>crypto.randomUUID());this.failureThreshold=Math.max(1,options.failureThreshold??3);this.openMs=Math.max(1000,options.openMs??30000);this.hmacSecret=(options.hmacSecret??(import.meta as ImportMeta&{env?:Record<string,string>}).env?.VITE_SOUL_MESH_HMAC_SECRET??'').trim();}
 getCircuitState(){return this.state;}
 private allowRequest(){if(this.state!=='OPEN')return true;if(Date.now()-this.openedAt<this.openMs)return false;this.state='HALF-OPEN';return true;}
 private markSuccess(){this.failures=0;this.state='CLOSED';}
 private markFailure(){this.failures+=1;if(this.failures>=this.failureThreshold){this.state='OPEN';this.openedAt=Date.now();}}
 async send(message:SoulMeshMessage):Promise<void>{if(!this.allowRequest())throw new Error(`Soul Mesh circuit OPEN: ${this.endpoint}`);let lastError:unknown;for(let attempt=0;attempt<=this.retries;attempt+=1){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),this.timeoutMs);try{const wire=cloneForWire(message);const requestId=this.headers['x-request-id']??wire.correlationId??this.requestIdFactory();const headers:Record<string,string>={'content-type':'application/json',accept:'application/json','x-request-id':requestId,'x-soul-mesh-contract-version':wire.contractVersion,...this.headers};if(this.hmacSecret){const nonce=meshNonce();wire.meta={...(wire.meta??{}),nonce};headers['x-soul-mesh-nonce']=nonce;headers['x-soul-mesh-hmac']=sign(wire,this.hmacSecret,nonce);}const response=await fetch(this.endpoint,{method:'POST',headers,body:JSON.stringify(wire),signal:controller.signal});if(!response.ok)throw new Error(`Soul Mesh transport failed: HTTP ${response.status}`);if(response.status!==204&&response.status!==202){const contentType=response.headers.get('content-type')??'';if(contentType.includes('application/json')){const body:unknown=await response.json();if(isSoulMeshMessage(body)&&body.correlationId===wire.correlationId){if(this.hmacSecret){const authenticated=body as AuthenticatedMeshMessage;const nonce=response.headers.get('x-soul-mesh-nonce')?.trim()||authenticated.nonce||authenticated.meta?.nonce||'';const signature=response.headers.get('x-soul-mesh-hmac')?.trim()||authenticated.hmac||'';const valid=wire.target==='N07'?verifyN07LegacyResponse(wire,authenticated,this.hmacSecret,nonce,signature):verifyModernMeshResponse(wire,authenticated,this.hmacSecret,nonce,signature);if(!valid)throw new Error('SOUL_MESH_RESPONSE_HMAC_INVALID');}await this.receive(body);}}}this.markSuccess();return;}catch(error){lastError=error;if(attempt<this.retries)await new Promise(resolve=>setTimeout(resolve,this.retryDelayMs*(attempt+1)));}finally{clearTimeout(timer)}}this.markFailure();throw lastError instanceof Error?lastError:new Error(String(lastError));}
 onMessage(handler:(message:SoulMeshMessage)=>void|Promise<void>):()=>void{this.listeners.add(handler);return()=>this.listeners.delete(handler);}
 async receive(message:SoulMeshMessage):Promise<void>{if(!isSoulMeshMessage(message))throw new Error('Invalid Soul Mesh message');await Promise.allSettled([...this.listeners].map(listener=>listener(message)));}
}
