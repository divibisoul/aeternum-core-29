import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHmac} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {EventBus} from '../src/core/EventBus.ts';
import {nervoVago} from '../src/core/eventBus.ts';
import {N01CirculationReceiver,EVENT} from '../src/core/mesh/FederatedCirculationReceiver.ts';
import {N01FederatedEventBridge} from '../src/core/mesh/N01FederatedEventBridge.ts';

test('reproduce historical re-entry and topic-wide removal on the exact old checkout',async()=>{
 const root=process.env.N01_EVENT_BASELINE;
 assert.ok(root,'baseline checkout required');
 const [{EventBus:oldBus},{nervoVago:oldFacade}]=await Promise.all([
  import(pathToFileURL(resolve(root,'src/core/EventBus.ts')).href),
  import(pathToFileURL(resolve(root,'src/core/eventBus.ts')).href)]);
 let called=0;
 const off=oldBus.on('system:init',async data=>{called++;if(called<4)await oldBus.emit('system:init',data)});
 await oldBus.emit('system:init',{timestamp:1});off();
 assert.equal(called,4,'finite reproduction: direct recursion was not prevented');
 const a=()=>{},b=()=>{};
 const oa=oldFacade.on('system:init',a),ob=oldFacade.on('system:init',b);
 assert.equal(oldBus.listenerCount('system:init'),2);
 oldFacade.off('system:init',a);
 assert.equal(oldBus.listenerCount('system:init'),0,'historical failure: unrelated subscriber removed');
 oa();ob();
 console.log(JSON.stringify({scope:'N01_EVENTBUS_REPRODUCED_BASELINE',finiteReentrantInvocations:called,unrelatedSubscriberRemoved:true,infiniteExecutionAttempted:false}));
});

test('facade unsubscribe is precise and emit awaits subscriber',async()=>{
 let first=0,second=0,finished=false,core=0;
 const a=()=>first++,b=async()=>{await Promise.resolve();second++;finished=true};
 const oa=nervoVago.on('system:init',a),ob=nervoVago.on('system:init',b),oc=EventBus.on('system:init',()=>core++);
 try{nervoVago.off('system:init',a);await nervoVago.emit('system:init',{timestamp:1});
 assert.deepEqual([first,second,core,finished],[0,1,1,true]);assert.equal(EventBus.listenerCount('system:init'),2);}
 finally{oa();ob();oc();}
});

test('bounded dispatch detects causal return A-B-A but permits independent concurrent roots',async()=>{
 let outcome;let first=0,child=0;
 const offA=EventBus.on('system:init',async(data,context)=>{assert.ok(context);first++;await context.emit('system:ready',{modules:[]})});
 const offB=EventBus.on('system:ready',async(data,context)=>{assert.ok(context);child++;outcome=await context.emit('system:init',{timestamp:2})});
 try{
 const r=await EventBus.emitBounded('system:init',{timestamp:1},'cycle-test');
 assert.equal(first,1);assert.equal(child,1);assert.equal(outcome.state,'REJECTED');assert.equal(outcome.reason,'EVENT_CAUSAL_REENTRY');assert.equal(r.state,'PARTIAL');assert.equal(r.rejectedDescendants,1);
 }finally{offA();offB();}
 const roots=[];const o=EventBus.on('system:init',async(_,context)=>{roots.push(context.traceId);await Promise.resolve()});
 try{const result=await Promise.all(['a','b'].map(id=>EventBus.emitBounded('system:init',{timestamp:1},id)));
 assert.deepEqual(roots.sort(),['a','b']);assert.ok(result.every(r=>r.state==='DELIVERED'))}
 finally{o()}
});

test('shared bounded fan-out budget rejects surplus without dropping valid unrelated listeners',async()=>{
 let done=0,outcomes;
 const a=EventBus.on('system:init',async(_,ctx)=>{outcomes=await Promise.all(Array.from({length:65},()=>ctx.emit('system:ready',{modules:[]})))});
 const b=EventBus.on('system:ready',()=>{done++});
 try{const r=await EventBus.emitBounded('system:init',{timestamp:1},'budget');
 assert.equal(done,63);assert.equal(outcomes.filter(x=>x.reason==='EVENT_CAUSAL_BUDGET').length,2);assert.equal(r.rejectedDescendants,2);assert.equal(r.state,'PARTIAL');}
 finally{a();b()}
});

