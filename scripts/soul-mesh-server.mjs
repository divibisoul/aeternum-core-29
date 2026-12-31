import {LOGICAL_ORIGIN_PATH,createLogicalOriginGateway,signLogicalReceipt,projectJevGuardrail} from './logical-origin-gateway.mjs';
import {SARA_ORIGIN_CIRCULATION,relayOriginCirculation} from './sara-origin-circulation.mjs';
import http from 'node:http';
import crypto from 'node:crypto';
import { createSuperGPU } from './soul-supergpu.mjs';
import { inferInitialIntent } from './n01-byok-gemini.mjs';
import { buildCognitiveDelegationPayload } from './n01-cognitive-delegation.mjs';
import { requestSara, saraConfigured, saraHealthConfigured, saraDescribe } from './sara-federation.mjs';
import { SARA_MESH_CAPABILITIES,isSaraMeshCapability,relaySaraMesh } from './sara-mesh-contract.mjs';
import { nativeCanonical, goRequest, legacyResponse } from './soul-mesh-wire-canonical.mjs';
import { N01_RESIDENT_AGENT } from './soul-resident-agent.mjs';
import { createSaraOutboundGateway, readSaraTaskBody, signSaraReceipt, SARA_TASK_PATH } from './sara-outbound-mesh.mjs';

const PORT = Number(process.env.SOUL_MESH_N01_PORT || process.env.PORT || 8080);
const HOST = process.env.SOUL_MESH_N01_HOST || '0.0.0.0';
const KEY1=String(process.env.SOUL_MESH_SECRET||'').trim(),KEY2=String(process.env.SOUL_MESH_HMAC_SECRET||'').trim();
if(KEY1&&KEY2&&KEY1!==KEY2)throw new Error('MESH_SECRET_ALIAS_MISMATCH');
const SECRET=KEY1||KEY2;
const VERSION = '1.0';
const PROTOCOL = 'soul-mesh/1';
const CONTRACT_VERSION = '1.1.0';
const SELF = 'N01';
const hortaGatewayObserver = process.env.SOUL_HORTACORE_GATEWAY_OBSERVE==='true'
  ? (HOST==='127.0.0.1' && Buffer.byteLength(SECRET,'utf8')>=32
      ? await import('./hortacore-gateway-observer.mjs')
      : (()=>{throw new Error('HORTACORE_GATEWAY_PROOF_REQUIRES_AUTHENTICATED_LOOPBACK')})())
  : null;
const originCirculation=process.env.SOUL_N01_CIRCULATION_ENABLED==='true'&&HOST==='127.0.0.1'&&Buffer.byteLength(SECRET)>=32?await import('../src/core/mesh/FederatedCirculationReceiver.ts'):null;
if(process.env.SOUL_N01_SANDHI_OBSERVATION_ENABLED==='true'){
 if(!originCirculation||Buffer.byteLength(process.env.SOUL_N01_CIRCULATION_KEY||'')<32)throw Error('N01_SANDHI_REQUIRES_AUTHENTICATED_LEGACY_ROUTE');
 const {N01FederatedEventBridge}=await import('../src/core/mesh/N01FederatedEventBridge.ts');
 const {createN01LegacySandhiRoute}=await import('./n01-sandhi-legacy.mjs');
 const {HortaCoreSandhiReference}=await import('../src/core/mesh/HortaCoreSandhiReference.ts');
 const projection=new HortaCoreSandhiReference();
 const bridge=new N01FederatedEventBridge();bridge.register('CCRO',createN01LegacySandhiRoute(requestSara,ref=>projection.record(ref)));
 originCirculation.configureN01SandhiPublisher(async observation=>{
  const result=await bridge.publish('CCRO',observation);
  // Receipt states are explicitly logged; no replay of the owner operation.
  console.info(JSON.stringify({kind:'N01_SANDHI_OBSERVATION',cycle_id:observation.cycle_id,state:result.state,
    identity_link_state:result.identityLink?.state??'LACUNA',...(result.identityLink?.reference?{identity_reference:result.identityLink.reference}:{})}));
  return result;
 });
}
const saraOriginReady=process.env.SOUL_ORIGIN_CIRCULATION_V3_ENABLED==='true'&&HOST==='127.0.0.1'&&Buffer.byteLength(SECRET)>=32;
let observeV3Attestation;
if(process.env.SOUL_HORTACORE_V3_ATTESTATION_ENABLED==='true'){
 const {configuredV3AttestationKey,verifyV3Attestation}=await import('../src/core/mesh/HortaCoreV3Attestation.ts');
 const {HortaCoreSandhiReference}=await import('../src/core/mesh/HortaCoreSandhiReference.ts');
 const key=configuredV3AttestationKey(HOST,saraOriginReady);
 const projection=new HortaCoreSandhiReference();
 observeV3Attestation=ctx=>{
  // Generic controls/events need no identity-reference diagnostic. Only an
  // observation on the original authenticated relay can enter this witness.
  try{
   if(ctx.message.payload?.capability!==circulationCaps[0])return;
   const packet=ctx.message.payload.packet;
   if(JSON.parse(Buffer.from(packet.body_b64,'base64').toString('utf8'))?.data?.kind!=='ccro.sandhi.observation@1.0.0')return;
   const link=projection.recordV3Attested(verifyV3Attestation(ctx,key));
   console.info(JSON.stringify({kind:'N01_HORTACORE_V3_ATTESTATION',owner:packet.origin,correlation_id:ctx.message.correlationId,state:link.state,
      ...(link.reference?{reference:link.reference}:{reason:link.reason})}));
  }catch{/* Optional metadata must not turn owner response into an error. */}
 };
}

