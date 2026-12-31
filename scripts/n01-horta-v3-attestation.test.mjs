import assert from 'node:assert/strict';import {test} from 'node:test';import {createHash,createHmac} from 'node:crypto';
import {relayOriginCirculation,SARA_ORIGIN_CIRCULATION} from './sara-origin-circulation.mjs';
import {HortaCore} from '../src/core/hortaCore.ts';import {HortaCoreSandhiReference} from '../src/core/mesh/HortaCoreSandhiReference.ts';
const key='fixture-Horta-attestation-only-xxxxxxxxxxxx',badkey='fixture-different-attestation-key-yyyyyyyyyyy';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=JSON.stringify,canon=v=>json(v,Object.keys(v).sort()),header='X-SARA-N01-Sandhi-Attestation',domain='soul.horta.sandhi.attestation/1\n',CAP='soul.event.deliver@1.0.0',now=1798675000000;
function fixture(i=0,override={}){
 const owner='N02',target='CCRO',cycle='cycle-'+i,corr='event-corr-'+i,event='event-'+i,native='native-'+i;
 const raw=Buffer.from(json({origin:owner,target,eventId:event,correlationId:corr,type:'soul.observation',data:{kind:'ccro.sandhi.observation@1.0.0',cycle_id:cycle,operation_correlation_id:native}}));
 const packet={origin:owner,target,body_b64:raw.toString('base64'),originProof:'a'.repeat(64)};
 const message={source:owner,target:'N01',kind:'request',capability:SARA_ORIGIN_CIRCULATION,correlationId:corr,payload:{capability:CAP,packet}};
 const fid='SANDHI-FRUIT:'+sha(json([owner.toLowerCase(),cycle]));
 const fruit={status:'SANDHI_COMMIT',appended:true,local_record_complete:true,owner_attested:true,external_execution_verified:false,canonical_promotion:false,recovery_trace_verified:false,fruit_id:fid,record_sha256:'1'.repeat(64),snapshot_sha256:'2'.repeat(64),identity_registration_sha256:'3'.repeat(64),identity_registration_status:'LOCAL_IDENTITY_REGISTERED',version_id:i+1,durability_state:'FILE_PERSISTED_NOT_RESTART_VERIFIED',domain_event:{event_type:'SANDHI_COMMIT',cycle_id:cycle,origin:owner,target,fruit_id:fid},...override};
 const bytes=Buffer.from(json({state:'CONSUMED',origin:owner,consumer:target,eventId:event,correlationId:corr,bodySha256:sha(raw),ccro_validation:true,sandhi:fruit})),result={receipt_b64:bytes.toString('base64'),consumerProof:'b'.repeat(64)},responseBytes=Buffer.from(json(result));
 return {message,result,fid,make:request=>({schema:'soul.horta.sandhi.attestation/1',issuer:'SARA',audience:'N01',owner,target,capability:CAP,event_id:event,event_correlation_id:corr,cycle_id:cycle,operation_correlation_id:native,request_sha256:sha(request),response_sha256:sha(responseBytes),owner_body_sha256:sha(raw),owner_receipt_sha256:sha(bytes),consumer_proof_sha256:sha(result.consumerProof),fruit_id:fid,record_sha256:fruit.record_sha256,snapshot_sha256:fruit.snapshot_sha256,identity_registration_sha256:fruit.identity_registration_sha256,version_id:fruit.version_id,status:'SANDHI_COMMIT',durability_state:fruit.durability_state,issued_at_ms:now-100,expires_at_ms:now+9900}),responseBytes};
}
async function deliver(f,observer,mode='valid'){
 let calls=0;const out=await relayOriginCirculation(f.message,{base:'http://127.0.0.1:9999',token:'fixture-bearer',observeAttestation:observer,fetcher:async(_url,o)=>{
  calls++;const a=f.make(o.body);
  const edits={stale:{issued_at_ms:now-20000,expires_at_ms:now-10000},future:{issued_at_ms:now+10000,expires_at_ms:now+20000},owner:{owner:'N03'},target:{target:'SARA'},corr:{event_correlation_id:'wrong'},event:{event_id:'wrong'},cycle:{cycle_id:'other'},fruit:{fruit_id:'SANDHI-FRUIT:'+'c'.repeat(64)},request:{request_sha256:'c'.repeat(64)},response:{response_sha256:'c'.repeat(64)},inner:{owner_body_sha256:'c'.repeat(64)},receipt:{owner_receipt_sha256:'c'.repeat(64)},proof:{consumer_proof_sha256:'c'.repeat(64)},identity:{identity_registration_sha256:'c'.repeat(64)},version:{version_id:99}};
  Object.assign(a,edits[mode]??{});const b=Buffer.from(mode==='duplicate'?canon(a).replace('"issuer":"SARA"','"issuer":"SARA","issuer":"SARA"'):canon(a)).toString('base64');
  const headers=mode==='missing'?{}:{[header]:mode==='oversized'?'A'.repeat(4097):mode==='malformed'?'!!!!':b,[header+'-Hmac']:createHmac('sha256',mode==='badmac'?badkey:key).update(domain+b).digest('hex')};
  return new Response(f.responseBytes,{status:200,headers:{'X-Correlation-ID':f.message.correlationId,...headers}});
 }});assert.deepEqual(out,f.result);assert.equal(calls,1);
}
test('original relay returns exact owner receipt and invokes bounded optional observer',async()=>{let called=0;await deliver(fixture(),()=>{called++});assert.equal(called,1);});
test('fresh SARA verified witness only, no forged/stale/cross proof, dedupe and capacity',async()=>{
 const {verifyV3Attestation}=await import('../src/core/mesh/HortaCoreV3Attestation.ts');const horta=new HortaCore(),projection=new HortaCoreSandhiReference(horta);let last;
 const observe=ctx=>{last=projection.recordV3Attested(verifyV3Attestation(ctx,key,()=>now));};
 for(const mode of ['missing','badmac','stale','future','owner','target','corr','event','cycle','fruit','request','response','inner','receipt','proof','identity','version','duplicate','malformed','oversized']){
  await deliver(fixture(),observe,mode);assert.equal(last.state,'LACUNA',mode);assert.equal(horta.keys().length,0);
 }
 assert.equal(projection.recordV3Attested({verified:true}).state,'LACUNA');
 for(const override of [{status:'UNCONFIRMED'},{appended:false},{identity_registration_status:'LAW_REGISTRATION_PENDING'},{recovery_trace_verified:true}]){
  await deliver(fixture(0,override),observe);assert.equal(last.state,'LACUNA');assert.equal(horta.keys().length,0);
 }
 const f=fixture();await deliver(f,observe);assert.equal(last.state,'LOCAL_REFERENCE_RECORDED');const saved=projection.read(f.fid);
 assert.equal(saved.schema,'soul.horta.sandhi.reference/2');assert.equal(saved.owner,'N02');assert.equal(saved.partner_state,'LACUNA');assert.equal(saved.durable,false);assert.equal(saved.attestation_scope,'SARA_ATTESTED_OWNER_AUTH_NOT_N01_INDEPENDENT');assert.equal(saved.participant_roles.mediator,'N01');assert.equal(saved.participant_roles.ingress_source,'N02');assert.equal(saved.transport_proof.scheme,'SARA_N01_LEDGER_ATTESTATION_HMAC_SHA256');assert.equal(saved.identity_registration_sha256,'3'.repeat(64));assert.ok(!json(saved).includes(key));
 saved.identity_registration_sha256='changed';assert.equal(projection.read(f.fid).identity_registration_sha256,'3'.repeat(64));
 await deliver(f,observe);assert.equal(last.state,'LOCAL_REFERENCE_ALREADY_RECORDED');assert.equal(horta.getChangeLog().length,1);
 await deliver(fixture(0,{identity_registration_sha256:'e'.repeat(64)}),observe);assert.equal(last.state,'LACUNA');
 for(let i=1;i<128;i++){await deliver(fixture(i),observe);assert.equal(last.state,'LOCAL_REFERENCE_RECORDED');}
 await deliver(fixture(128),observe);assert.equal(last.reason,'REFERENCE_CAPACITY');assert.equal(horta.keys().length,128);assert.equal(new HortaCoreSandhiReference(new HortaCore()).read(f.fid),null);
 await deliver(fixture(129),()=>{throw Error('optional observer failure')});
});