test('failure remains visible while healthy sibling receives; error event cannot re-enter root',async()=>{
 let healthy=0,errorObserved=0;
 const a=EventBus.on('system:init',()=>{throw Error('fixture listener failure')});
 const b=EventBus.on('system:init',()=>{healthy++});
 const c=EventBus.on('system:error',async(_,ctx)=>{errorObserved++;assert.equal((await ctx.emit('system:init',{timestamp:9})).reason,'EVENT_CAUSAL_REENTRY')});
 try{const r=await EventBus.emitBounded('system:init',{timestamp:1},'failure');
 assert.deepEqual([healthy,errorObserved,r.failed,r.completed,r.rejectedDescendants,r.state],[1,1,1,1,1,'PARTIAL']);}
 finally{a();b();c()}
});

test('real N01 owner receiver uses bounded local event dispatch, signs effect and rejects duplicate',async()=>{
 const key='fixture-owner-source-key-distinct-xxxxxxxx';
 const receiver=new N01CirculationReceiver('N01',key,Date.now,'N02');
 const corr='correlation-n01-event-local';let rejected;
 const off=EventBus.on('soul.federated.event.received',async(data,ctx)=>{assert.ok(ctx);rejected=await ctx.emit('soul.federated.event.received',data)});
 const body={origin:'N02',target:'N01',eventId:'event-bounded-receiver',correlationId:corr,type:'soul.observation',data:{kind:'test-local-observation',value:1}};
 const b64=Buffer.from(JSON.stringify(body)).toString('base64');
 const mac=(part,value)=>createHmac('sha256',key).update('soul.circulation/3'+part+'\nN02\nN01\n'+EVENT+'\n'+corr+'\n'+value).digest('hex');
 const message={source:'N02',target:'N01',kind:'request',capability:EVENT,correlationId:corr,timestamp:Date.now(),payload:{origin:'N02',target:'N01',body_b64:b64,originProof:mac('',b64)}};
 try{const response=await receiver.receive(message);assert.equal(response.consumerProof,mac('/receipt',response.receipt_b64));
 const decoded=JSON.parse(Buffer.from(response.receipt_b64,'base64').toString('utf8'));
 assert.equal(decoded.state,'CONSUMED');assert.equal(decoded.consumer,'N01');assert.equal(rejected.reason,'EVENT_CAUSAL_REENTRY');
 await assert.rejects(receiver.receive(message),/CIRCULATION_DUPLICATE/);
 console.log(JSON.stringify({scope:'ACTUAL_N01_LOCAL_EVENTBUS_CAUSAL_BOUNDARY',localOwnerReceipt:decoded.state,receiptAuthenticated:true,recursiveChildRejected:true,duplicateRejected:true,externalEffectClaim:false,distributedLoopProtectionVerified:false}));}
 finally{off();receiver.dispose();}
});

test('existing outbound bridge dispatches once and contains recursive observer',async()=>{
 const bridge=new N01FederatedEventBridge();let sends=0,child;
 bridge.register('N02',async event=>{sends++;assert.equal(event.target,'N02');return {state:'CONSUMED',detail:'fixture destination acknowledgement'}});
 const off=EventBus.on('soul.federated.event.outbound',async(event,ctx)=>{assert.ok(ctx);child=await ctx.emit('soul.federated.event.outbound',event)});
 try{const result=await bridge.publish('N02',{kind:'local-fixture'});
 assert.equal(result.sourceSubscriberInvocations,1);assert.equal(sends,1);assert.equal(child.reason,'EVENT_CAUSAL_REENTRY');assert.equal(result.state,'CONSUMED');
 }finally{off();bridge.dispose();}
});
