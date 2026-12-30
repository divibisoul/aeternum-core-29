import { strict as assert } from 'node:assert';
import test from 'node:test';
import { HortaCore } from './hortaCore';
import { AeternumHortaCore } from '../../lib/aeternum/HortaCore';

test('legacy Aeternum facade delegates state to the single canonical HortaCore', () => {
  const canonical = new HortaCore();
  const legacyFacade = new AeternumHortaCore(2000, canonical);

  legacyFacade.set('organ.state', { healthy: true });
  assert.deepEqual(canonical.get('organ.state'), { healthy: true });
  assert.equal(legacyFacade.get('organ.state')?.healthy, true);
  assert.equal(legacyFacade.isBackedBy(canonical), true);
  assert.equal(legacyFacade.isBackedBy(new HortaCore()), false);

  const vessel = canonical.ensureVessel('N01', 'N02', { capacityBytes: 32, resistance: 2 });
  legacyFacade.set(`vascular.vessel.${vessel.id}.marker`, 'present');

  assert.equal(legacyFacade.get(`vascular.vessel.${vessel.id}.marker`), 'present');
  assert.equal(canonical.get(`vascular.vessel.${vessel.id}.marker`), 'present');
});

test('canonical HortaCore preserves the legacy 2000-change retention window', () => {
  const canonical = new HortaCore();
  for (let index = 0; index < 2001; index += 1) {
    canonical.set('retention.probe', index);
  }
  const log = canonical.getChangeLog();
  assert.equal(log.length, 2000);
  assert.equal(log[0].sequence, 2);
  assert.equal(log.at(-1)?.sequence, 2001);
});

test('legacy facade preserves asynchronous observer compatibility', async () => {
  const canonical = new HortaCore();
  const legacyFacade = new AeternumHortaCore(2000, canonical);
  let observed = false;
  legacyFacade.observe('async.probe', async () => {
    await Promise.resolve();
    observed = true;
  });
  legacyFacade.set('async.probe', true);
  await Promise.resolve();
  assert.equal(observed, true);
});
test('one HortaCore can multiply a correlated response through vascular branches', () => {
  const horta = new HortaCore();

  const flow = horta.beginSynergisticPulse({
    source: 'N01',
    targets: ['N02', 'N03', 'N04'],
    bytes: 8,
    correlationId: 'corr-synergy-1',
    capability: 'mesh.cooperation',
    role: 'organ-cooperation',
  });

  assert.equal(flow.status, 'accepted');
  assert.equal(flow.acceptedPulseIds.length, 3);
  assert.equal(horta.listFunctionalLinks().length, 3);

  for (const pulseId of flow.acceptedPulseIds) {
    const pulse = horta.getVascularFlowLog();
    assert.ok(Array.isArray(pulse));
    horta.completeVascularPulse(pulseId, 'completed');
  }

  const completed = horta.getSynergisticFlow(flow.id);
  assert.equal(completed?.status, 'completed');
  assert.equal(horta.vascularHealth().completedPulses, 3);
  assert.equal(horta.listVessels().length, 3);
});

test('synergistic fan-out preserves partial failure instead of hiding it', () => {
  const horta = new HortaCore();
  const flow = horta.beginSynergisticPulse({
    source: 'N01',
    targets: ['N02', 'N03'],
    bytes: 10,
    capacityBytes: 10,
    correlationId: 'corr-partial-1',
  });

  assert.equal(flow.acceptedPulseIds.length, 2);

  const second = horta.beginSynergisticPulse({
    source: 'N01',
    targets: ['N02', 'N03'],
    bytes: 1,
    capacityBytes: 10,
    correlationId: 'corr-partial-2',
  });

  assert.equal(second.status, 'rejected');
  assert.equal(second.rejectedTargets.length, 2);

  horta.completeSynergisticPulse(flow.id, 'completed');
  assert.equal(horta.vascularHealth().completedPulses, 2);
  assert.equal(horta.vascularHealth().rejectedPulses, 2);
});

