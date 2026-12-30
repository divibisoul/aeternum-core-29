import test from 'node:test';
import assert from 'node:assert/strict';
import { SoulMeshMultiplexTransport } from './SoulMeshMultiplexTransport';
import type { SoulMeshMessage,SoulMeshTransport } from './SoulMeshProtocol';
class Transport implements SoulMeshTransport{
 count=0;
 constructor(private readonly fail:boolean){}
 async send(){this.count++;if(this.fail)throw new Error('remote effect unknown')}
 onMessage(){return()=>{}}
}
const m=(capability:string):SoulMeshMessage=>({protocol:'soul-mesh/1',contractVersion:'1.1.0',id:'id',correlationId:'corr',source:'N01',target:'N02',kind:'request',capability,payload:{},timestamp:Date.now()});
test('ambiguous mutating delivery never fails over to a second transport',async()=>{
 const a=new Transport(true),b=new Transport(false),mux=new SoulMeshMultiplexTransport([a,b]);
 try{await assert.rejects(mux.send(m('neural.learn')),/DELIVERY_UNCERTAIN/);assert.equal(a.count,1);assert.equal(b.count,0)}finally{mux.close()}
});
test('read-only ping may fall back after a failed transport',async()=>{
 const a=new Transport(true),b=new Transport(false),mux=new SoulMeshMultiplexTransport([a,b]);
 try{await mux.send(m('mesh.ping'));assert.equal(a.count,1);assert.equal(b.count,1)}finally{mux.close()}
});
test('a proven pre-dispatch failure permits mutation failover without duplicating effect',async()=>{
 const { SoulMeshNotDispatchedError }=await import('./SoulMeshProtocol');
 const a={count:0,async send(){this.count++;throw new SoulMeshNotDispatchedError('local circuit open')},onMessage(){return()=>{}}};
 const b=new Transport(false),mux=new SoulMeshMultiplexTransport([a,b]);
 try{await mux.send(m('neural.learn'));assert.equal(a.count,1);assert.equal(b.count,1)}finally{mux.close()}
});
test('same message ID is deduplicated only within the same source authority',async()=>{
 class Incoming implements SoulMeshTransport{
   handler?: (m:SoulMeshMessage)=>void|Promise<void>;
   async send(){}
   onMessage(h:(m:SoulMeshMessage)=>void|Promise<void>){this.handler=h;return()=>{}}
 }
 const t=new Incoming(),mux=new SoulMeshMultiplexTransport([t]);let received=0;mux.onMessage(()=>{received++});
 const original=m('mesh.ping');
 try{
   await t.handler?.(original);await t.handler?.({...original});
   await t.handler?.({...original,source:'N03'});
   assert.equal(received,2);
 }finally{mux.close()}
});
