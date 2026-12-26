import { spawn } from 'node:child_process';
import crypto from 'node:crypto';

function stablePort() {
  const seed = `${process.env.GITHUB_RUN_ID || 'local'}:${process.env.GITHUB_WORKFLOW || 'workflow'}:${process.env.GITHUB_JOB || 'mesh'}:${process.env.GITHUB_RUN_ATTEMPT || '1'}`;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return 18080 + (hash % 900) * 2;
}
const port = Number(process.env.SOUL_MESH_LOCAL_TEST_PORT || stablePort());
const baseUrl = `http://127.0.0.1:${port}`;
const meshSecret = crypto.randomBytes(32).toString('hex');
const registrationToken = crypto.randomBytes(32).toString('hex');
const child = spawn(process.execPath, ['scripts/soul-mesh-server-entry.mjs'], {
  env: { ...process.env, SOUL_MESH_SECRET: meshSecret, SOUL_MESH_N01_REGISTRATION_TOKEN: registrationToken, SOUL_MESH_N01_PORT: String(port), SOUL_MESH_N01_HOST: '127.0.0.1' },
  stdio: ['ignore', 'inherit', 'inherit'],
});

const waitForHealth = async () => {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/api/soul-mesh/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('N01_LOCAL_SERVER_START_TIMEOUT');
};

const json = async (response) => ({ status: response.status, body: await response.json().catch(() => ({})) });
function signCanonicalMessage(message) {
  const nonce = String(message.meta?.nonce || message.nonce || '');
  const canonical = JSON.stringify({ protocol: message.protocol, contractVersion: message.contractVersion, id: message.id, correlationId: message.correlationId, source: message.source, target: message.target, kind: message.kind, capability: message.capability ?? null, payload: message.payload, timestamp: message.timestamp, transport: message.meta?.transport, meta: message.meta ?? null, nonce });
  message.nonce = nonce;
  message.hmac = crypto.createHmac('sha256', meshSecret).update(canonical, 'utf8').digest('hex');
  return nonce;
}
function signN07Response(message) {
  const nonce = crypto.randomUUID();
  message.nonce = nonce;
  const canonical = JSON.stringify({ version: '1.0', contractVersion: message.contractVersion, messageId: message.id, source: message.source, target: message.target, timestamp: message.timestamp, nonce, correlationId: message.correlationId, type: message.kind === 'error' ? 'ERROR' : 'TASK_RESULT', payload: { capability: message.capability || '', payload: message.payload || {} }, operation: message.operation, metadata: message.metadata });
  message.hmac = crypto.createHmac('sha256', meshSecret).update(canonical, 'utf8').digest('hex');
  return message;
}

