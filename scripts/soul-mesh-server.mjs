import http from 'node:http';
import crypto from 'node:crypto';
import { createSuperGPU } from './soul-supergpu.mjs';
import { inferInitialIntent } from './n01-byok-gemini.mjs';
import { buildCognitiveDelegationPayload } from './n01-cognitive-delegation.mjs';
import { requestSara, saraConfigured, saraHealthConfigured, saraDescribe } from './sara-federation.mjs';
import { N01_RESIDENT_AGENT } from './soul-resident-agent.mjs';

const PORT = Number(process.env.SOUL_MESH_N01_PORT || process.env.PORT || 8080);
const HOST = process.env.SOUL_MESH_N01_HOST || '0.0.0.0';
const SECRET = (process.env.SOUL_MESH_HMAC_SECRET || process.env.SOUL_MESH_SECRET || '').trim();
if (process.env.NODE_ENV === 'production' && Buffer.byteLength(SECRET, 'utf8') < 32) throw new Error('N01_PRODUCTION_HMAC_SECRET_REQUIRED');
const VERSION = '1.0';
const PROTOCOL = 'soul-mesh/1';
const CONTRACT_VERSION = '1.1.0';
const SELF = 'N01';
const FUSION_VERSION = '1.4';
const TRANSPORTS = ['IN_PROCESS', 'WEBVIEW_BRIDGE', 'LOOPBACK_HTTP', 'HTTP', 'REALTIME'];
const PEER_IDS = ['N02', 'N03', 'N04', 'N05', 'N06', 'N07'];
const peers = new Map();
const registrationTokens = new Map();
const seenNonces = new Map();
const failures = new Map();
const circuitOpenUntil = new Map();
const CLAREIRA_MAX_QUEUE_SIZE = 100;
const clareiraIngress = { ingested: 0, dropped: 0, errored: 0, queue: [] };
function isClareiraPacket(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const p = value;
  return typeof p.id === 'string' && p.id.length > 0 && typeof p.data === 'string'
    && Number.isFinite(p.informationalValue)
    && Number.isFinite(p.criticality) && p.criticality >= 0 && p.criticality <= 1
    && ['Data','StateReport','DecisionRequest','DecisionResponse','Control','Heartbeat'].includes(p.packetType)
    && typeof p.sourceId === 'string' && p.sourceId.length > 0
    && (p.destinationHint === undefined || typeof p.destinationHint === 'string')
    && Number.isFinite(p.timestamp) && typeof p.correlationId === 'string' && p.correlationId.length > 0
    && p.metadata && typeof p.metadata === 'object' && !Array.isArray(p.metadata);
}
function clareiraMetrics() {
  return {
    capturedAtMs: Date.now(), contractVersion: '1.0.0', ingressOnly: true,
    packets: { ingested: clareiraIngress.ingested, processed: 0, dropped: clareiraIngress.dropped, errored: clareiraIngress.errored, inFlight: clareiraIngress.queue.length },
    queue: { size: clareiraIngress.queue.length, capacity: CLAREIRA_MAX_QUEUE_SIZE },
  };
}

