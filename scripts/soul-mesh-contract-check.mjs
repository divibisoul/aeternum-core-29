import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const EXPECTED = '1.1.0';
const localEnvelopeSource = resolve(process.cwd(), 'lib/soul-mesh/SoulMeshEnvelope.ts');
const localServerSource = resolve(process.cwd(), 'scripts/soul-mesh-server.mjs');
const envelopeSource = await readFile(localEnvelopeSource, 'utf8');
const serverSource = await readFile(localServerSource, 'utf8');
const entrySource = await readFile(resolve(process.cwd(), 'scripts/soul-mesh-server-entry.mjs'), 'utf8');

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
assert.match(entrySource, /SOUL_MESH_N01_HOST: '127\.0\.0\.1'/,
  'N01 wrapper: internal child Mesh server must bind only to loopback');
assert.match(serverSource, /const REGISTRATION_TOKEN = String\(process\.env\.SOUL_MESH_N01_REGISTRATION_TOKEN/,
  'N01 registration: dedicated registration token is not configured as a required input');
assert.match(serverSource, /INVALID_PEER_REGISTRATION_AUTH/,
  'N01 registration: unauthenticated peer registration rejection is missing');
assert.match(serverSource, /MESH_HMAC_SECRET_NOT_CONFIGURED/,
  'N01 Mesh: missing HMAC secret must fail closed');
assert.match(entrySource, /if \(!SECRET \|\| SECRET\.length < 16\)/,
  'N01 wrapper: N07 response callback must fail closed when Mesh HMAC secret is missing or too short');
assert.match(entrySource, /verifyN07Response\(message\);/,
  'N01 wrapper: intercepted N07 responses must always be HMAC-verified');
assert.match(serverSource, /if\(!PEER_IDS\.includes\(body\.nucleus\)\|\|!normalizeUrl\(body\.endpoint\)\)/,
  'N01 registration: structural peer validation is not based on the canonical peer set');
assert.match(serverSource, /if\(!PEER_IDS\.includes\(id\)\|\|!expected\|\|provided!==expected\)/,
  'N01 heartbeat: structural peer validation is not based on the canonical peer set');
assert.match(serverSource, /if\(!PEER_IDS\.includes\(target\)\|\|target===SELF\)/,
  'N01 delegation: canonical peer set is not used for target validation');

console.log(`SOUL_MESH_CONTRACT: ok=true local=N01 version=${EXPECTED}`);
console.log('SOUL_MESH_PEERS: ok=true nuclei=N01..N07 peers=6 directionalChannels=84 n07=structural-staged');
console.log('Peer runtime commissioning remains delegated to each peer repository CI and final N07 integration gate.');