try {
  await waitForHealth();

  const health = await json(await fetch(`${baseUrl}/api/soul-mesh/health`));
  if (health.status !== 200 || health.body.nucleus !== 'N01') throw new Error(`N01_CANONICAL_HEALTH_FAILED:${JSON.stringify(health)}`);

  const discovery = await json(await fetch(`${baseUrl}/api/soul-mesh/peers`));
  if (discovery.status !== 200 || discovery.body.nucleus !== 'N01' || discovery.body.protocol !== 'soul-mesh/1') {
    throw new Error(`N01_CANONICAL_DISCOVERY_FAILED:${JSON.stringify(discovery)}`);
  }

  const registrationPayload = JSON.stringify({ nucleus: 'N02', endpoint: 'http://127.0.0.1:19002', capabilities: ['ai.generate'], role: 'independent-ai' });
  const registrationWithoutToken = await json(await fetch(`${baseUrl}/api/soul-mesh/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: registrationPayload }));
  if (registrationWithoutToken.status !== 401 || registrationWithoutToken.body.error !== 'INVALID_PEER_REGISTRATION_AUTH') {
    throw new Error(`N01_UNAUTHENTICATED_REGISTRATION_NOT_REJECTED:${JSON.stringify(registrationWithoutToken)}`);
  }
  const registrationWithInvalidToken = await json(await fetch(`${baseUrl}/api/soul-mesh/register`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer invalid-registration-token' }, body: registrationPayload }));
  if (registrationWithInvalidToken.status !== 401) throw new Error(`N01_INVALID_REGISTRATION_TOKEN_NOT_REJECTED:${JSON.stringify(registrationWithInvalidToken)}`);
  const register = await json(await fetch(`${baseUrl}/api/soul-mesh/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${registrationToken}` },
    body: registrationPayload,
  }));
  if (register.status !== 200 || register.body.registered !== 'N02' || typeof register.body.token !== 'string') {
    throw new Error(`N01_CANONICAL_REGISTER_FAILED:${JSON.stringify(register)}`);
  }

  const unsignedProbe = { protocol: 'soul-mesh/1', contractVersion: '1.1.0', id: crypto.randomUUID(), correlationId: crypto.randomUUID(), source: 'N02', target: 'N01', kind: 'request', capability: 'mesh.ping', payload: { probe: 'unsigned-must-fail' }, timestamp: Date.now(), nonce: crypto.randomUUID() };
  const unsignedResponse = await json(await fetch(`${baseUrl}/api/soul-mesh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(unsignedProbe) }));
  if (unsignedResponse.status !== 400 || unsignedResponse.body.error !== 'MESH_HMAC_INVALID') throw new Error(`N01_UNSIGNED_MESH_REQUEST_NOT_REJECTED:${JSON.stringify(unsignedResponse)}`);

  const invalidN07ResponseMessage = signN07Response({
    protocol: 'soul-mesh/1', contractVersion: '1.1.0', id: crypto.randomUUID(),
    correlationId: crypto.randomUUID(), source: 'N07', target: 'N01', kind: 'response',
    capability: 'neural.forward', payload: { status: 'tampered', values: [] }, timestamp: Date.now(),
  });
  invalidN07ResponseMessage.hmac = '0'.repeat(64);
  const invalidN07Response = await json(await fetch(`${baseUrl}/api/soul-mesh`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(invalidN07ResponseMessage),
  }));
  if (invalidN07Response.status !== 502 || invalidN07Response.body.error !== 'N07_RESPONSE_HMAC_INVALID') {
    throw new Error(`N01_INVALID_N07_RESPONSE_SIGNATURE_NOT_REJECTED:${JSON.stringify(invalidN07Response)}`);
  }

  const n07CorrelationId = crypto.randomUUID();
  const n07ResponseMessage = signN07Response({
    protocol: 'soul-mesh/1', contractVersion: '1.1.0', id: crypto.randomUUID(),
    correlationId: n07CorrelationId, source: 'N07', target: 'N01', kind: 'response',
    capability: 'neural.forward', payload: { status: 'ok', values: [1, 2, 3] }, timestamp: Date.now(),
  });
  const n07Response = await fetch(`${baseUrl}/api/soul-mesh`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(n07ResponseMessage),
  });
  const n07Body = await n07Response.json();
  if (n07Response.status !== 200 || n07Body.source !== 'N07' || n07Body.target !== 'N01' || n07Body.kind !== 'response' || n07Body.correlationId !== n07CorrelationId || n07Body.contractVersion !== '1.1.0') {
    throw new Error(`N01_N07_RESPONSE_ROUTE_FAILED:${JSON.stringify(n07Body)}`);
  }

  const correlationId = crypto.randomUUID();
  const pingMessage = { protocol: 'soul-mesh/1', contractVersion: '1.1.0', id: crypto.randomUUID(), correlationId, source: 'N02', target: 'N01', kind: 'request', capability: 'mesh.ping', payload: { probe: 'local-runtime-contract' }, timestamp: Date.now(), meta: { transport: 'HTTP', runtime: 'local-contract-test', encoding: 'json', version: '1.1.0', nonce: crypto.randomUUID(), traceId: correlationId } };
  const pingNonce = signCanonicalMessage(pingMessage);
  const response = await fetch(`${baseUrl}/api/soul-mesh`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-correlation-id': correlationId, 'x-soul-mesh-nonce': pingNonce, 'x-soul-mesh-hmac': pingMessage.hmac },
    body: JSON.stringify(pingMessage),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`N01_LOCAL_MESH_HTTP_${response.status}:${JSON.stringify(body)}`);
  const checks = {
    protocol: body.protocol === 'soul-mesh/1', contractVersion: body.contractVersion === '1.1.0',
    source: body.source === 'N01', target: body.target === 'N02', correlationId: body.correlationId === correlationId,
    kind: body.kind === 'response', capability: body.capability === 'mesh.ping',
  };
  const superGpuGuardMessage = signCanonicalMessage({
    protocol: 'soul-mesh/1', contractVersion: '1.1.0', id: crypto.randomUUID(),
    correlationId: crypto.randomUUID(), source: 'N02', target: 'N01', kind: 'request',
    capability: 'mesh.supergpu.execute',
    payload: { task: { id: 'local-unsupported-capability-check', capability: 'clareira.ingest', payload: { probe: 'no-echo' } } },
    timestamp: Date.now(), meta: { transport: 'HTTP', runtime: 'local-contract-test', encoding: 'json', version: '1.1.0', nonce: crypto.randomUUID() },
  });
  const superGpuGuardResponse = await fetch(baseUrl + '/api/soul-mesh', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-soul-mesh-nonce': superGpuGuardMessage.nonce, 'x-soul-mesh-hmac': superGpuGuardMessage.hmac }, body: JSON.stringify(superGpuGuardMessage),
  });
  const superGpuGuardBody = await superGpuGuardResponse.json();
  if (superGpuGuardResponse.status !== 502 ||
      superGpuGuardBody.kind !== 'error' ||
      superGpuGuardBody.payload?.code !== 'SUPERGPU_EXECUTION_ERROR' ||
      !String(superGpuGuardBody.payload?.detail || '').includes('IN_PROCESS_EXECUTOR_UNAVAILABLE:clareira.ingest')) {
    throw new Error('SUPERGPU_LOCAL_EXECUTOR_GUARD_FAILED:' + JSON.stringify(superGpuGuardBody));
  }

  for (const [name, ok] of Object.entries(checks)) if (!ok) throw new Error(`N01_LOCAL_CONTRACT_${name.toUpperCase()}_FAILED:${JSON.stringify(body)}`);

  console.log(JSON.stringify({ stage: 'N01_LOCAL_RUNTIME_CONTRACT', ok: true, health: true, discovery: true, registration: true, unauthenticatedRegistrationRejected: true, invalidRegistrationTokenRejected: true, unsignedMeshRejected: true, invalidN07ResponseRejected: true, n07ResponseRoute: true, superGpuLocalExecutorGuard: true, message: checks, correlationId, n07CorrelationId }, null, 2));
} finally {
  child.kill('SIGTERM');
  setTimeout(() => child.kill('SIGKILL'), 2_000).unref();
}
