import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const EXPECTED = '1.1.0';
const localEnvelopeSource = resolve(process.cwd(), 'lib/soul-mesh/SoulMeshEnvelope.ts');
const localServerSource = resolve(process.cwd(), 'scripts/soul-mesh-server.mjs');
const envelopeSource = await readFile(localEnvelopeSource, 'utf8');
const serverSource = await readFile(localServerSource, 'utf8');

assert.match(envelopeSource, /contractVersion/, 'N01 envelope: canonical contractVersion is absent');
assert.ok(
  envelopeSource.includes(`SOUL_MESH_CONTRACT_VERSION = '${EXPECTED}'`),
  `N01 envelope: canonical contract version ${EXPECTED} is not present`,
);

// The seven-nucleus architecture is structural at N01 even while N07 remains
// staged for final commissioning. Keep this boundary explicit and regression-safe.
assert.match(serverSource, /const PEER_IDS = \['N02', 'N03', 'N04', 'N05', 'N06', 'N07'\];/,
  'N01 server: N07 is missing from the structural peer set');
assert.match(serverSource, /directionalChannels:84/,
  'N01 fusion snapshot: seven-nucleus directional channel count is stale');
assert.match(serverSource, /if\(!PEER_IDS\.includes\(body\.nucleus\)\|\|!normalizeUrl\(body\.endpoint\)\)/,
  'N01 registration: structural peer validation is not based on the canonical peer set');
assert.match(serverSource, /if\(!PEER_IDS\.includes\(id\)\|\|!expected\|\|provided!==expected\)/,
  'N01 heartbeat: structural peer validation is not based on the canonical peer set');
assert.match(serverSource, /if\(!PEER_IDS\.includes\(target\)\|\|target===SELF\)/,
  'N01 delegation: canonical peer set is not used for target validation');

// REL-006 / REL-010 — source-level regression guards for the HTTP Clareira ingress.
// These assertions do not claim runtime execution or prove that an external consumer
// does not exist. They preserve the semantics explicitly exposed by this N01 route.
assert.match(serverSource, /contractVersion: '1\.0\.0', ingressOnly: true/,
  'Clareira HTTP route: ingressOnly must remain explicit until an E2E consumer is verified');
assert.match(serverSource, /packets: \{ ingested: clareiraIngress\.ingested, processed: 0,/,
  'Clareira HTTP route: ingress metrics must not report unverified processing');
assert.match(serverSource, /clareiraIngress\.queue\.push\(packet\);clareiraIngress\.ingested\+\+;return respond\('response',\{accepted:true,contractVersion:'1\.0\.0',correlationId:packet\.correlationId/,
  'Clareira HTTP route: acceptance must preserve packet correlation and remain distinct from execution');

console.log(`SOUL_MESH_CONTRACT: ok=true local=N01 version=${EXPECTED}`);
console.log('SOUL_MESH_PEERS: ok=true nuclei=N01..N07 peers=6 directionalChannels=84 n07=structural-staged');
console.log('CLAREIRA_RELATION: ok=true ingress_only=true accepted_is_not_processed=true correlation_preserved=true');
console.log('Peer runtime commissioning remains delegated to each peer repository CI and final N07 integration gate.');