test('partial branch remains partial after accepted branch completes; fruit is immutable from the caller', () => {
  const core = new HortaCore();
  const busy = core.beginVascularPulse({source:'N01',target:'N02',bytes:8,capacityBytes:8});
  const flow = core.beginSynergisticPulse({source:'N01',targets:['N02','N03'],bytes:4,capacityBytes:8,correlationId:'partial'});
  assert.equal(flow.status,'partial');
  assert.equal(flow.rejectedTargets[0]?.target,'N02');
  const completed = core.completeSynergisticPulse(flow.id,'completed');
  assert.equal(completed?.status,'partial');
  assert.equal(completed?.phase,'closed');
  assert.deepEqual(completed?.branches.map(b=>b.status),['rejected','completed']);
  completed?.rejectedTargets.splice(0);
  assert.equal(core.getSynergisticFlow(flow.id)?.rejectedTargets.length,1);
  core.completeVascularPulse(busy.id,'completed');
  assert.equal(core.vascularHealth().inFlightBytes,0);
});

test('a reciprocal relation is derived from two observed directional pulses with one correlation, not from a structural link', () => {
  const core = new HortaCore();
  core.ensureFunctionalLink('N01','N02',{role:'question'});
  core.ensureFunctionalLink('N02','N01',{role:'return'});
  const first = core.getRelationCycle('N01','N02','cycle-1');
  assert.equal(first.fruit.state,'NO_OBSERVED_PULSE');
  const request = core.beginVascularPulse({source:'N01',target:'N02',bytes:8,correlationId:'cycle-1'});
  core.completeVascularPulse(request.id,'completed');
  const unrelated = core.beginVascularPulse({source:'N02',target:'N01',bytes:4,correlationId:'cycle-other'});
  core.completeVascularPulse(unrelated.id,'completed');
  const half = core.getRelationCycle('N01','N02','cycle-1');
  assert.equal(half.fruit.state,'ONE_DIRECTION_OBSERVED');
  assert.equal(half.return.length,0);
  const response = core.beginVascularPulse({source:'N02',target:'N01',direction:'inbound',bytes:4,correlationId:'cycle-1'});
  core.completeVascularPulse(response.id,'completed');
  const result = core.getRelationCycle('N01','N02','cycle-1');
  assert.equal(result.fruit.state,'RECIPROCAL_COMPLETED');
  assert.equal(result.outbound[0]?.pulseId,request.id);
  assert.equal(result.return[0]?.pulseId,response.id);
  assert.equal(result.storageScope,'PROCESS_LOCAL_RETAINED_WINDOW');
  assert.ok(result.genealogy.some(chain=>chain.rule==='R-HORTA-04'));
});

test('direct pulse failure cannot be turned into successful synergy by later blanket completion', () => {
  const core = new HortaCore();
  const flow=core.beginSynergisticPulse({source:'N01',targets:['N02','N03'],bytes:4,correlationId:'failed-branch'});
  core.completeVascularPulse(flow.acceptedPulseIds[0],'failed','observed failure');
  core.completeSynergisticPulse(flow.id,'completed');
  const result=core.getSynergisticFlow(flow.id);
  assert.equal(result?.phase,'closed');
  assert.equal(result?.status,'partial');
  assert.deepEqual(result?.branches.map(b=>b.status),['failed','completed']);
  assert.equal(core.vascularHealth().failedPulses,1);
});

test('clear and state retention do not leave another hidden HortaCore authority', () => {
  const core=new HortaCore();
  const facade=new AeternumHortaCore(2000,core);
  const flow=facade.beginSynergisticPulse({source:'N01',targets:['N07'],bytes:4,correlationId:'clear'});
  assert.equal(core.listSynergisticFlows().length,1);
  facade.completeSynergisticPulse(flow.id,'completed');
  core.clear();
  assert.equal(facade.listSynergisticFlows().length,0);
  assert.equal(core.listFunctionalLinks().length,0);
  assert.equal(core.getRelationCycle('N01','N07','clear').fruit.state,'NO_OBSERVED_PULSE');
});

