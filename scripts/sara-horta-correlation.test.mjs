import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { requestSara } from './sara-federation.mjs';
test('strict SARA bridge cannot substitute its request correlation for a missing echo',async()=>{
 const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({service:'SARA',ready:true,operations:[]}));});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const prevUrl=process.env.SARA_SERVICE_URL,prevToken=process.env.SARA_SERVICE_TOKEN;
 process.env.SARA_SERVICE_URL='http://127.0.0.1:'+server.address().port;process.env.SARA_SERVICE_TOKEN='disposable-token';
 try{await assert.rejects(requestSara('sara.capabilities',{},'correlation-required',{requireCorrelationEvidence:true}),/SARA_CORRELATION_EVIDENCE_REQUIRED/);}
 finally{if(prevUrl===undefined)delete process.env.SARA_SERVICE_URL;else process.env.SARA_SERVICE_URL=prevUrl;if(prevToken===undefined)delete process.env.SARA_SERVICE_TOKEN;else process.env.SARA_SERVICE_TOKEN=prevToken;await new Promise(resolve=>server.close(resolve));}
});
test('new assessment operation is not implicitly invokable through the legacy generic federation relay',async()=>{
 await assert.rejects(requestSara('sara.hortacore.assess@1.0.0',{proposal:{name:'not-approved'}},'probe'),/SARA_EXPLICIT_ASSESSMENT_REQUIRED/);
});
