import test from 'node:test';
import assert from 'node:assert/strict';
import { SoulMeshRouter } from './SoulMeshRouter';
import { HortaCore } from '../hortaCore';
import { HortaCoreMeshBridge } from './HortaCoreMeshBridge';
import type { SoulMeshMessage,SoulMeshTransport } from './SoulMeshProtocol';
class Controlled implements SoulMeshTransport{
 handler?: (message:SoulMeshMessage)=>void|Promise<void>;
 sent:SoulMeshMessage[]=[];
 effect?:(m:SoulMeshMessage)=>Promise<void>;
 async send(m:SoulMeshMessage){this.sent.push(m);await this.effect?.(m)}
 onMessage(h:(m:SoulMeshMessage)=>void|Promise<void>){this.handler=h;return()=>{this.handler=undefined}}
 async incoming(m:SoulMeshMessage){await this.handler?.(m)}
}
function response(m:SoulMeshMessage, source:'N02'|'N03', capability=m.capability):SoulMeshMessage{
 return {...m,id:crypto.randomUUID(),source,target:'N01',kind:'response',capability,payload:{ok:true,nucleus:source},timestamp:Date.now()};
}
test('wrong peer and wrong capability cannot resolve a correlation or contaminate Horta circulation',async()=>{
 const t=new Controlled(),h=new HortaCore(),r=new SoulMeshRouter(t,'N01',1000);r.setTrafficObserver(new HortaCoreMeshBridge(h));
 t.effect=async m=>{
   await t.incoming(response(m,'N03'));
   await t.incoming(response(m,'N02','unrelated.operation'));
   await t.incoming(response(m,'N02'));
 };
 try{
   const reply=await r.request('N02','mesh.ping',{});
   await new Promise(resolve=>setTimeout(resolve,0));
   assert.equal(reply.source,'N02');assert.equal(reply.capability,'mesh.ping');
   assert.equal(h.getRelationCycle('N01','N03',reply.correlationId).fruit.state,'NO_OBSERVED_PULSE');
   const evidence=h.getRelationCycle('N01','N02',reply.correlationId);
   assert.equal(evidence.return.length,1);
   assert.equal(evidence.fruit.state,'RECIPROCAL_COMPLETED');
 }finally{r.close()}
});
test('timeout with unresolved transport releases Horta pressure and cannot be completed twice',async()=>{
 const t=new Controlled(),h=new HortaCore(),r=new SoulMeshRouter(t,'N01',20);
 r.setTrafficObserver(new HortaCoreMeshBridge(h));
 let finish:()=>void=()=>{};
 t.effect=()=>new Promise(resolve=>{finish=resolve});
 try{
   await assert.rejects(r.request('N02','mesh.ping',{}),/timeout/);
   const id=t.sent[0].correlationId;
   assert.equal(h.vascularHealth().inFlightBytes,0);
   assert.equal(h.getRelationCycle('N01','N02',id).fruit.state,'INCOMPLETE_OR_FAILED');
   finish();await new Promise(resolve=>setTimeout(resolve,0));
   assert.equal(h.vascularHealth().inFlightBytes,0);
   assert.equal(h.vascularHealth().failedPulses,1);
 }finally{r.close()}
});
test('duplicate request id never repeats the owned handler effect',async()=>{
 const t=new Controlled(),h=new HortaCore(),r=new SoulMeshRouter(t,'N01');
 r.setTrafficObserver(new HortaCoreMeshBridge(h));
 let count=0;
 r.onRequest('module.mutate',async()=>{count++;return{count}});
 const m:SoulMeshMessage={protocol:'soul-mesh/1',contractVersion:'1.1.0',id:'replayed-id',correlationId:'replayed-correlation',source:'N02',target:'N01',kind:'request',capability:'module.mutate',payload:{},timestamp:Date.now()};
 try{
  await Promise.all([t.incoming(m),t.incoming({...m})]);
  assert.equal(count,1);
  assert.equal(t.sent.filter(x=>x.kind==='response').length,1);
  assert.equal(t.sent.filter(x=>x.kind==='error').length,0);
  await t.incoming({...m});
  assert.equal(count,1);
  assert.equal(t.sent.filter(x=>x.kind==='error').length,1);
 }finally{r.close()}
});
test('closed router releases an unresolved transmit',async()=>{
 const t=new Controlled(),h=new HortaCore(),r=new SoulMeshRouter(t,'N01',10000);
 r.setTrafficObserver(new HortaCoreMeshBridge(h));t.effect=()=>new Promise(()=>{});
 const promise=r.request('N02','mesh.ping',{});
 await new Promise(resolve=>setTimeout(resolve,0));r.close();
 await assert.rejects(promise,/closed/);assert.equal(h.vascularHealth().inFlightBytes,0);
});
test('closing before scheduled dispatch prevents a new effect',async()=>{
 const t=new Controlled(),r=new SoulMeshRouter(t,'N01'); const p=r.request('N02','module.mutate',{});
 r.close();await assert.rejects(p,/closed/);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(t.sent.length,0);
 await assert.rejects(r.request('N02','mesh.ping',{}),/closed/);
});
test('event timeout releases Horta backpressure without claiming effect absent',async()=>{
 const t=new Controlled(),h=new HortaCore(),r=new SoulMeshRouter(t,'N01',20);
 r.setTrafficObserver(new HortaCoreMeshBridge(h));t.effect=()=>new Promise(()=>{});
 try{await assert.rejects(r.sendEvent('N02','state.write',{}),/timeout/);assert.equal(h.vascularHealth().inFlightBytes,0);assert.equal(h.vascularHealth().failedPulses,1)}finally{r.close()}
});
