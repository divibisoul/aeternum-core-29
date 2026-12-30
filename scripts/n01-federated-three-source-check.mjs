import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({server:{middlewareMode:true},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
try{
 const {EventBus}=await server.ssrLoadModule('/src/core/EventBus.ts');
 const {VagusNerve}=await server.ssrLoadModule('/src/core/neural/VagusNerve.ts');
 const {HomeostasisManager}=await server.ssrLoadModule('/src/core/neural/HomeostasisManager.ts');
 const nerve=new VagusNerve(new HomeostasisManager());
 const received=[];
 // Removing a topic during dispatch must not reconstitute the old listener.
 EventBus.on('soul.federated.event.outbound',()=>EventBus.off('soul.federated.event.outbound'));
 await EventBus.emit('soul.federated.event.outbound',{eventId:'one',origin:'N01',target:'N02',correlationId:'corr',type:'soul.observation',data:{n:1}});
 assert.equal(EventBus.listenerCount('soul.federated.event.outbound'),0);
 nerve.registerRemoteBranch('N02',async cmd=>{received.push(cmd);return {target:'N02',commandId:cmd.id,causationId:cmd.causationId,state:'APPLIED',effect:'FIXTURE_ONLY'}});
 nerve.start();
 try{
 const a=await nerve.sendRemoteEfferent('N02','calm',{processingRateFactor:.9},.9,'cause-1');
 assert.equal(a.state,'APPLIED');assert.equal(received.length,1);assert.equal(received[0].causationId,'cause-1');
 const bad=await nerve.sendRemoteEfferent('N03','calm',{processingRateFactor:.9},.9,'cause-2');assert.equal(bad.state,'REJECTED');
 }finally{nerve.stop()}
 console.log('Local source unit test only; no remote deployment evidence.');
}finally{await server.close()}
