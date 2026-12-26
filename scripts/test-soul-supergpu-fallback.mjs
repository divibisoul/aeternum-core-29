import { createSuperGPU } from './soul-supergpu.mjs';

const calls = [];
const gpu = createSuperGPU({
  self: 'N01',
  resolveRoute: (capability) => ({
    owner: 'N05',
    target: 'N05',
    fallbackTargets: capability === 'inference.reason' ? ['N02'] : [],
  }),
  forward: async (target, message) => {
    calls.push({ target, capability: message.capability });
    if (target === 'N05') throw new Error('N05_TEMPORARILY_UNAVAILABLE');
    if (target === 'N02' && message.capability === 'inference.reason') return { ok: true, nucleus: 'N02', fallbackAdapter: true };
    throw new Error('UNEXPECTED_TARGET_OR_CAPABILITY');
  },
});

const result = await gpu.execute({
  id: 'fallback-test',
  capability: 'inference.reason',
  payload: { prompt: 'reason' },
}, 'fallback-correlation');

if (result.owner !== 'N05' || result.selectedTarget !== 'N02' || result.fallbackUsed !== true) {
  throw new Error(`SUPERGPU_FALLBACK_PROVENANCE_INVALID:${JSON.stringify(result)}`);
}
if (calls.length !== 2 || calls[0].target !== 'N05' || calls[1].target !== 'N02') {
  throw new Error(`SUPERGPU_OWNER_FIRST_ORDER_INVALID:${JSON.stringify(calls)}`);
}
if (result.output?.nucleus !== 'N02' || result.output?.fallbackAdapter !== true) {
  throw new Error('SUPERGPU_FALLBACK_RESULT_MISSING');
}

const localCalls = [];
const localGpu = createSuperGPU({
  self: 'N01',
  resolveRoute: () => ({ owner: 'N01', target: 'N01', fallbackTargets: [] }),
  forward: async (...args) => { localCalls.push(args); throw new Error('LOCAL_OWNER_MUST_NOT_FORWARD'); },
  localExecute: async () => ({ local: true }),
});
const local = await localGpu.execute({ id: 'local-test', capability: 'inference.intent', payload: {} });
if (local.execution !== 'local' || local.output?.local !== true || localCalls.length !== 0) {
  throw new Error('SUPERGPU_LOCAL_OWNERSHIP_CHANGED');
}

console.log(JSON.stringify({
  stage: 'N01_SUPERGPU_OWNER_FALLBACK',
  status: 'PASS',
  primaryOwnerRetained: true,
  fallbackOnlyAfterPrimaryFailure: true,
  fallbackProvenanceVisible: true,
  localOwnerPreserved: true,
}, null, 2));
