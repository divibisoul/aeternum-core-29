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
