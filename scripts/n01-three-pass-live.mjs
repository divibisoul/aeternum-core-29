import {signN01CirculationPayload,verifyN01CirculationReceipt} from './n01-circulation-wire.mjs';
/** N01-origin integration harness. Actual native endpoints, no fake receiver. */
import {createServer} from 'vite';import crypto from 'node:crypto';import fs from 'node:fs/promises';
const allTargets=['N02','N03','N04','N05','N06','N07','SARA','CCRO','JEV'];
const targets=process.env.N01_THREE_TARGETS?process.env.N01_THREE_TARGETS.split(','):allTargets;
if(targets.some(x=>!allTargets.includes(x))||new Set(targets).size!==targets.length)throw new Error('TARGET_SELECTION_INVALID');
const env=process.env, secret=env.SOUL_MESH_HMAC_SECRET;
if(!secret||!env.N01_THREE_PROOF_OUTPUT)throw new Error('FIXTURE_ENV_REQUIRED');
for(const key of Object.keys(env).filter(k=>k.startsWith('SOUL_MESH_N')&&k.endsWith('_URL')))if(new URL(env[key]).hostname!=='127.0.0.1')throw new Error('LOOPBACK_ONLY');
const srv=await createServer({server:{middlewareMode:true},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
const rows=[];
const save=async row=>{rows.push(row);await fs.writeFile(env.N01_THREE_PROOF_OUTPUT,JSON.stringify(rows,null,2));console.log(JSON.stringify({source:'N01',target:row.target,mechanism:row.mechanism,state:row.state,detail:row.detail??null}));};
const unique=()=>crypto.randomUUID();
const pair={request:{state:{fixture:'n01 local contract'},model:'fixture',questions:{route:{type:'choice',instructions:'route',criteria:{one:'first',two:null}}}},response:{model:'fixture',answers:{route:{type:'choice',choice:'one',probabilities:{one:.9,two:.1}}}}};
try{
 const {N01FederatedEventBridge}=await srv.ssrLoadModule('/src/core/mesh/N01FederatedEventBridge.ts');
 const eventBridge=new N01FederatedEventBridge();
 const {VagusNerve}=await srv.ssrLoadModule('/src/core/neural/VagusNerve.ts');
 const {HomeostasisManager}=await srv.ssrLoadModule('/src/core/neural/HomeostasisManager.ts');
 const {SoulMeshHttpTransport}=await srv.ssrLoadModule('/src/core/mesh/SoulMeshHttpTransport.ts');
 const {createSoulMeshMessage}=await srv.ssrLoadModule('/src/core/mesh/SoulMeshProtocol.ts');
 const {requestSara}=await import('./sara-federation.mjs');
 const nerve=new VagusNerve(new HomeostasisManager());nerve.start();
 async function native(target,capability,payload,corr){
   const wireTarget=target==='JEV'?'N07':target;
   const ep=env['SOUL_MESH_'+wireTarget+'_URL'];
   if(!ep)throw new Error('PEER_ENDPOINT_UNCONFIGURED');
   const key=env['SOUL_N01_CIRCULATION_'+target+'_KEY'];
   if(key&&['soul.event.deliver@1.0.0','soul.vagus.regulate@1.0.0'].includes(capability)){
     if(key===secret||key===env.SOUL_MESH_TOKEN||key===env.SOUL_N01_CIRCULATION_KEY)throw new Error('N01_CIRCULATION_KEY_NOT_DISTINCT');
     payload=signN01CirculationPayload(target,capability,corr,payload,key);
   }
   const msg=createSoulMeshMessage({source:'N01',target:wireTarget,kind:'request',capability,payload,correlationId:corr,meta:{runtime:'N01.three-mechanism-proof',traceId:corr}});
   const t=new SoulMeshHttpTransport(ep+'/api/soul-mesh',{strictPeer:wireTarget,hmacSecret:secret,timeoutMs:10000,retries:0,headers:{authorization:'Bearer '+env.SOUL_MESH_TOKEN}});
   let reply;t.onMessage(m=>{reply=m});await t.send(msg);
   if(!reply)throw new Error('NO_AUTHENTICATED_RESPONSE');
   if(key&&reply.kind==='response'&&['soul.event.deliver@1.0.0','soul.vagus.regulate@1.0.0'].includes(capability))reply.payload=verifyN01CirculationReceipt(capability,corr,reply.payload,key);return reply;
 }
 const sara=async(cap,p,corr)=>requestSara(cap,p,corr,{strictCorrelation:true,requireCorrelationEvidence:true,...(cap==='sara.vagus.publish'&&env.SOUL_N01_CIRCULATION_KEY?{n01Circulation:true}:{})});
 function nativeResult(reply){if(reply.kind==='error'||['error','blocked','rejected','failed'].includes(reply.payload?.status))throw Object.assign(new Error('DESTINATION_REJECTED:'+JSON.stringify(reply.payload).slice(0,400)),{reply});return reply.payload;}
 async function directEvent(e){
   if(e.target==='SARA'||e.target==='CCRO'){
     const r=await sara('sara.vagus.publish',{vagus_version:'1.0',message_id:e.eventId,correlation_id:e.correlationId,source:'N01',target:e.target==='CCRO'?'CCRODomainAdapter':'SARA',priority:50,ttl:30000,type:'soul.event.observation@1.0.0',payload:e.data,provenance:{mechanism:'EVENT_BUS',logical_target:e.target}},e.correlationId);
     const receipt=r.payload.event;if(!receipt||receipt.correlation_id!==e.correlationId||receipt.source_module!=='N01')throw new Error('SARA_EVENT_IDENTITY_UNVERIFIED');
     const consumed=r.payload.event_receipt;if(consumed?.eventId===e.eventId&&consumed.consumer===e.target&&consumed.correlationId===e.correlationId&&consumed.state==='CONSUMED')return {state:'SUBSCRIBER_CONSUMED',evidence:r.payload};
     return {state:'BUS_ACCEPTED_NO_SUBSCRIBER_PROOF',evidence:r.payload};
   }
   const rep=await native(e.target,'soul.event.deliver@1.0.0',e,e.correlationId),p=nativeResult(rep);
   if(p.eventId!==e.eventId||p.consumer!==e.target||p.correlationId!==e.correlationId||p.state!=='CONSUMED')throw Object.assign(new Error('EVENT_CONSUMPTION_UNCONFIRMED'),{reply:rep});
   return {state:'SUBSCRIBER_CONSUMED',evidence:p};
 }
 for(const target of targets)eventBridge.register(target,directEvent);
 for(const target of targets)nerve.registerRemoteBranch(target,async cmd=>{
   let rep;
   if(target==='SARA'||target==='CCRO'){
     const r=await sara('sara.vagus.publish',{vagus_version:'1.0',message_id:cmd.id,correlation_id:cmd.causationId,source:'N01',target:target==='CCRO'?'CCRODomainAdapter':'SARA',priority:85,ttl:30000,type:'soul.vagus.calm@1.0.0',payload:{...cmd.payload,command:cmd.command,commandId:cmd.id},provenance:{mechanism:'DIGITAL_VAGUS',logical_target:target}},cmd.causationId);
     // Historical endpoint accepts observations, not necessarily commands. Require explicit effect receipt.
     const effect=r.payload.control_receipt;
     if(effect?.commandId===cmd.id&&effect.target===target&&effect.state==='APPLIED')return {target,commandId:cmd.id,causationId:cmd.causationId,state:'APPLIED',effect:effect.effect,evidence:effect};
     return {target,commandId:cmd.id,causationId:cmd.causationId,state:'UNCONFIRMED',reason:'SIGNAL_ACCEPTED_NO_CONTROL_EFFECT',evidence:r.payload};
   }
   try{
     rep=await native(target,'soul.vagus.regulate@1.0.0',{origin:'N01',target,commandId:cmd.id,causationId:cmd.causationId,command:cmd.command,processingRateFactor:cmd.payload.processingRateFactor,priority:cmd.priority},cmd.causationId);
     const p=nativeResult(rep);
     if(p.commandId!==cmd.id||p.target!==target||p.causationId!==cmd.causationId||p.state!=='APPLIED'||!p.effect)throw new Error('REMOTE_EFFECT_MISMATCH');
     return {target,commandId:cmd.id,causationId:cmd.causationId,state:'APPLIED',effect:p.effect,evidence:p};
   }catch(e){return {target,commandId:cmd.id,causationId:cmd.causationId,state:'UNCONFIRMED',reason:String(e.message),evidence:rep??e.reply??null};}
 });
 try{
 for(const target of targets){
   const meshCorr=unique();
   try{
     let p;
     if(target==='SARA'){p=(await sara('sara.audit',{input:'autonomia transparência consentimento integridade'},meshCorr)).payload;if(p.operation!=='audit')throw new Error('SARA_AUDIT_UNCONFIRMED');}
     else if(target==='CCRO'){p=(await sara('sara.ccro.validate',{},meshCorr)).payload;if(p.result?.valid!==true)throw new Error('CCRO_VALIDATION_UNCONFIRMED');}
     else if(target==='JEV'){p=nativeResult(await native(target,'jev.guardrail.validate@1.0.0',pair,meshCorr));const g=JSON.parse(p.metadata.jev_evidence_json);if(!g.valid||g.provider_executed!==false)throw new Error('JEV_VALIDATION_UNCONFIRMED');}
     else {p=nativeResult(await native(target,'mesh.ping',{source:'N01',purpose:'three-channel-origin-pass'},meshCorr));if(p.ok!==true||!(p.nucleus===target||target==='N03'&&p.handler==='N03.mesh.ping'))throw new Error('MESH_RECEIPT_IDENTITY_UNCONFIRMED');}
     await save({target,mechanism:'MESH',state:target.startsWith('N0')?'AUTHENTICATED_TRANSPORT_RECEIVED':'BOUNDED_NATIVE_OPERATION_VERIFIED',correlationId:meshCorr,evidence:p});
   }catch(e){await save({target,mechanism:'MESH',state:'FAILED',correlationId:meshCorr,detail:e.message,evidence:e.reply??null});}
   try{const e=await eventBridge.publish(target,{origin:'N01',fixture:true,value:17});await save({target,mechanism:'EVENT_BUS',...e});}
   catch(err){await save({target,mechanism:'EVENT_BUS',state:'FAILED',detail:err.message});}
   const receipt=await nerve.sendRemoteEfferent(target,'calm',{processingRateFactor:.5},.85,unique());
   // Prove actual scoped control: four event observations pass, fifth refused during the new window.
   if(receipt.state==='APPLIED'&&['SARA','CCRO','N02','N03','N04','N05','N06','N07','JEV'].includes(target)){
     const limited=[];
     for(let i=0;i<5;i++){
       try{const e=await eventBridge.publish(target,{origin:'N01',fixture:true,value:i});limited.push(e.state==='FAILED'?e.detail:e.state)}catch(err){limited.push(String(err.message))}
     }
     if(limited.slice(0,4).every(x=>x==='SUBSCRIBER_CONSUMED')&&limited[4].includes('CIRCULATION_RATE_LIMIT'))receipt.effectVerification=limited;
     else throw new Error('REMOTE_ADMISSION_EFFECT_UNCONFIRMED:'+JSON.stringify(limited));
   }
   await save({target,mechanism:'VAGUS',state:receipt.state,detail:receipt.reason,receipt});
 }
 }finally{nerve.stop();eventBridge.dispose()}
}finally{await srv.close()}
