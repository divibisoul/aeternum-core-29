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