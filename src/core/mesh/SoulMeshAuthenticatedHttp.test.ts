import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { SoulMeshHttpTransport } from './SoulMeshHttpTransport';
import { HortaCore } from '../hortaCore';
import { HortaCoreMeshBridge } from './HortaCoreMeshBridge';

const key='0123456789abcdef0123456789abcdef';
function legacy(response:any,nonce:string) {
  return JSON.stringify({version:'1.0',contractVersion:response.contractVersion,messageId:response.id,source:response.source,target:response.target,timestamp:response.timestamp,nonce,correlationId:response.correlationId,type:response.kind==='error'?'ERROR':'TASK_RESULT',payload:{capability:response.capability??'',payload:response.payload??{}}});
}
async function fixture(mode:'valid'|'forged'|'wrong-correlation'|'error',run:(url:string)=>Promise<void>) {
 const server=createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const m=JSON.parse(raw);
  const response:any={protocol:m.protocol,contractVersion:m.contractVersion,id:crypto.randomUUID(),correlationId:mode==='wrong-correlation'?'different':m.correlationId,source:m.target,target:m.source,kind:mode==='error'?'error':'response',capability:m.capability,payload:{ok:mode!=='error',nucleus:m.target},timestamp:Date.now(),nonce:crypto.randomUUID()};
  response.hmac=mode==='forged'?'0'.repeat(64):createHmac('sha256',key).update(legacy(response,response.nonce)).digest('hex');
  res.writeHead(mode==='error'?422:200,{'content-type':'application/json'});res.end(JSON.stringify(response));
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{await run('http://127.0.0.1:'+(server.address() as any).port+'/api/soul-mesh')}finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
}
const request=()=>({protocol:'soul-mesh/1' as const,contractVersion:'1.1.0' as const,id:crypto.randomUUID(),correlationId:crypto.randomUUID(),source:'N01' as const,target:'N02' as const,kind:'request' as const,capability:'mesh.ping',payload:{},timestamp:Date.now()});
test('strict transport rejects forged and wrong-correlation return before Horta observation',async()=>{
 for(const mode of ['forged','wrong-correlation'] as const)await fixture(mode,async url=>{
  const t=new SoulMeshHttpTransport(url,{hmacSecret:key,strictPeer:'N02',retries:0});
  let observed=0;t.onMessage(()=>{observed++});
  await assert.rejects(t.send(request()),/AUTHENTICATION|CORRELATION/);
  assert.equal(observed,0);
 });
});
test('strict authenticated real HTTP preserves both directions and signed error is not success',async()=>{
 for(const mode of ['valid','error'] as const)await fixture(mode,async url=>{
  const t=new SoulMeshHttpTransport(url,{hmacSecret:key,strictPeer:'N02',retries:0});
  const h=new HortaCore(),b=new HortaCoreMeshBridge(h);const m=request();
  t.onMessage(r=>b.onReceive(r));
  const receipt=b.beforeSend(m);
  await t.send(m);b.afterSend(m,receipt);
  const fruit=h.getRelationCycle('N01','N02',m.correlationId).fruit;
  assert.equal(fruit.state,mode==='valid'?'RECIPROCAL_COMPLETED':'INCOMPLETE_OR_FAILED');
 });
});
