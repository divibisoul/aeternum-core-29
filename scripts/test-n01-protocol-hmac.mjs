import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { canonicalLegacyMeshResponse, canonicalModernMeshRequest } from './go-canonical-json.mjs';

const secret = 'soul-lote3-n01-n02-hmac-test-secret';
const port = 19127;
const baseUrl = `http://127.0.0.1:${port}`;

function assertGoCanonicalVectors() {
  const vectorSecret = '01234567890123456789012345678901';
  const nonce = 'modern-vector-nonce';
  const message = {
    protocol: 'soul-mesh/1',
    contractVersion: '1.1.0',
    id: 'modern-vector-1',
    correlationId: 'modern-correlation',
    source: 'N01',
    target: 'N07',
    kind: 'request',
    capability: 'mesh.ping',
    payload: {
      z: '<tag>&',
      a: { '10': 'ten', '2': 'two', line: '\u2028' },
      floatLarge: 1e6,
      floatSmall: 1e-6,
      floatNegative: -1e-5,
    },
    timestamp: 1790000000000,
    meta: { runtime: 'n01', transport: 'HTTP', encoding: 'json', version: '1.1.0', nonce },
  };
  const modern = crypto.createHmac('sha256', vectorSecret)
    .update(canonicalModernMeshRequest(message, nonce), 'utf8').digest('hex');
  if (modern !== 'b7ec3645a6ebd0304145e337c26f9ad1dcac9ebd544e535838b66d4ce75654c2') {
    throw new Error('N01_GO_MODERN_HMAC_GOLDEN_VECTOR_FAILED');
  }

  const responseNonce = 'legacy-vector-nonce';
  const response = {
    contractVersion: '1.1.0',
    id: 'legacy-vector-response',
    source: 'N07',
    target: 'N01',
    timestamp: 1790000000000,
    correlationId: 'modern-correlation',
    kind: 'response',
    capability: 'mesh.ping',
    payload: {
      z: '<tag>&',
      a: { '10': 'ten', '2': 'two', line: '\u2028' },
      floatLarge: 1e6,
      floatSmall: 1e-6,
      floatNegative: -1e-5,
    },
  };
  const legacy = crypto.createHmac('sha256', vectorSecret)
    .update(canonicalLegacyMeshResponse(response, responseNonce), 'utf8').digest('hex');
  if (legacy !== 'fe32fed7613fbb6a2b14257d86e2d393c436c1e60e1397de94ffab45483db46f') {
    throw new Error('N01_GO_LEGACY_RESPONSE_GOLDEN_VECTOR_FAILED');
  }
}

function makeMessage(correlationId = crypto.randomUUID()) {
  const nonce = crypto.randomUUID().replaceAll('-', '').padEnd(32, '0').slice(0, 32);
  const message = {
    protocol: 'soul-mesh/1',
    contractVersion: '1.1.0',
    id: crypto.randomUUID(),
    correlationId,
    source: 'N02',
    target: 'N01',
    kind: 'request',
    capability: 'mesh.ping',
    payload: { z: '<tag>&', a: { '10': 'ten', '2': 'two', line: '\u2028' }, floatLarge: 1e6, floatSmall: 1e-6, floatNegative: -1e-5 },
    timestamp: Date.now(),
    meta: {
      runtime: 'Eternium-',
      transport: 'HTTP',
      encoding: 'json',
      version: '1.1.0',
      nonce,
      traceId: correlationId,
    },
  };
  message.nonce = nonce;
  message.hmac = crypto.createHmac('sha256', secret).update(canonicalModernMeshRequest(message, nonce), 'utf8').digest('hex');
  return { message, nonce };
}

let childStdout = '';
let childStderr = '';
let childExit = null;

async function waitForServer() {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (childExit) throw new Error(`N01_PROTOCOL_HMAC_SERVER_EXITED:${JSON.stringify(childExit)}:${childStderr}`);
    try {
      const response = await fetch(`${baseUrl}/mesh/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`N01_PROTOCOL_HMAC_SERVER_START_TIMEOUT:stdout=${childStdout}:stderr=${childStderr}`);
}

const child = spawn(process.execPath, ['scripts/soul-mesh-server.mjs'], {
  env: { ...process.env, SOUL_MESH_SECRET: secret, SOUL_MESH_N01_PORT: String(port), SOUL_MESH_N01_HOST: '127.0.0.1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', chunk => { childStdout += chunk.toString(); });
child.stderr.on('data', chunk => { childStderr += chunk.toString(); });
child.on('exit', (code, signal) => { childExit = { code, signal }; });

try {
  assertGoCanonicalVectors();
  await waitForServer();

  const { message, nonce } = makeMessage();
  const requestHeaders = {
    'content-type': 'application/json',
    'x-soul-mesh-nonce': nonce,
    'x-soul-mesh-hmac': message.hmac,
    'x-correlation-id': message.correlationId,
  };

  const first = await fetch(`${baseUrl}/api/soul-mesh`, {
    method: 'POST',
    headers: requestHeaders,
    body: JSON.stringify(message),
  });
  const firstBody = await first.json();

  if (first.status !== 200) {
    throw new Error(`N01_PROTOCOL_HMAC_FIRST_HTTP_${first.status}:${JSON.stringify(firstBody)}`);
  }
  if (firstBody.source !== 'N01' || firstBody.target !== 'N02' || firstBody.correlationId !== message.correlationId) {
    throw new Error('N01_PROTOCOL_HMAC_RESPONSE_IDENTITY_FAILED');
  }

  const responseNonce = String(firstBody.nonce ?? firstBody.meta?.nonce ?? '');
  const responseHmac = String(firstBody.hmac ?? '');
  if (!responseNonce || !/^[0-9a-f]{32}$/i.test(responseNonce) || !/^[0-9a-f]{64}$/i.test(responseHmac)) {
    throw new Error('N01_PROTOCOL_HMAC_RESPONSE_SIGNATURE_MISSING');
  }

  const expectedResponseHmac = crypto
    .createHmac('sha256', secret)
    .update(canonicalLegacyMeshResponse(firstBody, responseNonce), 'utf8')
    .digest('hex');

  if (responseHmac !== expectedResponseHmac) {
    throw new Error('N01_PROTOCOL_HMAC_RESPONSE_SIGNATURE_INVALID');
  }

  const replay = await fetch(`${baseUrl}/api/soul-mesh`, {
    method: 'POST',
    headers: requestHeaders,
    body: JSON.stringify(message),
  });
  const replayBody = await replay.json().catch(() => null);
  if (replay.status !== 409 || replayBody?.error !== undefined && replayBody?.payload?.code !== undefined) {
    if (replay.status !== 400) throw new Error(`N01_PROTOCOL_HMAC_REPLAY_NOT_REJECTED:${replay.status}:${JSON.stringify(replayBody)}`);
  }

  const result = {
    stage: 'N01_PROTOCOL_HMAC_COMPATIBILITY',
    status: 'PASS',
    request: { hmac: true, nonce: true, correlation: true },
    response: { hmac: true, nonce: true, correlation: firstBody.correlationId === message.correlationId },
    replayRejected: replay.status === 409,
  };
  console.log(JSON.stringify(result, null, 2));
} finally {
  child.kill('SIGTERM');
  setTimeout(() => child.kill('SIGKILL'), 1_000).unref();
}