function normalizeUrl(value) { return typeof value === 'string' ? value.trim().replace(/\/$/, '') : ''; }
function json(res, status, body) { const data = JSON.stringify(body); res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'}); res.end(data); }
function readBody(req) { return new Promise((resolve,reject)=>{ let raw=''; req.on('data',c=>{ raw+=c; if(raw.length>2_000_000){ req.destroy(); reject(new Error('PAYLOAD_TOO_LARGE')); }}); req.on('end',()=>{ try{resolve(raw?JSON.parse(raw):{});}catch{reject(new Error('INVALID_JSON'));} }); req.on('error',reject); }); }
function nonceCleanup(){ const now=Date.now(); for(const [n,t] of seenNonces) if(now-t>120_000) seenNonces.delete(n); }
function canonical(e){ const {hmac,...unsigned}=e; return JSON.stringify(unsigned); }
function hmacFor(e){ return crypto.createHmac('sha256',SECRET).update(canonical(e)).digest('hex'); }
function canonicalProtocol(e,nonce){ return JSON.stringify({
  protocol:e.protocol, contractVersion:e.contractVersion, id:e.id, correlationId:e.correlationId,
  source:e.source, target:e.target, kind:e.kind, capability:e.capability??null, payload:e.payload,
  timestamp:e.timestamp, transport:e.meta?.transport, meta:e.meta??null, nonce
}); }
function canonicalLegacyResponse(body,nonce){ return JSON.stringify({
  version:'1.0', contractVersion:body.contractVersion, messageId:body.id, source:body.source,
  target:body.target, timestamp:body.timestamp, nonce, correlationId:body.correlationId,
  type:body.kind==='error'?'ERROR':'TASK_RESULT',
  payload:{capability:body.capability??'',payload:body.payload??{}},
  operation:body.operation, metadata:body.metadata
}); }
function canonicalProtocolResponse(body,nonce){ return JSON.stringify({
  protocol:body.protocol, contractVersion:body.contractVersion, id:body.id,
  correlationId:body.correlationId, source:body.source, target:body.target, kind:body.kind,
  capability:body.capability??null, payload:body.payload, timestamp:body.timestamp,
  transport:body.meta?.transport, meta:body.meta??null, nonce
}); }
function verifyProtocolResponse(response,request,target,legacy=false){
  if(!response || response.protocol!==PROTOCOL || response.contractVersion!==CONTRACT_VERSION ||
    response.source!==target || response.target!==SELF ||
    response.correlationId!==request.correlationId ||
    (!legacy && response.capability!==request.capability) ||
    (legacy && response.capability && response.capability!==request.capability) ||
    !['response','error'].includes(response.kind)) throw new Error('MESH_RESPONSE_ENVELOPE_MISMATCH');
  const timestamp=Number(response.timestamp);
  if(!Number.isFinite(timestamp) || Math.abs(Date.now()-timestamp)>MAX_CLOCK_SKEW_MS) throw new Error('MESH_RESPONSE_TIMESTAMP_INVALID');
  if(!SECRET){
    if(process.env.NODE_ENV==='production') throw new Error('MESH_RESPONSE_HMAC_REQUIRED');
    return {verified:false,state:'UNSIGNED_DEVELOPMENT'};
  }
  const nonce=String(response.nonce||response.meta?.nonce||'');
  const signature=String(response.hmac||'');
  if(!nonce || (legacy ? (response.meta?.nonce && response.meta.nonce!==nonce) : response.meta?.nonce!==nonce) || !/^[0-9a-f]{64}$/i.test(signature)) throw new Error('MESH_RESPONSE_HMAC_MISSING');
  nonceCleanup();
  if(seenNonces.has(nonce)) throw new Error('MESH_RESPONSE_REPLAY_DETECTED');
  const canonical=legacy?canonicalLegacyResponse(response,nonce):canonicalProtocolResponse(response,nonce);
  const expected=crypto.createHmac('sha256',SECRET).update(canonical,'utf8').digest();
  const actual=Buffer.from(signature,'hex');
  if(expected.length!==actual.length || !crypto.timingSafeEqual(expected,actual)) throw new Error('MESH_RESPONSE_HMAC_INVALID');
  seenNonces.set(nonce,Date.now());
  return {verified:true,state:'VERIFIED'};
}
function protocolResponse(body,nonce=body.nonce??body.meta?.nonce){
  if(!SECRET)return body;
  const signedBody={...body,nonce,meta:{...(body.meta||{}),nonce}};
  const canonical=signedBody.target==='N07'?canonicalLegacyResponse(signedBody,nonce):canonicalProtocolResponse(signedBody,nonce);
  return {...signedBody,hmac:crypto.createHmac('sha256',SECRET).update(canonical,'utf8').digest('hex')};
}
function protocolHmacFor(body,nonce=body.nonce??body.meta?.nonce){ return crypto.createHmac('sha256',SECRET).update(canonicalProtocol(body,nonce),'utf8').digest('hex'); }
function verifyProtocolEnvelope(e,req){
  if(!SECRET)return;
  const nonce=String(req.headers['x-soul-mesh-nonce']||e.nonce||e.meta?.nonce||'').trim();
  const headerNonce=String(req.headers['x-soul-mesh-nonce']||'').trim();
  const supplied=String(req.headers['x-soul-mesh-hmac']||'').trim();
  if(!nonce || (headerNonce && headerNonce!==nonce) || !/^[0-9a-f]{64}$/i.test(supplied))throw new Error('MESH_HMAC_INVALID');
  nonceCleanup();
  if(seenNonces.has(nonce))throw new Error('MESH_REPLAY_DETECTED');
  const expected=protocolHmacFor(e,nonce);
  const actual=Buffer.from(supplied,'hex'), wanted=Buffer.from(expected,'hex');
  if(actual.length!==wanted.length || !crypto.timingSafeEqual(actual,wanted))throw new Error('MESH_HMAC_INVALID');
  seenNonces.set(nonce,Date.now());
}
function verifyEnvelope(e){
  if(!e || e.version!==VERSION || !e.messageId || !e.correlationId || !e.nonce || !e.source || !e.target || !e.type) throw new Error('INVALID_MESH_ENVELOPE');
  if(e.target!==SELF && e.target!=='BROADCAST') throw new Error('MESH_TARGET_MISMATCH');
  if(!Number.isFinite(e.timestamp) || Math.abs(Date.now()-e.timestamp)>30_000) throw new Error('MESH_TIMESTAMP_OUT_OF_RANGE');
  nonceCleanup(); if(seenNonces.has(e.nonce)) throw new Error('MESH_REPLAY_DETECTED');
  if(SECRET){ if(typeof e.hmac!=='string') throw new Error('MESH_HMAC_REQUIRED'); const expected=hmacFor(e); const actual=String(e.hmac); if(expected.length!==actual.length || !crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(actual))) throw new Error('MESH_HMAC_INVALID'); }
  seenNonces.set(e.nonce,Date.now());
}
function envelope({target,correlationId,type='TASK_RESULT',payload}) { const base={version:VERSION,messageId:crypto.randomUUID(),source:SELF,target,timestamp:Date.now(),nonce:crypto.randomUUID(),correlationId,type,payload}; return {...base,hmac:SECRET?hmacFor(base):''}; }
function canonicalMessage(target, capability, payload, correlationId){ return {protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,id:crypto.randomUUID(),correlationId:correlationId||crypto.randomUUID(),source:SELF,target,kind:'request',capability,payload,timestamp:Date.now()}; }
function channelsFor(id){ const peersFor=id===SELF?PEER_IDS:PEER_IDS.filter(peer=>peer!==id); return {in:peersFor.map(peer=>`${id}.IN.${peer}`),out:peersFor.map(peer=>`${id}.OUT.${peer}`)}; }
function capabilityList(){ return ['clareira.ingest','clareira.metrics','inference.intent','mesh.ping','mesh.health','mesh.discovery','mesh.register','mesh.heartbeat','mesh.delegate','mesh.capabilities','mesh.resident.describe@1.0.0','mesh.fusion.describe','mesh.capability.resolve','mesh.fusion.execute','mesh.supergpu.describe','mesh.supergpu.execute','mesh.supergpu.parallel','sara.health','sara.capabilities','sara.state','sara.cycle','sara.audit','sara.regenerate','sara.trace']; }
function localFusionSnapshot(){ return {system:'SOUL',fusionVersion:FUSION_VERSION,reference:SELF,protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,nuclei:[SELF,...PEER_IDS].map(id=>({id,role:id===SELF?'host-reference-gateway':(peers.get(id)?.role||'independent-ai'),status:id===SELF?'online':(peers.get(id)?.status||'unknown'),endpoint:id===SELF?`http://${HOST}:${PORT}`:(peers.get(id)?.url||null),capabilities:id===SELF?capabilityList():(peers.get(id)?.capabilities||[]),channels:channelsFor(id)})),transports:TRANSPORTS,directionalChannels:84,ownership:'native-per-nucleus',fusion:'federated-independent-runtimes',superGPU:superGPU.describe(),byokInference:{provider:'google-gemini',configured:Boolean(process.env.GEMINI_API_KEY?.trim())},sara:saraDescribe(),federatedProviders:{SARA:{owner:'SARA',transport:'HTTP',configured:saraConfigured(),operations:saraDescribe().operations}}}; }
function staticOwnerForCapability(capability){
  if(capability==='inference.intent'||capability?.startsWith('clareira.')) return 'N01';
  if(capability==='ai.generate'||capability==='cognitive-processing'||capability?.startsWith('agent.')) return 'N02';
  if(capability?.startsWith('inference.')||capability?.startsWith('conversation.')) return 'N05';
  if(capability?.startsWith('audio.')||capability?.startsWith('speech.')||capability?.startsWith('perception.')||capability?.startsWith('multimodal.')) return 'N03';
  if(capability?.startsWith('document.')||capability?.startsWith('tool:')||capability?.startsWith('tool.')||capability?.startsWith('artifact.')) return 'N04';
  if(capability?.startsWith('orchestration.')||capability?.startsWith('dispatch.')) return 'N05';
  if(capability?.startsWith('pilot.')||capability?.startsWith('cognitive.')||capability?.startsWith('support.')) return 'N06';
  if(capability?.startsWith('routing.')||capability?.startsWith('discovery.')||capability?.startsWith('memory.')||capability?.startsWith('supergpu.')||capability?.startsWith('federation.')||capability?.startsWith('external.')||capability?.startsWith('soul.')) return 'N07';
  return null;
}
function fallbackPeersForCapability(capability){
  if(capability==='inference.reason') return ['N02'];
  return [];
}
function peerMayAdvertiseCapability(peerId,capability){
  if(typeof capability!=='string'||!capability.trim()) return false;
  if(capability.startsWith('mesh.')) return true;
  if(capability.startsWith('sara.')) return peerId==='N07';
  const owner=staticOwnerForCapability(capability);
  return owner===peerId||fallbackPeersForCapability(capability).includes(peerId);
}
function validatePeerCapabilities(peerId,capabilities){
  if(!Array.isArray(capabilities)||capabilities.length>128) return false;
  const normalized=capabilities.map(value=>typeof value==='string'?value.trim():'');
  if(normalized.some(value=>!value||value.length>160)||new Set(normalized).size!==normalized.length) return false;
  return normalized.every(capability=>peerMayAdvertiseCapability(peerId,capability));
}
function configuredPeerEndpoint(peerId){
  return normalizeUrl(process.env[`SOUL_MESH_${peerId}_URL`]);
}
function secureTokenEqual(expected,provided){
  const a=Buffer.from(String(expected||''),'utf8');
  const b=Buffer.from(String(provided||''),'utf8');
  return a.length>0&&a.length===b.length&&crypto.timingSafeEqual(a,b);
}
function registrationAuthorization(req,peerId){
  const expected=String(process.env[`SOUL_MESH_${peerId}_REGISTRATION_TOKEN`]||'').trim();
  const provided=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim();
  if(!expected){
    return process.env.NODE_ENV!=='production'&&process.env.SOUL_MESH_ALLOW_UNAUTHENTICATED_REGISTRATION==='true'
      ? {ok:true,mode:'EXPLICIT_DEVELOPMENT_OVERRIDE'}
      : {ok:false,status:503,error:'PEER_REGISTRATION_AUTH_NOT_CONFIGURED'};
  }
  if(Buffer.byteLength(expected,'utf8')<32) return {ok:false,status:503,error:'PEER_REGISTRATION_TOKEN_TOO_SHORT'};
  if(!secureTokenEqual(expected,provided)) return {ok:false,status:401,error:'INVALID_PEER_REGISTRATION_AUTH'};
  return {ok:true,mode:'PEER_SPECIFIC_TOKEN'};
}
function validateRegistrationEndpoint(peerId,endpoint){
  const normalized=normalizeUrl(endpoint);
  if(!normalized) return {ok:false,error:'INVALID_REGISTRATION_ENDPOINT'};
  const configured=configuredPeerEndpoint(peerId);
  if(configured&&configured!==normalized) return {ok:false,error:'REGISTRATION_ENDPOINT_NOT_ALLOWLISTED'};
  if(process.env.NODE_ENV==='production'&&(!configured||new URL(normalized).protocol!=='https:')) {
    return {ok:false,error:'PRODUCTION_PEER_ENDPOINT_MUST_BE_CONFIGURED_HTTPS'};
  }
  return {ok:true,endpoint:normalized};
}
function resolveOwner(capability){
  const canonical=staticOwnerForCapability(capability);
  if(canonical) return canonical;
  const advertisers=[...peers.values()].filter(peer=>Array.isArray(peer.capabilities)&&peer.capabilities.includes(capability)).map(peer=>peer.id);
  return advertisers.length===1?advertisers[0]:null;
}
function resolveExecutionRoute(capability){
  const owner=resolveOwner(capability);
  if(!owner) return {owner:null,target:null,fallbackTargets:[]};
  if(owner===SELF) return {owner,target:SELF,fallbackTargets:[]};
  const ownerConfigured=Boolean(peers.get(owner)?.url);
  const fallbackTargets=fallbackPeersForCapability(capability).filter(id=>{
    const peer=peers.get(id);
    return Boolean(peer?.url)&&Array.isArray(peer.capabilities)&&peer.capabilities.includes(capability);
  });
  const target=ownerConfigured?owner:(fallbackTargets[0]||owner);
  const remainingFallbacks=ownerConfigured?fallbackTargets:fallbackTargets.slice(1);
  return {owner,target,fallbackTargets:remainingFallbacks};
}
async function forwardCapability(capability,message){
  const route=resolveExecutionRoute(capability);
  if(!route.owner||route.owner===SELF) throw new Error(`REMOTE_OWNER_NOT_AVAILABLE:${capability}`);
  const candidates=[route.target,...route.fallbackTargets].filter((target,index,all)=>target&&all.indexOf(target)===index);
  let lastError;
  for(const target of candidates){
    try{
      const result=await forward(target,{...message,target});
      return {...result,owner:route.owner,selected_target:target,fallback_used:target!==route.owner};
    }catch(error){lastError=error;}
  }
  throw new Error(`CAPABILITY_OWNER_AND_FALLBACKS_FAILED:${capability}:${lastError instanceof Error?lastError.message:String(lastError??'no route')}`);
}
function resolveCapability(capability){
  if(typeof capability!=='string'||!capability.trim()) throw new Error('CAPABILITY_REQUIRED');
  if(capability.startsWith('sara.')) return {capability,owner:null,provider:'SARA',available:capability==='sara.health'?saraHealthConfigured():saraConfigured(),transport:'HTTP',nativeOwnership:false,availability_state:'PROVIDER_CONFIGURED'};
  const route=resolveExecutionRoute(capability);
  const owner=route.owner;
  if(!owner) return {capability,owner:null,available:false,configured:false,reachable:false,availability_state:'NO_UNAMBIGUOUS_OWNER',transport:null};
  const peer=peers.get(owner);
  const configured=owner===SELF||Boolean(peer?.url);
  const reachable=owner===SELF||(peer?.status==='healthy'&&Number.isFinite(peer.lastSeen)&&Date.now()-peer.lastSeen<=90_000);
  const fallback=[...route.fallbackTargets,...(!configured&&route.target&&route.target!==owner?[route.target]:[])];
  const fallbackAvailable=fallback.filter((id,index,all)=>all.indexOf(id)===index);
  const available=configured||fallbackAvailable.length>0;
  return {capability,owner,available,configured,reachable,availability_state:owner===SELF?'LOCAL':reachable?'HEALTHY':configured?'CONFIGURED_NOT_PROBED':fallbackAvailable.length?'FALLBACK_CONFIGURED':'NOT_CONFIGURED',fallback,fallback_available:fallbackAvailable,transport:owner===SELF?'IN_PROCESS':'REMOTE_MESH',nativeOwnership:true};
}
async function forward(target,message){ const peer=peers.get(target); if(!peer?.url) throw new Error(`PEER_NOT_DISCOVERED:${target}`); const until=circuitOpenUntil.get(target)||0; if(until>Date.now()) throw new Error(`PEER_CIRCUIT_OPEN:${target}`); const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),30_000); try{
  const wire={...message,meta:{...(message.meta||{})}};
  const headers={'content-type':'application/json','x-correlation-id':message.correlationId};
  if(SECRET){
    const nonce=crypto.randomUUID().replaceAll('-','').padEnd(32,'0').slice(0,32);
    wire.nonce=nonce;
    wire.meta={...wire.meta,nonce};
    headers['x-soul-mesh-nonce']=nonce;
    headers['x-soul-mesh-hmac']=protocolHmacFor(wire,nonce);
  }
  const response=await fetch(peer.url+'/api/soul-mesh',{method:'POST',headers,body:JSON.stringify(wire),signal:controller.signal,cache:'no-store'});
  const body=await response.json().catch(()=>({})); if(!response.ok) throw new Error(`PEER_HTTP_${response.status}`);
  const auth=verifyProtocolResponse(body,message,target,target==='N07');
  failures.set(target,0); peer.lastSeen=Date.now(); peer.status='healthy'; peer.lastResponseAuthState=auth.state;
  return body;
 }catch(error){ const count=(failures.get(target)||0)+1; failures.set(target,count); if(count>=5) circuitOpenUntil.set(target,Date.now()+60_000); throw error; } finally{ clearTimeout(timer); } }