const circulationCaps=['soul.event.deliver@1.0.0','soul.vagus.regulate@1.0.0'];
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

// Same queue owner for native and mediated ingress; acceptance is not processing.
function enqueueClareiraPacket(packet) {
  if(!isClareiraPacket(packet)){clareiraIngress.errored++;return {status:400,payload:{code:'INVALID_CLAREIRA_PACKET'}};}
  if(clareiraIngress.queue.length>=CLAREIRA_MAX_QUEUE_SIZE){clareiraIngress.dropped++;return {status:429,payload:{code:'CLAREIRA_QUEUE_FULL',capacity:CLAREIRA_MAX_QUEUE_SIZE}};}
  clareiraIngress.queue.push(packet);clareiraIngress.ingested++;
  return {status:200,payload:{accepted:true,contractVersion:'1.0.0',correlationId:packet.correlationId,sourceId:packet.sourceId,queued:clareiraIngress.queue.length}};
}
const saraTaskEnabled=process.env.SOUL_SARA_OUTBOUND_MESH==='true';
const saraTaskKey=String(process.env.SOUL_SARA_OUTBOUND_KEY||'');
let saraTaskGateway=null;
if(saraTaskEnabled){
  if(HOST!=='127.0.0.1'||Buffer.byteLength(SECRET)<32||Buffer.byteLength(saraTaskKey)<32||
     [SECRET,process.env.SOUL_MESH_TOKEN,process.env.SOUL_MESH_N01_RELAY_TOKEN,process.env.SARA_SERVICE_TOKEN,process.env.SOUL_CONTINUITY_MESH_KEY].includes(saraTaskKey))
    throw new Error('SARA_TASK_REQUIRES_DISTINCT_KEY_AND_AUTHENTICATED_LOOPBACK');
  const {SoulMeshHttpTransport}=await import('../src/core/mesh/SoulMeshHttpTransport.ts');
  const {createSoulMeshMessage}=await import('../src/core/mesh/SoulMeshProtocol.ts');
  saraTaskGateway=createSaraOutboundGateway({key:saraTaskKey,dispatch:async(plan,r)=>{
    if(plan.wireTarget==='N01'){
      const out=enqueueClareiraPacket(plan.payload.packet);
      if(out.status!==200)throw new Error('SARA_N01_INGRESS_DENIED');
      return {responseId:crypto.randomUUID(),payload:out.payload};
    }
    const configured=String(process.env['SOUL_MESH_'+plan.wireTarget+'_URL']||'');
    const endpoint=new URL(configured);
    if(endpoint.protocol!=='http:'||endpoint.hostname!=='127.0.0.1'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!['','/'].includes(endpoint.pathname))throw new Error('SARA_TASK_PEER_NOT_CONFIGURED_LOOPBACK');
    const message=createSoulMeshMessage({source:'N01',target:plan.wireTarget,kind:'request',capability:plan.capability,payload:plan.payload,correlationId:r.correlation_id,meta:{runtime:'SARA.via.N01',traceId:r.correlation_id}});
    const t=new SoulMeshHttpTransport(endpoint.origin+'/api/soul-mesh',{strictPeer:plan.wireTarget,hmacSecret:SECRET,retries:0,timeoutMs:12000,headers:process.env.SOUL_MESH_TOKEN?{authorization:'Bearer '+process.env.SOUL_MESH_TOKEN}:{}});
    let reply; t.onMessage(m=>{reply=m});
    await t.send(message);
    if(!reply||reply.kind!=='response'||reply.payload?.status==='error'||reply.payload?.status==='blocked'||reply.payload?.status==='rejected')throw new Error('SARA_TASK_NATIVE_RESPONSE_REJECTED');
    return {responseId:reply.id,payload:reply.payload};
  }});
}
// One additional bounded owner ingress, reusing the existing Mesh and SARA relays.
let logicalGateway=null;
const localMeshPing=()=>({ok:true,nucleus:SELF});
if(saraOriginReady&&originCirculation){
 const keys={};
 for(const origin of ['SARA','CCRO']){
  const key=process.env['SOUL_LOGICAL_'+origin+'_GATEWAY_KEY']||'';
  if(!key)continue;
  const conflicting=Object.entries(process.env).some(([name,value])=>name.startsWith('SOUL_CIRCULATION_')&&name.endsWith('_KEY')&&value===key);
  if(Buffer.byteLength(key)<32||conflicting||[SECRET,process.env.SOUL_MESH_TOKEN,process.env.SARA_SERVICE_TOKEN,process.env.SARA_API_TOKEN,process.env.SOUL_SARA_OUTBOUND_KEY,process.env.SOUL_N01_CIRCULATION_KEY,...Object.values(keys)].includes(key))throw Error('LOGICAL_GATEWAY_DISTINCT_KEY_REQUIRED');
  keys[origin]=key;
 }
 if(Object.keys(keys).length){
  const {SoulMeshHttpTransport}=await import('../src/core/mesh/SoulMeshHttpTransport.ts');
  const {createSoulMeshMessage}=await import('../src/core/mesh/SoulMeshProtocol.ts');
  const send=async(target,cap,p,corr,withEnvelope=false)=>{
   const u=new URL(process.env['SOUL_MESH_'+target+'_URL']);
   if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('CIRCULATION_ROUTE');
   const m=createSoulMeshMessage({source:'N01',target,kind:'request',capability:cap,payload:p,correlationId:corr,meta:{runtime:'N01.logical.origin',traceId:corr}});
   const transport=new SoulMeshHttpTransport(u.origin+'/api/soul-mesh',{strictPeer:target,hmacSecret:SECRET,retries:0,timeoutMs:8000,headers:process.env.SOUL_MESH_TOKEN?{authorization:'Bearer '+process.env.SOUL_MESH_TOKEN}:{}});
   let reply;transport.onMessage(m=>{reply=m});await transport.send(m);
   if(!reply)throw Error('CIRCULATION_OWNER_UNCONFIRMED');
   if(reply.kind==='error'){const code=reply.payload?.code;throw Object.assign(Error(typeof code==='string'&&/^[A-Z][A-Z0-9_]{1,95}$/.test(code)?code:'CIRCULATION_OWNER_REJECTED'),{status:code==='CIRCULATION_RATE_LIMIT'||code==='CIRCULATION_CAPACITY'?429:code==='CIRCULATION_DUPLICATE'?409:code==='CIRCULATION_AUTH_REQUIRED'?403:502});}
   if(!reply.payload||typeof reply.payload!=='object'||Array.isArray(reply.payload))throw Error('CIRCULATION_MESH_OWNER_PAYLOAD_INVALID');
   return withEnvelope?reply:reply.payload;
  };
  logicalGateway=createLogicalOriginGateway({keys,dispatch:async r=>{
   const {target,capability:cap,payload,correlation_id:corr}=r;
   if(cap==='mesh.ping'){
    if(target==='N01')return {...localMeshPing(),scope:'LOCAL_MEDIATED_NATIVE_OPERATION'};
    if(target==='SARA'||target==='CCRO'){
     const op=target==='SARA'?'sara.audit':'sara.ccro.validate';
     return (await requestSara(op,target==='SARA'?{input:'autonomia transparência consentimento integridade'}:{},corr,{strictCorrelation:true,requireCorrelationEvidence:true})).payload;
    }
    if(target==='JEV'){const reply=await send('N07','jev.guardrail.validate@1.0.0',payload,corr,true);return projectJevGuardrail(reply.payload,corr,reply.correlationId);}
    return send(target,cap,{source:r.origin,mediator:'N01'},corr);
   }
   if(target==='N01')return originCirculation.receiveN01Circulation({source:'N01',target:'N01',kind:'request',capability:cap,correlationId:corr,timestamp:Date.now(),payload});
   if(target==='SARA'||target==='CCRO')return relayOriginCirculation({source:'N01',target:'N01',kind:'request',capability:SARA_ORIGIN_CIRCULATION,correlationId:corr,payload:{capability:cap,packet:payload}},{observeAttestation:observeV3Attestation});
   return send(target==='JEV'?'N07':target,cap,payload,corr);
  }});
 }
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
  timestamp:e.timestamp, transport:e.transport??e.meta?.transport??null, meta:e.meta??null, nonce
}); }
function canonicalLegacyResponse(body,nonce){ return JSON.stringify({
  version:'1.0', contractVersion:body.contractVersion, messageId:body.id, source:body.source,
  target:body.target, timestamp:body.timestamp, nonce, correlationId:body.correlationId,
  type:body.kind==='error'?'ERROR':'TASK_RESULT',
  payload:{capability:body.capability??'',payload:body.payload??{}}
}); }
function protocolHmacFor(body,nonce=body.nonce??body.meta?.nonce){ return crypto.createHmac('sha256',SECRET).update(body.source==='N07'?goRequest(body,nonce):canonicalProtocol(body,nonce),'utf8').digest('hex'); }
function protocolResponse(body,nonce=body.nonce??body.meta?.nonce){ 
  if(!SECRET)return body;
  const bytes=body.target==='N05'||body.target==='N06'?nativeCanonical(body,nonce):legacyResponse(body,nonce,body.target==='N07');
  return {...body,nonce,hmac:crypto.createHmac('sha256',SECRET).update(bytes,'utf8').digest('hex')};
}
function verifyProtocolEnvelope(e,req){
  if(!SECRET)return;
  if(!Number.isFinite(e.timestamp)||Math.abs(Date.now()-e.timestamp)>30_000)throw new Error('MESH_TIMESTAMP_OUT_OF_RANGE');
  const nonce=String(req.headers['x-soul-mesh-nonce']||e.nonce||e.meta?.nonce||'').trim();
  const headerNonce=String(req.headers['x-soul-mesh-nonce']||'').trim();
  const supplied=String(req.headers['x-soul-mesh-hmac']||'').trim();
  if(e.transport&&e.meta?.transport&&e.transport!==e.meta.transport)throw new Error('MESH_TRANSPORT_MISMATCH');
  if(e.hmac&&e.hmac!==supplied)throw new Error('MESH_HMAC_MISMATCH');
  if(!nonce || (headerNonce && headerNonce!==nonce) || (e.nonce&&e.nonce!==nonce) || (e.meta?.nonce&&e.meta.nonce!==nonce) || !/^[0-9a-f]{64}$/i.test(supplied))throw new Error('MESH_HMAC_INVALID');
  nonceCleanup();
  if(seenNonces.has(nonce))throw new Error('MESH_REPLAY_DETECTED');
  const expected=protocolHmacFor(e,nonce);
  const actual=Buffer.from(supplied,'hex'), wanted=Buffer.from(expected,'hex');
  if(actual.length!==wanted.length || !crypto.timingSafeEqual(actual,wanted))throw new Error('MESH_HMAC_INVALID');
  if(seenNonces.size>=8192)throw new Error('MESH_NONCE_WINDOW_FULL');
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
function capabilityList(){ return ['clareira.ingest','clareira.metrics','inference.intent','mesh.ping','mesh.health','mesh.discovery','mesh.register','mesh.heartbeat','mesh.delegate','mesh.capabilities','mesh.resident.describe@1.0.0','mesh.fusion.describe','mesh.capability.resolve','mesh.fusion.execute','mesh.supergpu.describe','mesh.supergpu.execute','mesh.supergpu.parallel','sara.health','sara.capabilities','sara.state','sara.cycle','sara.audit','sara.regenerate','sara.trace',...SARA_MESH_CAPABILITIES,...(originCirculation?.n01CirculationReady()?circulationCaps:[]),...(saraOriginReady?[SARA_ORIGIN_CIRCULATION]:[])]; }
function localFusionSnapshot(){ return {system:'SOUL',fusionVersion:FUSION_VERSION,reference:SELF,protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,nuclei:[SELF,...PEER_IDS].map(id=>({id,role:id===SELF?'host-reference-gateway':(peers.get(id)?.role||'independent-ai'),status:id===SELF?'online':(peers.get(id)?.status||'unknown'),endpoint:id===SELF?`http://${HOST}:${PORT}`:(peers.get(id)?.url||null),capabilities:id===SELF?capabilityList():(peers.get(id)?.capabilities||[]),channels:channelsFor(id)})),transports:TRANSPORTS,directionalChannels:84,directedLinks:(PEER_IDS.length+1)*PEER_IDS.length,endpointDirections:(PEER_IDS.length+1)*PEER_IDS.length*2,topologyEvidence:'STRUCTURAL_CONTRACT_ONLY',ownership:'native-per-nucleus',fusion:'federated-independent-runtimes',superGPU:superGPU.describe(),byokInference:{provider:'google-gemini',configured:Boolean(process.env.GEMINI_API_KEY?.trim())},sara:saraDescribe(),federatedProviders:{SARA:{owner:'SARA',transport:'HTTP',configured:saraConfigured(),operations:saraDescribe().operations}}}; }
function resolveOwner(capability){ if(capability==='inference.intent') return 'N01'; if(capability?.startsWith('clareira.')) return 'N01'; for(const peer of peers.values()) if(Array.isArray(peer.capabilities)&&peer.capabilities.includes(capability)) return peer.id; if(capability?.startsWith('inference.')||capability?.startsWith('conversation.')) return 'N02'; if(capability?.startsWith('audio.')||capability?.startsWith('speech.')||capability?.startsWith('multimodal.')) return 'N03'; if(capability?.startsWith('document.')||capability?.startsWith('tool:')||capability?.startsWith('tool.')||capability?.startsWith('artifact.')) return 'N04'; if(capability?.startsWith('orchestration.')||capability?.startsWith('dispatch.')) return 'N05'; if(capability?.startsWith('pilot.')||capability?.startsWith('cognitive.')||capability?.startsWith('support.')) return 'N06'; return null; }
function resolveCapability(capability){ if(typeof capability!=='string'||!capability.trim()) throw new Error('CAPABILITY_REQUIRED'); if(capability==='sara.hortacore.assess@1.0.0')return {capability,owner:null,provider:'SARA',available:false,reason:'EXPLICIT_ASSESSMENT_REQUIRED'}; if(capability.startsWith('sara.')) return {capability,owner:null,provider:'SARA',available:capability==='sara.health'?saraHealthConfigured():saraConfigured(),transport:'HTTP',nativeOwnership:false}; const owner=resolveOwner(capability); if(!owner) return {capability,owner:null,available:false,transport:null}; return {capability,owner,available:owner===SELF||Boolean(peers.get(owner)?.url),transport:owner===SELF?'IN_PROCESS':'REMOTE_MESH',nativeOwnership:true}; }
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
  failures.set(target,0); peer.lastSeen=Date.now(); peer.status='healthy'; return body;
 }catch(error){ const count=(failures.get(target)||0)+1; failures.set(target,count); if(count>=5) circuitOpenUntil.set(target,Date.now()+60_000); throw error; } finally{ clearTimeout(timer); } }