test('direct rejected attempt stays in correlation genealogy and cannot be disguised by later success',()=>{
  const core=new HortaCore();
  const blocker=core.beginVascularPulse({source:'N01',target:'N02',bytes:8,capacityBytes:8,correlationId:'other'});
  assert.throws(()=>core.beginVascularPulse({source:'N01',target:'N02',bytes:2,correlationId:'blocked-cycle'}),/BACKPRESSURE/);
  core.completeVascularPulse(blocker.id,'completed');
  const forward=core.beginVascularPulse({source:'N01',target:'N02',bytes:2,correlationId:'blocked-cycle'});
  core.completeVascularPulse(forward.id,'completed');
  const ret=core.beginVascularPulse({source:'N02',target:'N01',bytes:2,correlationId:'blocked-cycle'});
  core.completeVascularPulse(ret.id,'completed');
  const relation=core.getRelationCycle('N01','N02','blocked-cycle');
  assert.equal(relation.fruit.state,'INCOMPLETE_OR_FAILED');
  assert.equal(relation.outbound.filter(p=>p.outcome==='rejected').length,1);
  assert.equal(core.vascularHealth().rejectedPulses,1);
  assert.equal(core.vascularHealth().inFlightBytes,0);
});
test('genealogical dimensions and FPLR are backed by the same compatibility authority',()=>{
  const core=new HortaCore();
  const facade=new AeternumHortaCore(2000,core);
  const pulse=core.beginVascularPulse({source:'N01',target:'N07',bytes:3,correlationId:'depth'});
  core.completeVascularPulse(pulse.id,'completed');
  const projection=facade.getRelationCycle('N01','N07','depth');
  assert.deepEqual(projection,core.getRelationCycle('N01','N07','depth'));
  assert.equal(projection.dimensions.scale,'PROCESS_LOCAL_N01');
  assert.equal(projection.dimensions.length.source,'N01');
  assert.equal(projection.dimensions.length.target,'N07');
  assert.equal(projection.dimensions.temporal.historyComplete,false);
  assert.ok(projection.genealogy.every(chain=>chain.foundationDefinition&&chain.principleDefinition&&chain.lawDefinition&&chain.ruleDefinition&&chain.mechanism));
  assert.equal(projection.stages[0].state,'OBSERVED');
  assert.equal(projection.stages[2].state,'ONE_DIRECTION_OBSERVED');
});

test('retrospective query declares finite retention instead of treating a lost pulse as impossible',()=>{
  const core=new HortaCore();
  const lost=core.beginVascularPulse({source:'N01',target:'N02',bytes:1,correlationId:'lost'});
  core.completeVascularPulse(lost.id,'completed');
  for(let i=0;i<2000;i++){
    const pulse=core.beginVascularPulse({source:'N01',target:'N02',bytes:1,correlationId:'new'});
    core.completeVascularPulse(pulse.id,'completed');
  }
  const relation=core.getRelationCycle('N01','N02','lost');
  assert.equal(relation.fruit.state,'NO_OBSERVED_PULSE');
  assert.equal(relation.stages[1].state,'NOT_OBSERVED');
  assert.equal(relation.historyComplete,false);
  assert.equal(relation.dimensions.temporal.windowLimit,2000);
  assert.equal(core.getVascularFlowLog().length,2000);
});

test('reentrant completion while another branch is joining cannot publish a premature closed fruit',()=>{
  const core=new HortaCore();
  const snapshots:string[]=[];
  let handled=false;
  core.observeAll(change=>{
    if(change.key.includes('synergy.')&&change.key.endsWith('.phase'))snapshots.push(String(change.newValue));
    if(!handled&&change.key.includes('artery:N01->N03')&&change.key.endsWith('.state')){
      const pulse=core.listSynergisticFlows()[0]?.acceptedPulseIds[0];
      if(pulse){handled=true;core.completeVascularPulse(pulse,'completed');}
    }
  });
  const flow=core.beginSynergisticPulse({source:'N01',targets:['N02','N03'],bytes:1,correlationId:'reentrant'});
  assert.equal(flow.phase,'open');
  assert.ok(!snapshots.includes('closed'));
  core.completeSynergisticPulse(flow.id,'completed');
  assert.equal(core.getSynergisticFlow(flow.id)?.phase,'closed');
});
