import { strict as assert } from 'node:assert';
import test from 'node:test';
import { HortaCore } from '../hortaCore';
import { HortaCoreMeshBridge } from './HortaCoreMeshBridge';

const message:any={protocol:'soul-mesh/1',contractVersion:'1.1.0',id:'m1',correlationId:'c1',source:'N01',target:'N02',kind:'event',capability:'mesh.test',payload:{ok:true},timestamp:Date.now()};

test('HortaCore vascular layer tracks pressure, flow and backpressure',()=>{
  const h=new HortaCore();
  const vessel=h.ensureVessel('N01','N02',{capacityBytes:10,resistance:2});
  assert.equal(vessel.lastPressure,1);
  const pulse=h.beginVascularPulse({source:'N01',target:'N02',bytes:4,correlationId:'c1'});
  assert.equal(h.getVessel(vessel.id)?.inFlightBytes,4);
  assert.equal(h.getVessel(vessel.id)?.lastPerfusionIndex,0.3);
  h.completeVascularPulse(pulse.id,'completed');
  assert.equal(h.vascularHealth().completedPulses,1);
  const first=h.beginVascularPulse({source:'N01',target:'N02',bytes:10});
  assert.throws(()=>h.beginVascularPulse({source:'N01',target:'N02',bytes:1}),/HORTA_VESSEL_BACKPRESSURE/);
  h.completeVascularPulse(first.id,'failed','test');
  assert.equal(h.vascularHealth().rejectedPulses,1);
});
test('HortaCore Mesh bridge records real message circulation hooks',()=>{
  const h=new HortaCore(); const b=new HortaCoreMeshBridge(h);
  const receipt=b.beforeSend(message);
  b.afterSend(message,receipt);
  b.onReceive({...message,id:'m2',correlationId:'c2',source:'N02',target:'N01'});
  const health=h.vascularHealth();
  assert.equal(health.completedPulses,2);
  assert.equal(health.vesselCount,2);
});

import { SoulMeshRouter } from './SoulMeshRouter';
import type { SoulMeshMessage, SoulMeshTransport } from './SoulMeshProtocol';

function loopbackPair(): [SoulMeshTransport,SoulMeshTransport] {
  const handlers = [new Set<(m:SoulMeshMessage)=>void|Promise<void>>(),new Set<(m:SoulMeshMessage)=>void|Promise<void>>()];
  const transport=(own:number,other:number):SoulMeshTransport=>({
    async send(message){ for(const handle of handlers[other]) await handle(message); },
    onMessage(handler){ handlers[own].add(handler); return ()=>{handlers[own].delete(handler)}; }
  });
  return [transport(0,1),transport(1,0)];
}
test('real router handlers give both sides correlated reciprocal circulation, including the responder egress',async()=>{
  const [a,b]=loopbackPair();
  const h1=new HortaCore(),h2=new HortaCore();
  const r1=new SoulMeshRouter(a,'N01'),r2=new SoulMeshRouter(b,'N02');
  r1.setTrafficObserver(new HortaCoreMeshBridge(h1));r2.setTrafficObserver(new HortaCoreMeshBridge(h2));
  r2.onRequest('mesh.test',message=>({actual:message.payload}));
  try{
    const response=await r1.request('N02','mesh.test',{k:3});
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.deepEqual(response.payload,{actual:{k:3}});
    for(const core of [h1,h2]){
      const relation=core.getRelationCycle('N01','N02',response.correlationId);
      assert.equal(relation.fruit.state,'RECIPROCAL_COMPLETED');
      assert.equal(relation.outbound[0]?.kind,'request');
      assert.equal(relation.return[0]?.kind,'response');
      assert.equal(relation.structuralLinks.length,2);
    }
  }finally{r1.close();r2.close()}
});
test('error return is not a successful operation merely because the message circulated',async()=>{
  const [a,b]=loopbackPair();
  const h1=new HortaCore(),h2=new HortaCore();
  const r1=new SoulMeshRouter(a,'N01'),r2=new SoulMeshRouter(b,'N02');
  r1.setTrafficObserver(new HortaCoreMeshBridge(h1));r2.setTrafficObserver(new HortaCoreMeshBridge(h2));
  r2.onRequest('mesh.fail',()=>{throw new Error('actual-handler-failure')});
  try{
    await assert.rejects(r1.request('N02','mesh.fail',{}),/actual-handler-failure/);
    await new Promise(resolve=>setTimeout(resolve,0));
    const correlation=h1.getVascularFlowLog().find(e=>e.pulse.kind==='request')?.pulse.correlationId;
    assert.ok(correlation);
    for(const core of [h1,h2]){
      const relation=core.getRelationCycle('N01','N02',correlation);
      assert.equal(relation.fruit.state,'INCOMPLETE_OR_FAILED');
      assert.equal(relation.return[0]?.kind,'error');
    }
  } finally{r1.close();r2.close()}
});
