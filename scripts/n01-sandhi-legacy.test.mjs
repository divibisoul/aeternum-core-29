import assert from 'node:assert/strict';
import {test} from 'node:test';
import http from 'node:http';
import {createHmac,createHash} from 'node:crypto';
import {createN01LegacySandhiRoute} from './n01-sandhi-legacy.mjs';
import {requestSara} from './sara-federation.mjs';
test('legacy signed HTTP round trip, exact CCRO receipt, generic acceptance is unconfirmed',async()=>{
 const key='local-N01-sara-circulation-key-xxxxxxxxxxx',token='local-api-token-distinct-xxxxxxxxxxxx';
 let commit=false,calls=0,badSign=false;
 const server=http.createServer(async(req,res)=>{
  const chunks=[];for await(const c of req)chunks.push(c);const raw=Buffer.concat(chunks);let body=JSON.parse(raw);
  assert.equal(req.url,'/v1/vagus');assert.equal(req.headers.authorization,'Bearer '+token);
  assert.equal(req.headers['x-n01-circulation-hmac'],createHmac('sha256',key).update(raw).digest('hex'));
  assert.equal(body.target,'CCRODomainAdapter');assert.equal(body.source,'N01');assert.equal(body.payload.kind,'ccro.sandhi.observation@1.0.0');calls++;
  const receipt={state:'CONSUMED',consumer:'CCRO',eventId:body.message_id,correlationId:body.correlation_id,ccro_validation:true};
  if(commit)receipt.sandhi={status:'SANDHI_COMMIT',local_record_complete:true,fruit_id:'SANDHI-FRUIT:fixture'};
  const response=Buffer.from(JSON.stringify({operation:'vagus',event:{event_id:body.message_id,source_module:'N01',correlation_id:body.correlation_id},event_receipt:receipt}));
  const sig=createHmac('sha256',key).update('receipt:'+createHash('sha256').update(raw).digest('hex')+':').update(response).digest('hex');
  res.writeHead(200,{'content-type':'application/json','X-Correlation-ID':body.correlation_id,'X-N01-Circulation-Receipt-Hmac':badSign?'0'.repeat(64):sig});res.end(response);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const saved={...process.env};
 try{
  process.env.SARA_SERVICE_URL='http://127.0.0.1:'+server.address().port;
  process.env.SARA_SERVICE_TOKEN=token;process.env.SOUL_N01_CIRCULATION_KEY=key;
  const route=createN01LegacySandhiRoute(requestSara);
  const event={eventId:'event-1',correlationId:'corr-1',origin:'N01',target:'CCRO',data:{kind:'ccro.sandhi.observation@1.0.0'}};
  assert.equal((await route(event)).state,'UNCONFIRMED');
  commit=true;assert.equal((await route({...event,eventId:'event-2'})).state,'SANDHI_COMMIT');
  badSign=true;await assert.rejects(route({...event,eventId:'event-3'}),/RECEIPT_AUTH_INVALID/);
  await assert.rejects(route({...event,target:'SARA'}),/ORIGIN_OR_TARGET/);
  assert.equal(calls,3);
 }finally{for(const k of ['SARA_SERVICE_URL','SARA_SERVICE_TOKEN','SOUL_N01_CIRCULATION_KEY'])saved[k]===undefined?delete process.env[k]:process.env[k]=saved[k];await new Promise(r=>server.close(r))}
});
