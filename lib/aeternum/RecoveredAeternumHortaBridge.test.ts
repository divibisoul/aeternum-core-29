import { strict as assert } from 'node:assert';
import test from 'node:test';
import { HortaCore } from '../../src/core/hortaCore';
import { AeternumHortaCore } from './HortaCore';
import { RecoveredAeternumHortaBridge } from './RecoveredAeternumHortaBridge';

test('bridge recognizes one shared authority and does not mirror into itself', () => {
  const canonical = new HortaCore();
  const legacyFacade = new AeternumHortaCore(2000, canonical);
  const bridge = new RecoveredAeternumHortaBridge(legacyFacade, canonical);

  bridge.connect();
  assert.equal(bridge.status().mode, 'SHARED_AUTHORITY');

  const before = canonical.getChangeLog().length;
  canonical.set('recovered.test', { value: 1 });
  assert.equal(canonical.getChangeLog().length, before + 1);
  assert.equal(canonical.has('continuity.recovered.aeternum.state.recovered.test'), false);

  bridge.disconnect();
  assert.equal(bridge.status().mode, 'DISCONNECTED');
});

test('bridge retains mirroring compatibility when source and target differ', () => {
  const source = new HortaCore();
  const target = new HortaCore();
  const legacy = new AeternumHortaCore(2000, source);
  source.set('legacy.state', { value: 2 });
  const bridge = new RecoveredAeternumHortaBridge(legacy, target);

  bridge.connect();
  assert.equal(bridge.status().mode, 'MIRROR');
  assert.deepEqual(target.get('continuity.recovered.aeternum.state.legacy.state'), { value: 2 });

  source.set('legacy.next', { value: 3 });
  assert.deepEqual(target.get('continuity.recovered.aeternum.state.legacy.next'), { value: 3 });
  bridge.disconnect();
});