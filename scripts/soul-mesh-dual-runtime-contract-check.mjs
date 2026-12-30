import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import crypto from 'node:crypto';
import {
  createSoulMeshMessage,
  isSoulMeshMessage,
  SOUL_MESH_CONTRACT_VERSION,
  SOUL_MESH_PROTOCOL,
} from '../src/core/mesh/SoulMeshProtocol.ts';

function stablePort() {
  const seed = `${process.env.GITHUB_RUN_ID || 'local'}:${process.env.GITHUB_WORKFLOW || 'workflow'}:${process.env.GITHUB_JOB || 'mesh'}:${process.env.GITHUB_RUN_ATTEMPT || '1'}`;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return 18100 + (hash % 700) * 2;
}

const port = Number(process.env.SOUL_MESH_DUAL_RUNTIME_PORT || stablePort());
const baseUrl = `http://127.0.0.1:${port}`;
let serverLog = '';
let result = {
  stage: 'N01_TYPESCRIPT_PROTOCOL_TO_NODE_GATEWAY',
  ok: false,
  protocol: SOUL_MESH_PROTOCOL,
  contractVersion: SOUL_MESH_CONTRACT_VERSION,
  port,
};

const child = spawn(process.execPath, ['scripts/soul-mesh-server-entry.mjs'], {
  env: {
    ...process.env,
    SOUL_MESH_N01_PORT: String(port),
    SOUL_MESH_N01_HOST: '127.0.0.1',
    SOUL_MESH_SECRET: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', chunk => { serverLog += chunk.toString(); });
child.stderr.on('data', chunk => { serverLog += chunk.toString(); });

async function waitForHealth() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/api/soul-mesh/health`);
      if (response.ok) return response.json();
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('N01_DUAL_RUNTIME_SERVER_START_TIMEOUT');
}

try {
  const health = await waitForHealth();
  if (health.nucleus !== 'N01') throw new Error('N01_HEALTH_IDENTITY_MISMATCH');

  const registrationResponse = await fetch(`${baseUrl}/api/soul-mesh/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nucleus: 'N02',
      endpoint: 'http://127.0.0.1:19002',
      capabilities: ['mesh.ping'],
      role: 'independent-ai',
    }),
  });
  const registration = await registrationResponse.json();
  if (!registrationResponse.ok || registration.registered !== 'N02' || typeof registration.token !== 'string') {
    throw new Error(`N01_PEER_REGISTRATION_FAILED:${JSON.stringify(registration)}`);
  }

  const request = createSoulMeshMessage({
    correlationId: crypto.randomUUID(),
    source: 'N02',
    target: 'N01',
    kind: 'request',
    capability: 'mesh.ping',
    payload: { probe: 'typescript-node-contract-parity' },
    transport: 'HTTP',
    meta: { nonce: crypto.randomUUID(), transport: 'HTTP' },
  });
  if (!isSoulMeshMessage(request)) throw new Error('TYPESCRIPT_PROTOCOL_FACTORY_REJECTED_ITS_OWN_MESSAGE');

  const response = await fetch(`${baseUrl}/api/soul-mesh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });
  const reply = await response.json();
  if (!response.ok) throw new Error(`N01_NODE_GATEWAY_HTTP_${response.status}:${JSON.stringify(reply)}`);
  if (!isSoulMeshMessage(reply)) throw new Error('TYPESCRIPT_PROTOCOL_REJECTED_NODE_GATEWAY_RESPONSE');
  if (reply.protocol !== SOUL_MESH_PROTOCOL || reply.contractVersion !== SOUL_MESH_CONTRACT_VERSION) {
    throw new Error('NODE_GATEWAY_CONTRACT_VERSION_MISMATCH');
  }
  if (reply.source !== 'N01' || reply.target !== 'N02' || reply.kind !== 'response' ||
      reply.correlationId !== request.correlationId || reply.capability !== 'mesh.ping' ||
      reply.payload?.ok !== true || reply.payload?.nucleus !== 'N01') {
    throw new Error(`NODE_GATEWAY_RESPONSE_IDENTITY_MISMATCH:${JSON.stringify(reply)}`);
  }

  const routerSource = readFileSync('src/core/mesh/SoulMeshRouter.ts', 'utf8');
  const runtimeSource = readFileSync('src/core/mesh/SoulMeshRuntime.ts', 'utf8');
  const httpTransportSource = readFileSync('src/core/mesh/SoulMeshHttpTransport.ts', 'utf8');
  if (!httpTransportSource.includes('message.transport??message.meta?.transport??null')) {
    throw new Error('TYPESCRIPT_HTTP_TRANSPORT_CANONICAL_TRANSPORT_MISMATCH');
  }
  if (!routerSource.includes('SOUL_MESH_CONTRACT_VERSION') || !routerSource.includes('SOUL_MESH_PROTOCOL')) {
    throw new Error('TYPESCRIPT_ROUTER_NOT_BOUND_TO_CANONICAL_PROTOCOL');
  }
  if (!runtimeSource.includes('SoulMeshRouter')) {
    throw new Error('TYPESCRIPT_RUNTIME_NOT_BOUND_TO_SOUL_MESH_ROUTER');
  }

  result = {
    ...result,
    ok: true,
    health: true,
    registration: true,
    typescriptFactory: true,
    nodeGateway: true,
    typescriptResponseValidation: true,
    runtimeUsesCanonicalRouter: true,
    correlationId: request.correlationId,
    requestId: request.id,
    responseId: reply.id,
  };
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  result.error = error instanceof Error ? error.message : String(error);
  throw error;
} finally {
  child.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 500));
  child.kill('SIGKILL');
  writeFileSync('n01-dual-runtime-contract.json', JSON.stringify(result, null, 2));
  writeFileSync('n01-dual-runtime-server.log', serverLog);
}
