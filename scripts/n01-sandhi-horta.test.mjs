import assert from 'node:assert/strict';
import {test} from 'node:test';
import http from 'node:http';
import {createHash,createHmac} from 'node:crypto';
import {createN01LegacySandhiRoute} from './n01-sandhi-legacy.mjs';
import {requestSara} from './sara-federation.mjs';
import {HortaCore} from '../src/core/hortaCore.ts';
import {HortaCoreSandhiReference} from '../src/core/mesh/HortaCoreSandhiReference.ts';
const sha=x=>createHash('sha256').update(x).digest('hex');
const key='fixture-N01-sara-hmac-disposable-xxxxxxxx',token='fixture-SARA-api-token-xxxxxxxx';
const cycle='identity-fixture-cycle',fruit='SANDHI-FRUIT:'+sha(JSON.stringify(['n01',cycle]));
const flow={eventId:'event-1',correlationId:'corr-observation-1',origin:'N01',target:'CCRO',data:{kind:'ccro.sandhi.observation@1.0.0',cycle_id:cycle,operation_correlation_id:'corr-native-1'}};
const committed={status:'SANDHI_COMMIT',local_record_complete:true,owner_attested:true,fruit_id:fruit,record_sha256:'1'.repeat(64),snapshot_sha256:'2'.repeat(64),identity_registration_status:'LOCAL_IDENTITY_REGISTERED',identity_registration_sha256:'3'.repeat(64),external_execution_verified:false,canonical_promotion:false,durability_state:'FILE_PERSISTED_NOT_RESTART_VERIFIED'};
test('actual signed HTTP projection, unverified/missing and timeout, dedup, conflict',async()=>{
 let mode='old',calls=0,proofDetails={};
 const srv=http.createServer(async(req,res)=>{
  const chunks=[];for await(const c of req)chunks.push(c);const raw=Buffer.concat(chunks);const b=JSON.parse(raw);calls++;
  assert.equal(req.headers['x-n01-circulation-hmac'],createHmac('sha256',key).update(raw).digest('hex'));
  if(mode==='timeout')return;
  let f={...committed};
  if(mode==='old'){delete f.identity_registration_sha256;delete f.identity_registration_status;}
  if(mode==='pending'){delete f.identity_registration_sha256;f.identity_registration_status='LAW_REGISTRATION_PENDING';}
  if(mode==='wrong')f.fruit_id='SANDHI-FRUIT:'+'7'.repeat(64);
  if(mode==='conflict')f.identity_registration_sha256='4'.repeat(64);
  if(mode==='mismatch')f.identity_registration_sha256='not-hash';
  const r={event_receipt:{eventId:b.message_id,correlationId:mode==='badcorr'?'wrong':b.correlation_id,consumer:'CCRO',state:'CONSUMED',ccro_validation:true,sandhi:f}};
  const bytes=Buffer.from(JSON.stringify(r));const h=createHmac('sha256',key).update('receipt:'+sha(raw)+':').update(bytes).digest('hex');
  proofDetails={request_body_sha256:sha(raw),response_body_sha256:sha(bytes),receipt_mac_sha256:sha(Buffer.from(h,'hex'))};
  res.writeHead(200,{'Content-Type':'application/json','X-Correlation-ID':b.correlation_id,'X-N01-Circulation-Receipt-Hmac':mode==='forged'?'0'.repeat(64):h});res.end(bytes);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const names=['SARA_SERVICE_URL','SARA_SERVICE_TOKEN','SOUL_N01_CIRCULATION_KEY'];const prior=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 process.env.SARA_SERVICE_URL='http://127.0.0.1:'+srv.address().port;process.env.SARA_SERVICE_TOKEN=token;process.env.SOUL_N01_CIRCULATION_KEY=key;
 const horta=new HortaCore();const projection=new HortaCoreSandhiReference(horta);const route=createN01LegacySandhiRoute(requestSara,ref=>projection.record(ref));
 const dispatch=()=>route({...flow,eventId:'event-'+calls,correlationId:'corr-observation-'+calls});
 try{
  for(const bad of ['old','pending','wrong','mismatch']){
   mode=bad;const x=await dispatch();assert.equal(x.state,'SANDHI_COMMIT');assert.equal(x.identityLink.state,'LACUNA');assert.equal(projection.read(fruit),null);assert.equal(horta.keys().length,0);
  }
  mode='forged';await assert.rejects(dispatch(),/RECEIPT_AUTH_INVALID/);assert.equal(horta.keys().length,0);
  mode='badcorr';await assert.rejects(dispatch(),/CONSUMPTION_UNCONFIRMED/);assert.equal(horta.keys().length,0);
  mode='valid';const x=await dispatch();assert.equal(x.identityLink.state,'LOCAL_REFERENCE_RECORDED');
  const saved=projection.read(fruit);assert.equal(saved.fruit_id,fruit);assert.equal(saved.identity_registration_sha256,committed.identity_registration_sha256);
  for(const [k,v] of Object.entries(proofDetails))assert.equal(saved.transport_proof[k],v);
  assert.equal(saved.partner_state,'LACUNA');assert.equal(saved.storage_scope,'PROCESS_LOCAL_N01_HORTACORE_REFERENCE_ONLY');assert.equal(saved.durable,false);
  assert.equal(horta.keys().length,1);assert.equal(horta.getRelationCycle('N01','CCRO','corr-native-1').fruit.scope,'CIRCULATION_ONLY');
  const before=horta.getChangeLog().length;
  saved.identity_registration_sha256='changed-copy';assert.equal(projection.read(fruit).identity_registration_sha256,committed.identity_registration_sha256);
  const dup=await dispatch();assert.equal(dup.identityLink.state,'LOCAL_REFERENCE_ALREADY_RECORDED');assert.equal(horta.getChangeLog().length,before);
  mode='conflict';const conflict=await dispatch();assert.equal(conflict.state,'SANDHI_COMMIT');assert.equal(conflict.identityLink.state,'LACUNA');assert.equal(horta.getChangeLog().length,before);
  mode='timeout';const priorCalls=calls;await assert.rejects(dispatch(),e=>e.name==='AbortError'||e.name==='TimeoutError');assert.equal(calls,priorCalls+1);
  assert.equal(horta.getChangeLog().length,before);
 }finally{for(const k of names)prior[k]===undefined?delete process.env[k]:process.env[k]=prior[k];srv.closeAllConnections();await new Promise(r=>srv.close(r))}
});
test('unverified adapter-shaped result cannot create a reference',async()=>{
 const state=new HortaCore();const projection=new HortaCoreSandhiReference(state);
 const fake=async()=>({provider:'SARA',correlationId:flow.correlationId,correlationVerified:true,
  transport_proof:{verified:true,scheme:'N01_SARA_LEGACY_HMAC_SHA256',request_body_sha256:'1'.repeat(64),response_body_sha256:'2'.repeat(64),receipt_mac_sha256:'3'.repeat(64)},
  payload:{event_receipt:{eventId:flow.eventId,correlationId:flow.correlationId,consumer:'CCRO',state:'CONSUMED',ccro_validation:true,sandhi:committed}}});
 const out=await createN01LegacySandhiRoute(fake,r=>projection.record(r))(flow);
 assert.equal(out.state,'SANDHI_COMMIT');assert.equal(out.identityLink.state,'LACUNA');assert.equal(state.keys().length,0);
});
test('bounded reference index never evicts, no hydration or duplicate write',()=>{
 const state=new HortaCore(),projection=new HortaCoreSandhiReference(state);
 const input=i=>({owner:'N01',logical_target:'CCRO',provider:'SARA',cycle_id:'cycle-'+i,fruit_id:'SANDHI-FRUIT:'+sha(JSON.stringify(['n01','cycle-'+i])),
   record_sha256:'1'.repeat(64),snapshot_sha256:'2'.repeat(64),identity_registration_sha256:'3'.repeat(64),
   operation_correlation_id:'native-'+i,event_id:'event-'+i,event_correlation_id:'corr-'+i,sara_durability_state:'PROCESS_LOCAL_NOT_DURABLE',
   transport_proof:{scheme:'N01_SARA_LEGACY_HMAC_SHA256',verified:true,request_body_sha256:'4'.repeat(64),response_body_sha256:'5'.repeat(64),receipt_mac_sha256:'6'.repeat(64)}});
 for(let i=0;i<128;i++)assert.equal(projection.record(input(i)).state,'LOCAL_REFERENCE_RECORDED');
 assert.equal(projection.record(input(128)).reason,'REFERENCE_CAPACITY');assert.equal(state.keys().length,128);
 assert.equal(projection.record(input(0)).state,'LOCAL_REFERENCE_ALREADY_RECORDED');assert.equal(state.getChangeLog().length,128);
 assert.equal(new HortaCoreSandhiReference(new HortaCore()).read(input(0).fruit_id),null);
});
