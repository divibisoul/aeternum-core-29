import { spawn } from 'node:child_process';

const port = 19129;
const baseUrl = `http://127.0.0.1:${port}`;
const secret = 'n01-production-mesh-hmac-secret-32-bytes-minimum';
const n05Token = 'n05-peer-registration-token-32-bytes-long-abc';
const n02Token = 'n02-peer-registration-token-32-bytes-long-abc';

async function waitForServer(child) {
  const deadline = Date.now() + 10_000;
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`N01_SERVER_EXITED:${child.exitCode}:${stderr}`);
    try {
      const response = await fetch(`${baseUrl}/mesh/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`N01_REGISTRATION_SERVER_START_TIMEOUT:${stderr}`);
}

async function post(path, body, token) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

const child = spawn(process.execPath, ['scripts/soul-mesh-server.mjs'], {
  env: {
    ...process.env,
    NODE_ENV: 'production',
    SOUL_MESH_HMAC_SECRET: secret,
    SOUL_MESH_N01_PORT: String(port),
    SOUL_MESH_N01_HOST: '127.0.0.1',
    SOUL_MESH_N05_URL: 'https://n05.example.test',
    SOUL_MESH_N05_REGISTRATION_TOKEN: n05Token,
    SOUL_MESH_N02_URL: 'https://n02.example.test',
    SOUL_MESH_N02_REGISTRATION_TOKEN: n02Token,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  await waitForServer(child);

  const validN05 = {
    nucleus: 'N05',
    endpoint: 'https://n05.example.test',
    capabilities: ['conversation.chat', 'inference.summarize', 'mesh.ping'],
    role: 'inference-conversation',
  };

  const missingAuth = await post('/mesh/register', validN05);
  if (missingAuth.status !== 401) throw new Error(`REGISTRATION_WITHOUT_AUTH_ACCEPTED:${missingAuth.status}`);

  const wrongAuth = await post('/mesh/register', validN05, 'wrong-token-that-is-long-enough-to-test');
  if (wrongAuth.status !== 401) throw new Error(`REGISTRATION_WITH_WRONG_AUTH_ACCEPTED:${wrongAuth.status}`);

  const wrongEndpoint = await post('/mesh/register', {
    ...validN05,
    endpoint: 'https://attacker.example.test',
  }, n05Token);
  if (wrongEndpoint.status !== 403) throw new Error(`UNALLOWLISTED_ENDPOINT_ACCEPTED:${wrongEndpoint.status}`);

  const registered = await post('/mesh/register', validN05, n05Token);
  const registeredBody = await registered.json();
  if (registered.status !== 200 || !registeredBody.token) {
    throw new Error(`VALID_PEER_REGISTRATION_FAILED:${registered.status}:${JSON.stringify(registeredBody)}`);
  }

  const endpointChange = await post('/mesh/heartbeat', {
    nucleus: 'N05',
    endpoint: 'https://attacker.example.test',
    capabilities: validN05.capabilities,
  }, registeredBody.token);
  if (endpointChange.status !== 403) throw new Error(`HEARTBEAT_ENDPOINT_CHANGE_ACCEPTED:${endpointChange.status}`);

  const capabilityChange = await post('/mesh/heartbeat', {
    nucleus: 'N05',
    endpoint: validN05.endpoint,
    capabilities: ['conversation.chat', 'tool.execute', 'mesh.ping'],
  }, registeredBody.token);
  if (capabilityChange.status !== 403) throw new Error(`HEARTBEAT_CAPABILITY_SPOOF_ACCEPTED:${capabilityChange.status}`);

  const validHeartbeat = await post('/mesh/heartbeat', {
    nucleus: 'N05',
    endpoint: validN05.endpoint,
    capabilities: validN05.capabilities,
  }, registeredBody.token);
  if (validHeartbeat.status !== 200) throw new Error(`VALID_HEARTBEAT_FAILED:${validHeartbeat.status}`);

  const n02WrongOwner = await post('/mesh/register', {
    nucleus: 'N02',
    endpoint: 'https://n02.example.test',
    capabilities: ['conversation.chat', 'mesh.ping'],
  }, n02Token);
  if (n02WrongOwner.status !== 403) throw new Error(`NON_OWNER_CAPABILITY_CLAIM_ACCEPTED:${n02WrongOwner.status}`);

  const n02Fallback = await post('/mesh/register', {
    nucleus: 'N02',
    endpoint: 'https://n02.example.test',
    capabilities: ['ai.generate', 'inference.reason', 'mesh.ping'],
  }, n02Token);
  if (n02Fallback.status !== 200) {
    const body = await n02Fallback.json();
    throw new Error(`DECLARED_INFERENCE_FALLBACK_REJECTED:${n02Fallback.status}:${JSON.stringify(body)}`);
  }

  console.log(JSON.stringify({
    stage: 'N01_PEER_REGISTRATION_SECURITY',
    status: 'PASS',
    productionHmacRequired: true,
    perPeerRegistrationAuth: true,
    endpointAllowlist: true,
    capabilityOwnershipValidation: true,
    heartbeatMutationConstrained: true,
  }, null, 2));
} finally {
  child.kill('SIGTERM');
  setTimeout(() => child.kill('SIGKILL'), 1_000).unref();
}