function bootstrapPeers(){ for(const id of PEER_IDS){ const endpoint=normalizeUrl(process.env[`SOUL_MESH_${id}_URL`]); if(endpoint) peers.set(id,{id,url:endpoint,capabilities:[],role:'independent-ai',lastSeen:Date.now(),status:'configured'}); } }
async function executeLocalCapability(task, correlationId) {
  if (task.capability === 'inference.intent') {
    return inferInitialIntent({ ...(task.payload || {}), correlationId });
  }
  throw new Error(`IN_PROCESS_EXECUTOR_UNAVAILABLE:${task.capability}`);
}
const superGPU=createSuperGPU({self:SELF,resolveOwner,forward,localExecute:executeLocalCapability});
async function executeUnified(capability,payload,correlationId){ if(capability==='inference.intent') return inferInitialIntent({...payload||{},correlationId}); if(capability.startsWith('sara.')) return (await requestSara(capability,payload,correlationId)).payload; const task={id:crypto.randomUUID(),capability,payload}; return superGPU.execute(task,correlationId); }
async function handle(req,res){ const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);
  if(req.method==='POST'&&url.pathname===LOGICAL_ORIGIN_PATH){
   if(!logicalGateway||req.socket.remoteAddress!=='127.0.0.1')return json(res,503,{code:'CIRCULATION_DISABLED'});
   try{const raw=await readSaraTaskBody(req);const out=await logicalGateway(raw,req.headers['x-logical-origin-hmac']);const body=Buffer.from(JSON.stringify(out.receipt));res.writeHead(out.status,{'content-type':'application/json','cache-control':'no-store',...(out.key?{'x-logical-receipt-hmac':signLogicalReceipt(out.key,body)}:{})});return res.end(body)}catch{return json(res,413,{code:'CIRCULATION_PAYLOAD_BOUND'})}
  }
  if(req.method==='POST'&&url.pathname===SARA_TASK_PATH){
    if(!saraTaskGateway)return json(res,503,{code:'SARA_TASK_DISABLED'});
    try{
      const raw=await readSaraTaskBody(req);
      const out=await saraTaskGateway(raw,req.headers['x-sara-task-hmac']);
      const body=Buffer.from(JSON.stringify(out.receipt));
      res.writeHead(out.status,{'content-type':'application/json','cache-control':'no-store','x-sara-receipt-hmac':signSaraReceipt(saraTaskKey,body)});
      return res.end(body);
    }catch{return json(res,413,{code:'SARA_TASK_INPUT_BOUND'});}
  }
  if(req.method==='GET'&&url.pathname==='/mesh/health')return json(res,200,{ok:true,nucleus:SELF,protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,timestamp:Date.now(),capabilities:capabilityList(),residentAgent:N01_RESIDENT_AGENT,peers:[...peers.values()].map(p=>({id:p.id,url:p.url,status:p.status,lastSeen:p.lastSeen})),byokInference:{provider:'google-gemini',configured:Boolean(process.env.GEMINI_API_KEY?.trim())}});
  if(req.method==='GET'&&url.pathname==='/mesh/discovery')return json(res,200,{nucleus:SELF,protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,capabilities:capabilityList(),peers:[...peers.values()],transports:TRANSPORTS,channels:channelsFor(SELF)});
  if(req.method==='GET'&&(url.pathname==='/mesh/fusion'||url.pathname==='/api/soul-fusion'))return json(res,200,localFusionSnapshot());
  if(req.method==='POST'&&url.pathname==='/api/soul-intake'){ try{ const body=await readBody(req); const requestCorrelationId=typeof req.headers['x-correlation-id']==='string'&&req.headers['x-correlation-id'].trim()?req.headers['x-correlation-id'].trim():crypto.randomUUID(); const result=await inferInitialIntent({...body,correlationId:requestCorrelationId}); return json(res,200,{ok:true,nucleus:SELF,correlationId:requestCorrelationId,capability:'inference.intent',result}); }catch(error){ return json(res,502,{ok:false,nucleus:SELF,capability:'inference.intent',error:error instanceof Error?error.message:'GEMINI_INTENT_INFERENCE_ERROR'}); } }
  if(req.method==='POST'&&url.pathname==='/mesh/register'){ const body=await readBody(req); if(!PEER_IDS.includes(body.nucleus)||!normalizeUrl(body.endpoint))return json(res,400,{error:'INVALID_REGISTRATION'}); const id=body.nucleus; const token=crypto.randomUUID(); registrationTokens.set(id,token); peers.set(id,{id,url:normalizeUrl(body.endpoint),capabilities:Array.isArray(body.capabilities)?body.capabilities:[],role:typeof body.role==='string'?body.role:'independent-ai',lastSeen:Date.now(),status:'registered'}); return json(res,200,{ok:true,nucleus:SELF,registered:id,token,heartbeatIntervalMs:60_000,transports:TRANSPORTS,contractVersion:CONTRACT_VERSION}); }
  if(req.method==='POST'&&url.pathname==='/mesh/heartbeat'){ const body=await readBody(req); const id=body.nucleus; const expected=registrationTokens.get(id); const provided=(req.headers.authorization||'').replace(/^Bearer\s+/i,''); if(!PEER_IDS.includes(id)||!expected||provided!==expected)return json(res,401,{error:'INVALID_HEARTBEAT_AUTH'}); const peer=peers.get(id); if(!peer)return json(res,404,{error:'PEER_NOT_REGISTERED'}); peer.lastSeen=Date.now(); peer.status='healthy'; if(normalizeUrl(body.endpoint))peer.url=normalizeUrl(body.endpoint); if(Array.isArray(body.capabilities))peer.capabilities=body.capabilities; return json(res,200,{ok:true,nucleus:SELF,peer:id,contractVersion:CONTRACT_VERSION,timestamp:Date.now()}); }
  if(req.method==='POST'&&(url.pathname==='/mesh/in'||url.pathname==='/mesh/out'||url.pathname==='/api/soul-mesh')){ try{ const message=await readBody(req); if(message.protocol===PROTOCOL){ verifyProtocolEnvelope(message,req); if(message.target!==SELF)throw new Error('MESH_TARGET_MISMATCH'); if(!message.source||!/^N0[1-7]$/.test(message.source)||message.source===SELF||!message.correlationId)throw new Error('INVALID_SOUL_MESH_MESSAGE'); if(message.contractVersion!==CONTRACT_VERSION)throw new Error('UNSUPPORTED_MESH_CONTRACT_VERSION'); const capability=message.capability; const respond=(kind,payload,status=200)=>{ const body={protocol:PROTOCOL,contractVersion:CONTRACT_VERSION,id:crypto.randomUUID(),correlationId:message.correlationId,source:SELF,target:message.source,kind,capability,payload,timestamp:Date.now(),meta:{runtime:'aeternum-core-29',transport:'HTTP',encoding:'json',version:CONTRACT_VERSION,traceId:message.correlationId}}; const nonce=crypto.randomUUID().replaceAll('-','').padEnd(32,'0').slice(0,32); const signed=SECRET?protocolResponse({...body,nonce,meta:{...body.meta,nonce}},nonce):body; if(hortaGatewayObserver&&capability==='mesh.ping'&&message.kind==='request')hortaGatewayObserver.observeGatewayPing(message,signed,res); return json(res,status,signed); }; if(capability===SARA_ORIGIN_CIRCULATION){if(!saraOriginReady||req.headers['x-soul-correlation-id']!==message.correlationId)return respond('error',{code:'CIRCULATION_AUTH_REQUIRED'},403);try{return respond('response',await relayOriginCirculation(message,{observeAttestation:observeV3Attestation}));}catch(e){return respond('error',{code:e.message},e.status??502);}} if(circulationCaps.includes(capability)){if(!originCirculation||req.headers['x-soul-correlation-id']!==message.correlationId)return respond('error',{code:'CIRCULATION_AUTH_REQUIRED'},403);try{return respond('response',await originCirculation.receiveN01Circulation(message));}catch(e){return respond('error',{code:e.message},e.status??502);}} if(capability==='clareira.metrics')return respond('response',clareiraMetrics()); if(capability==='clareira.ingest'){const out=enqueueClareiraPacket(message.payload?.packet);return respond(out.status===200?'response':'error',out.payload,out.status);} if(capability==='mesh.ping')return respond('response',localMeshPing()); if(capability==='mesh.resident.describe@1.0.0')return respond('response',N01_RESIDENT_AGENT); if(capability==='mesh.health')return respond('response',{ok:true,nucleus:SELF,peers:[...peers.keys()]}); if(capability==='mesh.discovery'||capability==='mesh.capabilities')return respond('response',{nucleus:SELF,capabilities:capabilityList(),peers:[...peers.values()],transports:TRANSPORTS,channels:channelsFor(SELF)}); if(capability==='mesh.fusion.describe')return respond('response',localFusionSnapshot()); if(capability==='mesh.capability.resolve'){ try{return respond('response',resolveCapability(message.payload?.capability));}catch(error){return respond('error',{code:error instanceof Error?error.message:'CAPABILITY_RESOLUTION_ERROR'},400);} } if(isSaraMeshCapability(capability)){try{return respond('response',await relaySaraMesh(message,SECRET));}catch(error){return respond('error',{code:error instanceof Error?error.message:'SARA_MESH_REQUEST_FAILED',provider:'SARA'},502);}} if(capability?.startsWith('sara.')){ try{return respond('response',await executeUnified(capability,message.payload,message.correlationId));}catch(error){return respond('error',{code:error instanceof Error?error.message:'SARA_REQUEST_FAILED',provider:'SARA'},502);} } if(capability==='inference.intent'){ try{return respond('response',await inferInitialIntent({...message.payload||{},correlationId:message.correlationId}));}catch(error){return respond('error',{code:error instanceof Error?error.message:'GEMINI_INTENT_INFERENCE_ERROR'},502);} } if(capability==='mesh.supergpu.describe')return respond('response',superGPU.describe()); if(capability==='mesh.supergpu.execute'){ try{const task=message.payload?.task;if(!task)return respond('error',{code:'SUPERGPU_TASK_REQUIRED'},400);return respond('response',await superGPU.execute(task,message.correlationId));}catch(error){return respond('error',{code:'SUPERGPU_EXECUTION_ERROR',detail:error instanceof Error?error.message:'Unknown error'},502);} } if(capability==='mesh.supergpu.parallel'){ try{const tasks=message.payload?.tasks;if(!Array.isArray(tasks))return respond('error',{code:'SUPERGPU_TASKS_REQUIRED'},400);return respond('response',await superGPU.executeParallel(tasks,message.correlationId));}catch(error){return respond('error',{code:'SUPERGPU_PARALLEL_EXECUTION_ERROR',detail:error instanceof Error?error.message:'Unknown error'},502);} } if(capability==='mesh.fusion.execute'){ try{const requested=message.payload?.capability;if(typeof requested!=='string')return respond('error',{code:'CAPABILITY_REQUIRED'},400);if(requested==='inference.intent')return respond('response',await inferInitialIntent({...message.payload?.payload||{},correlationId:message.correlationId}));return respond('response',await executeUnified(requested,message.payload?.payload,message.correlationId));}catch(error){return respond('error',{code:'CAPABILITY_EXECUTION_ERROR',detail:error instanceof Error?error.message:'Unknown error'},502);} } if(capability==='mesh.register')return respond('response',{ok:true,registry:[...peers.keys()]}); if(capability==='mesh.heartbeat')return respond('response',{ok:true,timestamp:Date.now()}); if(capability==='mesh.delegate'){ const target=message.payload?.target;if(!PEER_IDS.includes(target)||target===SELF)return respond('error',{code:'INVALID_DELEGATION_TARGET'},400); const delegatedPayload=await buildCognitiveDelegationPayload(message.payload?.payload||{},message.correlationId); return json(res,200,await forward(target,canonicalMessage(target,message.payload?.capability||'mesh.ping',delegatedPayload,message.correlationId))); } const owner=resolveOwner(capability); if(owner&&owner!==SELF)return json(res,200,await forward(owner,message)); return respond('error',{code:'CAPABILITY_NOT_IMPLEMENTED',capability},501); }
 verifyEnvelope(message); const capability=message.payload?.capability; if(capability===SARA_ORIGIN_CIRCULATION||circulationCaps.includes(capability))return json(res,403,{code:'CIRCULATION_NATIVE_REQUIRED'}); if(capability==='mesh.ping'||message.type==='PING')return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:{ok:true,nucleus:SELF}})); if(capability==='mesh.health')return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:{ok:true,nucleus:SELF,peers:[...peers.keys()]}})); if(capability==='mesh.discovery'||capability==='mesh.capabilities'||capability==='mesh.fusion.describe')return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:localFusionSnapshot()})); if(capability==='mesh.capability.resolve'){ const requested=message.payload?.capability;if(typeof requested!=='string')return json(res,400,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:'CAPABILITY_REQUIRED'}}));return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:resolveCapability(requested)})); } if(capability==='mesh.fusion.execute'||capability==='mesh.supergpu.execute'){ const requested=capability==='mesh.supergpu.execute'?message.payload?.task?.capability:message.payload?.capability;if(typeof requested!=='string')return json(res,400,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:'CAPABILITY_REQUIRED'}}));try{return json(res,200,await superGPU.execute({id:message.payload?.task?.id||crypto.randomUUID(),capability:requested,payload:message.payload?.task?.payload??message.payload?.payload},message.correlationId));}catch(error){return json(res,502,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:'SUPERGPU_EXECUTION_ERROR',detail:error instanceof Error?'error':error.message}}));} } if(capability?.startsWith('sara.')){ try{const saraPayload=message.payload&&typeof message.payload==='object'&&'payload' in message.payload?message.payload.payload:message.payload;return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:await executeUnified(capability,saraPayload,message.correlationId)}));}catch(error){return json(res,502,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:error instanceof Error?error.message:'SARA_REQUEST_FAILED',provider:'SARA'}}));} } if(capability==='inference.intent'){ try{return json(res,200,envelope({target:message.source,correlationId:message.correlationId,payload:await inferInitialIntent({...message.payload||{},correlationId:message.correlationId})}));}catch(error){return json(res,502,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:error instanceof Error?error.message:'GEMINI_INTENT_INFERENCE_ERROR'}}));} } const owner=resolveOwner(capability); if(owner&&owner!==SELF)return json(res,200,await forward(owner,message)); return json(res,501,envelope({target:message.source,correlationId:message.correlationId,type:'ERROR',payload:{code:'CAPABILITY_NOT_IMPLEMENTED',capability}})); }
 catch(error){return json(res,400,{ok:false,error:error instanceof Error?error.message:'MESH_ERROR'});} }
}

bootstrapPeers();
const server=http.createServer((req,res)=>handle(req,res).catch(error=>json(res,500,{ok:false,error:error instanceof Error?error.message:'INTERNAL_ERROR'})));
server.listen(PORT,HOST,()=>{
 console.log(`SOUL N01 Mesh/Fusion ${FUSION_VERSION} listening on ${HOST}:${PORT}`);
 if(hortaGatewayObserver&&process.env.SOUL_HORTACORE_GATEWAY_PROBE_ON_START==='true') void hortaGatewayObserver.probeConfiguredGatewayPeers().catch(error=>console.error('HORTACORE_GATEWAY_PROBE_FAILED',error instanceof Error?error.message:String(error)));
});
process.on('SIGTERM',()=>server.close()); process.on('SIGINT',()=>server.close());