function bootstrapPeers(){ for(const id of PEER_IDS){ const endpoint=normalizeUrl(process.env[`SOUL_MESH_${id}_URL`]); if(endpoint) peers.set(id,{id,url:endpoint,capabilities:[],role:'independent-ai',lastSeen:Date.now(),status:'configured'}); } }
async function executeLocalCapability(task, correlationId) {
  if (task.capability === 'inference.intent') {
    return inferInitialIntent({ ...(task.payload || {}), correlationId });
  }
  throw new Error(`IN_PROCESS_EXECUTOR_UNAVAILABLE:${task.capability}`);
}
const superGPU=createSuperGPU({self:SELF,resolveOwner,resolveRoute:resolveExecutionRoute,forward,localExecute:executeLocalCapability});
async function executeUnified(capability,payload,correlationId){ if(capability==='inference.intent') return inferInitialIntent({...payload||{},correlationId}); if(capability.startsWith('sara.')) return (await requestSara(capability,payload,correlationId)).payload; const task={id:crypto.randomUUID(),capability,payload}; return superGPU.execute(task,correlationId); }
async function handle(req,res){ const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);
  if(req.method==='GET'&&url.pathname==='/mesh/health')return json(res,200,{ok:true,nucleus:SELF,protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,timestamp:Date.now(),capabilities:capabilityList(),residentAgent:N01_RESIDENT_AGENT,peers:[...peers.values()].map(p=>({id:p.id,url:p.url,status:p.status,lastSeen:p.lastSeen})),byokInference:{provider:'google-gemini',configured:Boolean(process.env.GEMINI_API_KEY?.trim())}});
  if(req.method==='GET'&&url.pathname==='/mesh/discovery')return json(res,200,{nucleus:SELF,protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,capabilities:capabilityList(),peers:[...peers.values()],transports:TRANSPORTS,channels:channelsFor(SELF)});
  if(req.method==='GET'&&(url.pathname==='/mesh/fusion'||url.pathname==='/api/soul-fusion'))return json(res,200,localFusionSnapshot());
  if(req.method==='POST'&&url.pathname==='/api/soul-intake'){ try{ const body=await readBody(req); const requestCorrelationId=typeof req.headers['x-correlation-id']==='string'&&req.headers['x-correlation-id'].trim()?req.headers['x-correlation-id'].trim():crypto.randomUUID(); const result=await inferInitialIntent({...body,correlationId:requestCorrelationId}); return json(res,200,{ok:true,nucleus:SELF,correlationId:requestCorrelationId,capability:'inference.intent',result}); }catch(error){ return json(res,502,{ok:false,nucleus:SELF,capability:'inference.intent',error:error instanceof Error?error.message:'GEMINI_INTENT_INFERENCE_ERROR'}); } }
  if(req.method==='POST'&&url.pathname==='/mesh/register'){
    const body=await readBody(req); const id=body?.nucleus;
    if(!PEER_IDS.includes(id)) return json(res,400,{error:'INVALID_REGISTRATION_PEER'});
    const auth=registrationAuthorization(req,id);
    if(!auth.ok) return json(res,auth.status,{error:auth.error});
    const endpoint=validateRegistrationEndpoint(id,body.endpoint);
    if(!endpoint.ok) return json(res,403,{error:endpoint.error});
    if(!validatePeerCapabilities(id,body.capabilities)) return json(res,403,{error:'PEER_CAPABILITY_OWNERSHIP_MISMATCH'});
    const token=crypto.randomUUID();
    registrationTokens.set(id,token);
    peers.set(id,{id,url:endpoint.endpoint,capabilities:[...body.capabilities],role:typeof body.role==='string'?body.role:'independent-ai',lastSeen:0,status:'registered',registrationAuth:auth.mode});
    return json(res,200,{ok:true,nucleus:SELF,registered:id,token,heartbeatIntervalMs:60_000,transports:TRANSPORTS,contractVersion:CONTRACT_VERSION});
  }
  if(req.method==='POST'&&url.pathname==='/mesh/heartbeat'){
    const body=await readBody(req); const id=body?.nucleus;
    const expected=registrationTokens.get(id);
    const provided=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim();
    if(!PEER_IDS.includes(id)||!expected||!secureTokenEqual(expected,provided)) return json(res,401,{error:'INVALID_HEARTBEAT_AUTH'});
    const peer=peers.get(id); if(!peer) return json(res,404,{error:'PEER_NOT_REGISTERED'});
    if(body.endpoint!==undefined){
      const endpoint=validateRegistrationEndpoint(id,body.endpoint);
      if(!endpoint.ok||endpoint.endpoint!==peer.url) return json(res,403,{error:endpoint.error||'HEARTBEAT_ENDPOINT_CHANGE_DENIED'});
    }
    if(body.capabilities!==undefined){
      if(!validatePeerCapabilities(id,body.capabilities)) return json(res,403,{error:'PEER_CAPABILITY_OWNERSHIP_MISMATCH'});
      peer.capabilities=[...body.capabilities];
    }
    peer.lastSeen=Date.now(); peer.status='healthy';
    return json(res,200,{ok:true,nucleus:SELF,peer:id,contractVersion:CONTRACT_VERSION,timestamp:Date.now()});
  }
  if(req.method==='POST'&&(url.pathname==='/mesh/in'||url.pathname==='/mesh/out'||url.pathname==='/api/soul-mesh')){ try{ const message=await readBody(req); if(message.protocol===PROTOCOL){ verifyProtocolEnvelope(message,req); if(message.target!==SELF)throw new Error('MESH_TARGET_MISMATCH'); if(!message.source||!/^N0[1-7]$/.test(message.source)||message.source===SELF||!message.correlationId)throw new Error('INVALID_SOUL_MESH_MESSAGE'); if(message.contractVersion!==CONTRACT_VERSION)throw new Error('UNSUPPORTED_MESH_CONTRACT_VERSION'); const capability=message.capability; const respond=(kind,payload,status=200)=>{ const body={protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,id:crypto.randomUUID(),correlationId:message.correlationId,source:SELF,target:message.source,kind,capability,payload,timestamp:Date.now(),meta:{runtime:'aeternum-core-29',transport:'HTTP',encoding:'json',version:CONTRACT_VERSION,traceId:message.correlationId}}; const nonce=crypto.randomUUID().replaceAll('-','').padEnd(32,'0').slice(0,32); const signed=SECRET?protocolResponse({...body,nonce,meta:{...body.meta,nonce}},nonce):body; return json(res,status,signed); }; if(capability==='clareira.metrics')return respond('response',clareiraMetrics()); if(capability==='clareira.ingest'){const packet=message.payload?.packet;if(!isClareiraPacket(packet)){clareiraIngress.errored++;return respond('error',{code:'INVALID_CLAREIRA_PACKET'},400);}if(clareiraIngress.queue.length>=CLAREIRA_MAX_QUEUE_SIZE){clareiraIngress.dropped++;return respond('error',{code:'CLAREIRA_QUEUE_FULL',capacity:CLAREIRA_MAX_QUEUE_SIZE},429);}clareiraIngress.queue.push(packet);clareiraIngress.ingested++;return respond('response',{accepted:true,contractVersion:'1.0.0',correlationId:packet.correlationId,sourceId:packet.sourceId,queued:clareiraIngress.queue.length});} if(capability==='mesh.ping')return respond('response',{ok:true,nucleus:SELF}); if(capability==='mesh.resident.describe@1.0.0')return respond('response',N01_RESIDENT_AGENT); if(capability==='mesh.health')return respond('response',{ok:true,nucleus:SELF,peers:[...peers.keys()]}); if(capability==='mesh.discovery'||capability==='mesh.capabilities')return respond('response',{nucleus:SELF,capabilities:capabilityList(),peers:[...peers.values()],transports:TRANSPORTS,channels:channelsFor(SELF)}); if(capability==='mesh.fusion.describe')return respond('response',localFusionSnapshot()); if(capability==='mesh.capability.resolve'){ try{return respond('response',resolveCapability(message.payload?.capability));}catch(error){return respond('error',{code:error instanceof Error?error.message:'CAPABILITY_RESOLUTION_ERROR'},400);} } if(capability?.startsWith('sara.')){ try{return respond('response',await executeUnified(capability,message.payload,message.correlationId));}catch(error){return respond('error',{code:error instanceof Error?error.message:'SARA_REQUEST_FAILED',provider:'SARA'},502);} } if(capability==='inference.intent'){ try{return respond('response',await inferInitialIntent({...message.payload||{},correlationId:message.correlationId}));}catch(error){return respond('error',{code:error instanceof Error?error.message:'GEMINI_INTENT_INFERENCE_ERROR'},502);} } if(capability==='mesh.supergpu.describe')return respond('response',superGPU.describe()); if(capability==='mesh.supergpu.execute'){ try{const task=message.payload?.task;if(!task)return respond('error',{code:'SUPERGPU_TASK_REQUIRED'},400);return respond('response',await superGPU.execute(task,message.correlationId));}catch(error){return respond('error',{code:'SUPERGPU_EXECUTION_ERROR',detail:error instanceof Error?error.message:'Unknown error'},502);} } if(capability==='mesh.supergpu.parallel'){ try{const tasks=message.payload?.tasks;if(!Array.isArray(tasks))return respond('error',{code:'SUPERGPU_TASKS_REQUIRED'},400);return respond('response',await superGPU.executeParallel(tasks,message.correlationId));}catch(error){return respond('error',{code:'SUPERGPU_PARALLEL_EXECUTION_ERROR',detail:error instanceof Error?error.message:'Unknown error'},502);} } if(capability==='mesh.fusion.execute'){ try{const requested=message.payload?.capability;if(typeof requested!=='string')return respond('error',{code:'CAPABILITY_REQUIRED'},400);if(requested==='inference.intent')return respond('response',await inferInitialIntent({...message.payload?.payload||{},correlationId:message.correlationId}));return respond('response',await executeUnified(requested,message.payload?.payload,message.correlationId));}catch(error){return respond('error',{code:'CAPABILITY_EXECUTION_ERROR',detail:error instanceof Error?error.message:'Unknown error'},502);} } if(capability==='mesh.register')return respond('response',{ok:true,registry:[...peers.keys()]}); if(capability==='mesh.heartbeat')return respond('response',{ok:true,timestamp:Date.now()}); if(capability==='mesh.delegate'){ const target=message.payload?.target;if(!PEER_IDS.includes(target)||target===SELF)return respond('error',{code:'INVALID_DELEGATION_TARGET'},400); const delegatedCapability=String(message.payload?.capability||'mesh.ping'); const owner=resolveOwner(delegatedCapability); const allowedTargets=delegatedCapability.startsWith('mesh.')?[target]:[owner,...fallbackPeersForCapability(delegatedCapability)].filter(Boolean); if(!allowedTargets.includes(target))return respond('error',{code:'MESH_DELEGATION_OWNER_MISMATCH',capability:delegatedCapability,owner,allowedTargets},403); const delegatedPayload=await buildCognitiveDelegationPayload(message.payload?.payload||{},message.correlationId); return json(res,200,await forward(target,canonicalMessage(target,delegatedCapability,delegatedPayload,message.correlationId))); } const owner=resolveOwner(capability); if(owner&&owner!==SELF)return json(res,200,await forwardCapability(capability,message)); return respond('error',{code:'CAPABILITY_NOT_IMPLEMENTED',capability},501); }
 verifyEnvelope(message); const capability=message.payload?.capability; if(capability==='mesh.ping'||message.type==='PING')return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:{ok:true,nucleus:SELF}})); if(capability==='mesh.health')return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:{ok:true,nucleus:SELF,peers:[...peers.keys()]}})); if(capability==='mesh.discovery'||capability==='mesh.capabilities'||capability==='mesh.fusion.describe')return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:localFusionSnapshot()})); if(capability==='mesh.capability.resolve'){ const requested=message.payload?.capability;if(typeof requested!=='string')return json(res,400,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:'CAPABILITY_REQUIRED'}}));return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:resolveCapability(requested)})); } if(capability==='mesh.fusion.execute'||capability==='mesh.supergpu.execute'){ const requested=capability==='mesh.supergpu.execute'?message.payload?.task?.capability:message.payload?.capability;if(typeof requested!=='string')return json(res,400,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:'CAPABILITY_REQUIRED'}}));try{return json(res,200,await superGPU.execute({id:message.payload?.task?.id||crypto.randomUUID(),capability:requested,payload:message.payload?.task?.payload??message.payload?.payload},message.correlationId));}catch(error){return json(res,502,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:'SUPERGPU_EXECUTION_ERROR',detail:error instanceof Error?'error':error.message}}));} } if(capability?.startsWith('sara.')){ try{const saraPayload=message.payload&&typeof message.payload==='object'&&'payload' in message.payload?message.payload.payload:message.payload;return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:await executeUnified(capability,saraPayload,message.correlationId)}));}catch(error){return json(res,502,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:error instanceof Error?error.message:'SARA_REQUEST_FAILED',provider:'SARA'}}));} } if(capability==='inference.intent'){ try{return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:await inferInitialIntent({...message.payload||{},correlationId:message.correlationId})}));}catch(error){return json(res,502,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:error instanceof Error?error.message:'GEMINI_INTENT_INFERENCE_ERROR'}}));} } const owner=resolveOwner(capability); if(owner&&owner!==SELF)return json(res,200,await forward(owner,message)); return json(res,501,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:'CAPABILITY_NOT_IMPLEMENTED',capability}})); }
 catch(error){return json(res,400,{ok:false,error:error instanceof Error?error.message:'MESH_ERROR'});} }
}

bootstrapPeers();
const server=http.createServer((req,res)=>handle(req,res).catch(error=>json(res,500,{ok:false,error:error instanceof Error?error.message:'INTERNAL_ERROR'})));
server.listen(PORT,HOST,()=>console.log(`SOUL N01 Mesh/Fusion ${FUSION_VERSION} listening on ${HOST}:${PORT}`));
process.on('SIGTERM',()=>server.close()); process.on('SIGINT',()=>server.close());
