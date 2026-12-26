import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import http from 'node:http';

const secret = 'n01-forward-response-hmac-test-secret-32-bytes';
const n01Port = 19130;
const n05Port = 19131;
const n02Port = 19132;
const n02RegistrationToken = 'n02-peer-registration-token-32-bytes-long-abc';
const n01Url = `http://127.0.0.1:${n01Port}`;
const n05Url = `http://127.0.0.1:${n05Port}`;
const n02Url = `http://127.0.0.1:${n02Port}`;

function canonical(message, nonce) {
  return JSON.stringify({
    protocol: message.protocol,
    contractVersion: message.contractVersion,
    id: message.id,
    correlationId: message.correlationId,
    source: message.source,
    target: message.target,
    kind: message.kind,
    capability: message.capability ?? null,
    payload: message.payload,
    timestamp: message.timestamp,
    transport: message.meta?.transport ?? null,
    meta: message.meta ?? null,
    nonce,
  });
}

function sign(message, nonce) {
  return crypto.createHmac('sha256', secret).update(canonical(message, nonce), 'utf8').digest('hex');
}

function makeRequest(capability, correlationId) {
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
    payload: { probe: 'n01-forward-response-verification' },
    timestamp: Date.now(),
    meta: { runtime: 'N02-test', transport: 'HTTP', encoding: 'json', version: '1.1.0', traceId: correlationId, nonce },
    nonce,
  };
  message.hmac = sign(message, nonce);
  return message;
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 10_000;
  let stderr = '';
  child.stderr?.on('data', chunk => { stderr += chunk.toString(); });
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`N01_SERVER_EXITED:${child.exitCode}:${stderr}`);
    try {
      const response = await fetch(`${url}/mesh/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`N01_FORWARD_SERVER_START_TIMEOUT:${stderr}`);
}

function startPeer(port, nucleus, shouldCorrupt = false, shouldFail = false) {
  const seen = { requests: 0, correlations: [] };
  const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/api/soul-mesh') {
      res.writeHead(404).end();
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const message = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    seen.requests += 1;
    seen.correlations.push(message.correlationId);
    if (shouldFail && message.correlationId === 'correlation-fallback') {
      res.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'N05_TEMPORARILY_UNAVAILABLE' }));
      return;
    }
    const nonce = String(req.headers['x-soul-mesh-nonce'] || '');
    const supplied = String(req.headers['x-soul-mesh-hmac'] || '');
    if (!nonce || nonce !== message.meta?.nonce || supplied !== sign(message, nonce)) {
      res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'REQUEST_HMAC_INVALID' }));
      return;
    }
    const responseNonce = crypto.randomUUID().replaceAll('-', '').padEnd(32, '0').slice(0, 32);
    const body = {
      protocol: 'soul-mesh/1',
      contractVersion: '1.1.0',
      id: crypto.randomUUID(),
      correlationId: message.correlationId,
      source: nucleus,
      target: 'N01',
      kind: 'response',
      capability: message.capability,
      payload: { ok: true, nucleus, executed: message.capability },
      timestamp: Date.now(),
      meta: { runtime: `${nucleus}-test`, transport: 'HTTP', encoding: 'json', version: '1.1.0', traceId: message.correlationId, nonce: responseNonce },
      nonce: responseNonce,
    };
    body.hmac = sign(body, responseNonce);
    if (shouldCorrupt && message.correlationId === 'correlation-bad-response') body.hmac = '0'.repeat(64);
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve({ server, seen })));
}

const n05 = await startPeer(n05Port, 'N05', true, true);
const n02 = await startPeer(n02Port, 'N02');
const child = spawn(process.execPath, ['scripts/soul-mesh-server.mjs'], {
  env: {
    ...process.env,
    SOUL_MESH_SECRET: secret,
    SOUL_MESH_N01_PORT: String(n01Port),
    SOUL_MESH_N01_HOST: '127.0.0.1',
    SOUL_MESH_N05_URL: n05Url,
    SOUL_MESH_N02_URL: n02Url,
    SOUL_MESH_N02_REGISTRATION_TOKEN: n02RegistrationToken,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  await waitForServer(n01Url, child);

  const registration = await fetch(`${n01Url}/mesh/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${n02RegistrationToken}` },
    body: JSON.stringify({
      nucleus: 'N02',
      endpoint: n02Url,
      capabilities: ['ai.generate', 'inference.reason', 'mesh.ping'],
    }),
  });
  if (registration.status !== 200) {
    throw new Error(`N02_FALLBACK_PEER_REGISTRATION_FAILED:${registration.status}:${await registration.text()}`);
  }

  const good = makeRequest('inference.reason', 'correlation-good-response');
  const goodResponse = await fetch(`${n01Url}/api/soul-mesh`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-soul-mesh-nonce': good.nonce,
      'x-soul-mesh-hmac': good.hmac,
      'x-correlation-id': good.correlationId,
    },
    body: JSON.stringify(good),
  });
  const goodBody = await goodResponse.json();
  if (goodResponse.status !== 200 || goodBody.kind !== 'response' || goodBody.payload?.response?.payload?.nucleus !== 'N05') {
    throw new Error(`N01_CANONICAL_OWNER_FORWARD_FAILED:${goodResponse.status}:${JSON.stringify(goodBody)}`);
  }
  const goodNonce = String(goodBody.nonce || goodBody.meta?.nonce || '');
  if (!goodNonce || goodBody.hmac !== sign(goodBody, goodNonce)) {
    throw new Error('N01_OUTBOUND_RESPONSE_WAS_NOT_CANONICALLY_SIGNED');
  }
  if (n05.seen.requests !== 1 || n02.seen.requests !== 0) {
    throw new Error(`N01_OWNER_SELECTION_USED_FALLBACK_BEFORE_PRIMARY:${JSON.stringify({ n05: n05.seen, n02: n02.seen })}`);
  }

  const bad = makeRequest('conversation.chat', 'correlation-bad-response');
  const badResponse = await fetch(`${n01Url}/api/soul-mesh`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-soul-mesh-nonce': bad.nonce,
      'x-soul-mesh-hmac': bad.hmac,
      'x-correlation-id': bad.correlationId,
    },
    body: JSON.stringify(bad),
  });
  const badBody = await badResponse.json();
  if (badResponse.status !== 400 || badBody.error !== 'MESH_RESPONSE_HMAC_INVALID') {
    throw new Error(`N01_ACCEPTED_TAMPERED_PEER_RESPONSE:${badResponse.status}:${JSON.stringify(badBody)}`);
  }

  const fallback = makeRequest('inference.reason', 'correlation-fallback');
  const fallbackResponse = await fetch(`${n01Url}/api/soul-mesh`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-soul-mesh-nonce': fallback.nonce,
      'x-soul-mesh-hmac': fallback.hmac,
      'x-correlation-id': fallback.correlationId,
    },
    body: JSON.stringify(fallback),
  });
  const fallbackBody = await fallbackResponse.json();
  if (fallbackResponse.status !== 200 || fallbackBody.payload?.fallback_used !== true ||
      fallbackBody.payload?.selected_target !== 'N02' ||
      fallbackBody.payload?.response?.payload?.nucleus !== 'N02') {
    throw new Error(`N01_EXACT_CAPABILITY_FALLBACK_FAILED:${fallbackResponse.status}:${JSON.stringify(fallbackBody)}`);
  }

  console.log(JSON.stringify({
    stage: 'N01_FORWARD_RESPONSE_AUTHENTICATION',
    status: 'PASS',
    canonicalOwnerWinsOverFallbackAdvertiser: true,
    validPeerResponseAccepted: true,
    tamperedPeerResponseRejected: true,
    exactCapabilityFallbackUsedAfterPrimaryFailure: true,
    correlationAndCapabilityBound: true,
  }, null, 2));
} finally {
  child.kill('SIGTERM');
  setTimeout(() => child.kill('SIGKILL'), 1_000).unref();
  n05.server.close();
  n02.server.close();
}
