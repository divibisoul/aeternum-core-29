import { spawn } from 'node:child_process';
import http from 'node:http';
import crypto from 'node:crypto';
import { canonicalLegacyMeshResponse, canonicalModernMeshRequest } from './go-canonical-json.mjs';

const secret = 'soul-lote3-n01-n02-hmac-test-secret';
const port = 19127;
const n07Port = 19128;
const baseUrl = `http://127.0.0.1:${port}`;
let tamperNextN07Response = false;

function makeMessage(correlationId = crypto.randomUUID(), capability = 'mesh.ping', payload = { z: '<tag>&', a: { '10': 'ten', '2': 'two', line: String.fromCharCode(0x2028) }, floatLarge: 1e6, floatSmall: 1e-6, floatNegative: -1e-5 }) {
  const nonce = crypto.randomUUID().replaceAll('-', '').padEnd(32, '0').slice(0, 32);
  const message = {
    protocol: 'soul-mesh/1',
    contractVersion: '1.1.0',
    id: crypto.randomUUID(),
    correlationId,
    source: 'N02',
    target: 'N01',
    kind: 'request',
    capability,
    payload,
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
  let lastHealth = 'no response';
  while (Date.now() < deadline) {
    if (childExit) throw new Error(`N01_PROTOCOL_HMAC_SERVER_EXITED:${JSON.stringify(childExit)}:${childStderr}`);
    try {
      const response = await fetch(`${baseUrl}/mesh/health`);
      const health = await response.json().catch(() => null);
      if (response.ok && health?.ok === true && health?.nucleus === 'N01'
        && health?.protocol === 'soul-mesh/1' && health?.contractVersion === '1.1.0') {
        return health;
      }
      lastHealth = `HTTP ${response.status}:${JSON.stringify(health)}`;
    } catch (error) {
      lastHealth = error instanceof Error ? error.message : String(error);
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`N01_PROTOCOL_HMAC_SERVER_START_TIMEOUT:health=${lastHealth}:stdout=${childStdout}:stderr=${childStderr}`);
}

const n07Mock = http.createServer(async (req, res) => {
  try {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const message = JSON.parse(raw);
    const nonce = String(req.headers['x-soul-mesh-nonce'] || '');
    const supplied = String(req.headers['x-soul-mesh-hmac'] || '');
    const expected = crypto.createHmac('sha256', secret)
      .update(canonicalModernMeshRequest(message, nonce), 'utf8').digest();
    const actual = Buffer.from(supplied, 'hex');
    if (message.protocol !== 'soul-mesh/1' || message.source !== 'N01'
      || message.target !== 'N07' || !nonce
      || actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'N07_MOCK_REQUEST_AUTH_FAILED' }));
      return;
    }
    const responseNonce = crypto.randomUUID().replaceAll('-', '').padEnd(32, '0').slice(0, 32);
    const body = {
      protocol: 'soul-mesh/1', contractVersion: '1.1.0', id: crypto.randomUUID(),
      correlationId: message.correlationId, source: 'N07', target: 'N01',
      kind: 'response', capability: message.capability,
      payload: { ok: true, nucleus: 'N07', mock: 'Go-MeshEnvelope-compatible' },
      timestamp: Date.now(), nonce: responseNonce,
    };
    body.hmac = crypto.createHmac('sha256', secret)
      .update(canonicalLegacyMeshResponse(body, responseNonce), 'utf8').digest('hex');
    if (tamperNextN07Response) {
      tamperNextN07Response = false;
      body.hmac = '0'.repeat(64);
    }
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  } catch (error) {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'N07_MOCK_ERROR' }));
  }
});
await new Promise((resolve, reject) => {
  n07Mock.once('error', reject);
  n07Mock.listen(n07Port, '127.0.0.1', resolve);
});

async function postToN01(message, nonce) {
  const signature = crypto.createHmac('sha256', secret)
    .update(canonicalModernMeshRequest(message, nonce), 'utf8').digest('hex');
  return fetch(`${baseUrl}/api/soul-mesh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-soul-mesh-nonce': nonce,
      'x-soul-mesh-hmac': signature, 'x-correlation-id': message.correlationId },
    body: JSON.stringify(message),
  });
}

const child = spawn(process.execPath, ['scripts/soul-mesh-server.mjs'], {
  env: { ...process.env, SOUL_MESH_SECRET: '', SOUL_MESH_HMAC_SECRET: secret, SOUL_MESH_N01_PORT: String(port), SOUL_MESH_N01_HOST: '127.0.0.1', SOUL_MESH_N07_URL: `http://127.0.0.1:${n07Port}` },
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', chunk => { childStdout += chunk.toString(); });
child.stderr.on('data', chunk => { childStderr += chunk.toString(); });
child.on('exit', (code, signal) => { childExit = { code, signal }; });

try {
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
    .update(canonicalModernMeshRequest(firstBody, responseNonce), 'utf8')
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
  if (replay.status !== 400 || replayBody?.error !== 'MESH_REPLAY_DETECTED') {
    throw new Error(`N01_PROTOCOL_HMAC_REPLAY_NOT_REJECTED:${replay.status}:${JSON.stringify(replayBody)}`);
  }

  const { message: delegated } = makeMessage(crypto.randomUUID(), 'mesh.delegate', {
    target: 'N07', capability: 'mesh.ping', payload: { memoryContext: [] },
  });
  const delegatedResponse = await postToN01(delegated, delegated.nonce);
  const delegatedBody = await delegatedResponse.json().catch(() => null);
  if (!delegatedResponse.ok || delegatedBody?.source !== 'N07'
    || delegatedBody?.target !== 'N01' || delegatedBody?.correlationId !== delegated.correlationId
    || delegatedBody?.payload?.nucleus !== 'N07') {
    throw new Error('N01_N07_LEGACY_RESPONSE_COMPATIBILITY_FAILED:' +
      delegatedResponse.status + ':' + JSON.stringify(delegatedBody));
  }
  const legacyResponseNonce = String(delegatedBody.nonce || '');
  const legacyExpected = crypto.createHmac('sha256', secret)
    .update(canonicalLegacyMeshResponse(delegatedBody, legacyResponseNonce), 'utf8').digest('hex');
  if (delegatedBody.hmac !== legacyExpected) throw new Error('N01_N07_LEGACY_RESPONSE_SIGNATURE_NOT_PRESERVED');

  tamperNextN07Response = true;
  const { message: tamperedDelegate } = makeMessage(crypto.randomUUID(), 'mesh.delegate', {
    target: 'N07', capability: 'mesh.ping', payload: { memoryContext: [] },
  });
  const tamperedResponse = await postToN01(tamperedDelegate, tamperedDelegate.nonce);
  const tamperedBody = await tamperedResponse.json().catch(() => null);
  if (tamperedResponse.status !== 400 || tamperedBody?.error !== 'MESH_PEER_RESPONSE_HMAC_INVALID') {
    throw new Error('N01_N07_TAMPERED_LEGACY_RESPONSE_NOT_REJECTED:' +
      tamperedResponse.status + ':' + JSON.stringify(tamperedBody));
  }

  const result = {
    stage: 'N01_PROTOCOL_HMAC_COMPATIBILITY',
    status: 'PASS',
    request: { hmac: true, nonce: true, correlation: true },
    response: { hmac: true, nonce: true, correlation: firstBody.correlationId === message.correlationId },
    replayRejected: true,
    n07LegacyResponseVerified: true,
    tamperedN07ResponseRejected: true,
  };
  console.log(JSON.stringify(result, null, 2));
} finally {
  child.kill('SIGTERM');
  setTimeout(() => child.kill('SIGKILL'), 1_000).unref();
  await new Promise(resolve => n07Mock.close(resolve));
}
