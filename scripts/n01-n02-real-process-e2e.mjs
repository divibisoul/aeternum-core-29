import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

const n01Root = process.cwd();
const n02Root = process.env.SOUL_N02_WORKDIR;
if (!existsSync(resolve(n01Root, 'node_modules'))) throw new Error('N01 dependencies must be installed before E2E.');
if (!n02Root || !existsSync(resolve(n02Root, 'node_modules'))) throw new Error('SOUL_N02_WORKDIR must contain installed N02 dependencies.');

const n01Port = Number(process.env.SOUL_TEST_N01_PORT || 18101);
const n02Port = Number(process.env.SOUL_TEST_N02_PORT || 18102);
const n01Url = 'http://127.0.0.1:' + n01Port;
const n02Url = 'http://127.0.0.1:' + n02Port;
const secret = process.env.SOUL_MESH_HMAC_SECRET || randomBytes(48).toString('hex');
const baseEnv = {
  ...process.env,
  NODE_ENV: 'production',
  SOUL_MESH_HMAC_SECRET: secret,
  SOUL_MESH_SECRET: secret,
  SOUL_MESH_N01_URL: n01Url + '/api/soul-mesh',
  SOUL_MESH_N02_URL: n02Url,
};
const children = [];
const output = new Map();

function start(name, cwd, args, env) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  output.set(name, '');
  const collect = chunk => output.set(name, (output.get(name) + String(chunk)).slice(-24000));
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  child.on('error', error => collect(String(error)));
  return child;
}

function assertRunning(name, child) {
  if (child.exitCode !== null || child.signalCode !== null) {
    throw new Error(name + ' exited unexpectedly.\n' + output.get(name));
  }
}

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000), cache: 'no-store' });
  return { response, body: await response.json().catch(() => null) };
}

async function waitFor(name, child, probe) {
  let last = 'no response';
  for (let i = 0; i < 80; i += 1) {
    assertRunning(name, child);
    try {
      const value = await probe();
      if (value) return;
      last = 'health contract not ready';
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 250));
  }
  throw new Error(name + ' did not become ready: ' + last + '\n' + output.get(name));
}

function runN02Client(driver) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [
      '--experimental-transform-types',
      '--loader', './scripts/n02-ts-extension-loader.mjs',
      '--input-type=module', '-e', driver,
    ], { cwd: n02Root, env: baseEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    let captured = '';
    const collect = chunk => { captured = (captured + String(chunk)).slice(-24000); };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', error => rejectPromise(new Error('N02 test client could not start: ' + error.message)));
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      rejectPromise(new Error('N02 test client timed out.\n' + captured));
    }, 30000);
    child.on('exit', code => {
      clearTimeout(timer);
      if (code === 0) resolvePromise(captured);
      else rejectPromise(new Error('N02 test client exited with ' + code + '.\n' + captured));
    });
  });
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise(resolveExit => child.once('exit', resolveExit)),
    new Promise(resolveDelay => setTimeout(resolveDelay, 4000)),
  ]);
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
}

try {
  const n02 = start('N02 actual HTTP server', n02Root, [
    '--experimental-transform-types',
    '--loader', './scripts/n02-ts-extension-loader.mjs',
    'scripts/soul-mesh-server.ts',
  ], {
    ...baseEnv,
    SOUL_MESH_HOST: '127.0.0.1',
    SOUL_MESH_PORT: String(n02Port),
  });
  const n01 = start('N01 actual HTTP server', n01Root, ['scripts/soul-mesh-server.mjs'], {
    ...baseEnv,
    SOUL_MESH_N01_HOST: '127.0.0.1',
    SOUL_MESH_N01_PORT: String(n01Port),
  });

  await waitFor('N02', n02, async () => {
    const health = await getJson(n02Url + '/mesh/health');
    return health.response.ok && health.body?.nucleus === 'N02'
      && health.body?.protocol === 'soul-mesh/1'
      && health.body?.contractVersion === '1.1.0';
  });
  await waitFor('N01', n01, async () => {
    const health = await getJson(n01Url + '/mesh/health');
    return health.response.ok && health.body?.nucleus === 'N01'
      && health.body?.protocol === 'soul-mesh/1'
      && health.body?.contractVersion === '1.1.0';
  });

  const driver = [
    "import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';",
    "import { sendTo } from './api/soul-mesh/peer-client.ts';",
    "import { canonicalModernMeshRequest } from './src/soul-mesh/GoCanonicalJson.ts';",
    "const secret = process.env.SOUL_MESH_HMAC_SECRET;",
    "console.log('N01_URL=' + process.env.SOUL_MESH_N01_URL);",
    "const probeNonce = randomUUID().replaceAll('-', '').padEnd(32, '0').slice(0, 32);",
    "const probeCorrelation = randomUUID();",
    "const probeMessage = { protocol:'soul-mesh/1', contractVersion:'1.1.0', id:randomUUID(), correlationId:probeCorrelation, source:'N02', target:'N01', kind:'request', capability:'mesh.ping', payload:{probe:'N02_DIRECT_TO_N01'}, timestamp:Date.now(), meta:{runtime:'Eternium-',transport:'HTTP',encoding:'json',version:'1.1.0',nonce:probeNonce,traceId:probeCorrelation} };",
    "probeMessage.nonce = probeNonce;",
    "probeMessage.hmac = createHmac('sha256', secret).update(canonicalModernMeshRequest(probeMessage, probeNonce), 'utf8').digest('hex');",
    "const probeResponse = await fetch(process.env.SOUL_MESH_N01_URL, { method:'POST', headers:{'content-type':'application/json','x-soul-mesh-nonce':probeNonce,'x-soul-mesh-hmac':probeMessage.hmac,'x-correlation-id':probeCorrelation}, body:JSON.stringify(probeMessage), signal:AbortSignal.timeout(12000) });",
    "const probeBody = await probeResponse.json().catch(() => null);",
    "if (!probeResponse.ok || probeBody?.source !== 'N01' || probeBody?.target !== 'N02' || probeBody?.correlationId !== probeCorrelation || probeBody?.payload?.nucleus !== 'N01') throw new Error('N01_DIRECT_HTTP_HMAC_PROBE_FAILED: ' + probeResponse.status + ':' + JSON.stringify(probeBody));",
    "const probeResponseNonce = String(probeBody.nonce ?? probeBody.meta?.nonce ?? '');",
    "const probeExpected = createHmac('sha256', secret).update(canonicalModernMeshRequest(probeBody, probeResponseNonce), 'utf8').digest();",
    "const probeSupplied = Buffer.from(String(probeBody.hmac ?? ''), 'hex');",
    "if (probeSupplied.length !== probeExpected.length || !timingSafeEqual(probeSupplied, probeExpected)) throw new Error('N01_DIRECT_HTTP_RESPONSE_HMAC_INVALID');",
    "console.log('N01_DIRECT_HTTP_HMAC_PROBE_PASS ' + JSON.stringify({status:probeResponse.status,source:probeBody.source,target:probeBody.target,capability:probeBody.capability}));",
    "const direct = await sendTo('N01', 'mesh.ping', { probe: 'N02_TO_N01_REAL_PROCESS' }, 15000, 0);",
    "if (direct.kind !== 'response' || direct.source !== 'N01' || direct.target !== 'N02' || direct.payload?.ok !== true || direct.payload?.nucleus !== 'N01') throw new Error('N02_TO_N01_REAL_PROCESS_HMAC_FAILED: ' + JSON.stringify(direct));",
    "console.log('N02_TO_N01_REAL_PROCESS_E2E_PASS ' + JSON.stringify({source:direct.source,target:direct.target,capability:direct.capability,authentication:'HMAC-SHA256',payload:direct.payload}));",
    "const directHealth = await sendTo('N01', 'mesh.health', { probe: 'N02_TO_N01_SIGNED_HEALTH' }, 15000, 0);",
    "if (directHealth.kind !== 'response' || directHealth.source !== 'N01' || directHealth.target !== 'N02' || directHealth.payload?.ok !== true || directHealth.payload?.status !== 'online') throw new Error('N02_TO_N01_SIGNED_HEALTH_FAILED: ' + JSON.stringify(directHealth));",
    "console.log('N02_TO_N01_SIGNED_HEALTH_PASS ' + JSON.stringify({source:directHealth.source,target:directHealth.target,capability:directHealth.capability,requestAuthentication:'HMAC-SHA256',responseAuthentication:'HMAC-SHA256',payload:directHealth.payload}));",
    "const n02ProbeNonce = randomUUID().replaceAll('-', '').padEnd(32, '0').slice(0, 32);",
    "const n02ProbeCorrelation = randomUUID();",
    "const n02Probe = { protocol:'soul-mesh/1', contractVersion:'1.1.0', id:randomUUID(), correlationId:n02ProbeCorrelation, source:'N01', target:'N02', kind:'request', capability:'mesh.ping', payload:{probe:'N01_TO_N02_DIRECT'}, timestamp:Date.now(), meta:{runtime:'aeternum-core-29',transport:'HTTP',encoding:'json',version:'1.1.0',nonce:n02ProbeNonce,traceId:n02ProbeCorrelation} };",
    "n02Probe.nonce = n02ProbeNonce;",
    "n02Probe.hmac = createHmac('sha256', secret).update(canonicalModernMeshRequest(n02Probe, n02ProbeNonce), 'utf8').digest('hex');",
    "const n02DirectResponse = await fetch(process.env.SOUL_MESH_N02_URL + '/api/soul-mesh', { method:'POST', headers:{'content-type':'application/json','x-soul-mesh-nonce':n02ProbeNonce,'x-soul-mesh-hmac':n02Probe.hmac,'x-soul-correlation-id':n02ProbeCorrelation}, body:JSON.stringify(n02Probe), signal:AbortSignal.timeout(12000) });",
    "const n02DirectBody = await n02DirectResponse.json().catch(() => null);",
    "if (!n02DirectResponse.ok || n02DirectBody?.source !== 'N02' || n02DirectBody?.target !== 'N01' || n02DirectBody?.correlationId !== n02ProbeCorrelation || n02DirectBody?.payload?.nucleus !== 'N02') throw new Error('N01_DIRECT_TO_N02_HTTP_PROBE_FAILED: ' + n02DirectResponse.status + ':' + JSON.stringify(n02DirectBody));",
    "const n02ResponseNonce = String(n02DirectBody.nonce ?? n02DirectBody.meta?.nonce ?? '');",
    "const n02ResponseExpected = createHmac('sha256', secret).update(canonicalModernMeshRequest(n02DirectBody, n02ResponseNonce), 'utf8').digest();",
    "const n02ResponseSupplied = Buffer.from(String(n02DirectBody.hmac ?? ''), 'hex');",
    "if (n02ResponseSupplied.length !== n02ResponseExpected.length || !timingSafeEqual(n02ResponseSupplied, n02ResponseExpected)) throw new Error('N02_DIRECT_RESPONSE_HMAC_INVALID');",
    "console.log('N01_TO_N02_DIRECT_HTTP_PROBE_PASS ' + JSON.stringify({source:n02DirectBody.source,target:n02DirectBody.target,capability:n02DirectBody.capability}));",
    "const n02HealthNonce = randomUUID().replaceAll('-', '').padEnd(32, '0').slice(0, 32);",
    "const n02HealthCorrelation = randomUUID();",
    "const n02HealthProbe = { protocol:'soul-mesh/1', contractVersion:'1.1.0', id:randomUUID(), correlationId:n02HealthCorrelation, source:'N01', target:'N02', kind:'request', capability:'mesh.health', payload:{probe:'N01_TO_N02_SIGNED_HEALTH'}, timestamp:Date.now(), meta:{runtime:'aeternum-core-29',transport:'HTTP',encoding:'json',version:'1.1.0',nonce:n02HealthNonce,traceId:n02HealthCorrelation} };",
    "n02HealthProbe.nonce = n02HealthNonce;",
    "n02HealthProbe.hmac = createHmac('sha256', secret).update(canonicalModernMeshRequest(n02HealthProbe, n02HealthNonce), 'utf8').digest('hex');",
    "const n02HealthResponse = await fetch(process.env.SOUL_MESH_N02_URL + '/api/soul-mesh', { method:'POST', headers:{'content-type':'application/json','x-soul-mesh-nonce':n02HealthNonce,'x-soul-mesh-hmac':n02HealthProbe.hmac,'x-soul-correlation-id':n02HealthCorrelation}, body:JSON.stringify(n02HealthProbe), signal:AbortSignal.timeout(12000) });",
    "const n02HealthBody = await n02HealthResponse.json().catch(() => null);",
    "if (!n02HealthResponse.ok || n02HealthBody?.source !== 'N02' || n02HealthBody?.target !== 'N01' || n02HealthBody?.correlationId !== n02HealthCorrelation || n02HealthBody?.payload?.ok !== true || n02HealthBody?.payload?.status !== 'online') throw new Error('N01_TO_N02_SIGNED_HEALTH_FAILED: ' + n02HealthResponse.status + ':' + JSON.stringify(n02HealthBody));",
    "const n02HealthResponseNonce = String(n02HealthBody.nonce ?? n02HealthBody.meta?.nonce ?? '');",
    "const n02HealthResponseExpected = createHmac('sha256', secret).update(canonicalModernMeshRequest(n02HealthBody, n02HealthResponseNonce), 'utf8').digest();",
    "const n02HealthResponseSupplied = Buffer.from(String(n02HealthBody.hmac ?? ''), 'hex');",
    "if (n02HealthResponseSupplied.length !== n02HealthResponseExpected.length || !timingSafeEqual(n02HealthResponseSupplied, n02HealthResponseExpected)) throw new Error('N02_SIGNED_HEALTH_RESPONSE_HMAC_INVALID');",
    "console.log('N01_TO_N02_SIGNED_HEALTH_PASS ' + JSON.stringify({source:n02HealthBody.source,target:n02HealthBody.target,capability:n02HealthBody.capability,requestAuthentication:'HMAC-SHA256',responseAuthentication:'HMAC-SHA256',payload:n02HealthBody.payload}));",
    "const nonce = randomUUID().replaceAll('-', '').padEnd(32, '0').slice(0, 32);",
    "const correlationId = randomUUID();",
    "const message = { protocol:'soul-mesh/1', contractVersion:'1.1.0', id:randomUUID(), correlationId, source:'N02', target:'N01', kind:'request', capability:'mesh.delegate', payload:{target:'N02',capability:'mesh.ping',payload:{memoryContext:[]}}, timestamp:Date.now(), meta:{runtime:'Eternium-',transport:'HTTP',encoding:'json',version:'1.1.0',nonce,traceId:correlationId} };",
    "message.nonce = nonce;",
    "message.hmac = createHmac('sha256', secret).update(canonicalModernMeshRequest(message, nonce), 'utf8').digest('hex');",
    "const response = await fetch(process.env.SOUL_MESH_N01_URL, { method:'POST', headers:{'content-type':'application/json','x-soul-mesh-nonce':nonce,'x-soul-mesh-hmac':message.hmac,'x-correlation-id':correlationId}, body:JSON.stringify(message), signal:AbortSignal.timeout(35000) });",
    "const body = await response.json().catch(() => null);",
    "if (!response.ok || body?.source !== 'N02' || body?.target !== 'N01' || body?.correlationId !== correlationId || body?.capability !== 'mesh.ping' || body?.payload?.nucleus !== 'N02') throw new Error('N01_TO_N02_REAL_PROCESS_HMAC_FAILED: ' + response.status + ':' + JSON.stringify(body));",
    "const responseNonce = String(body.nonce ?? body.meta?.nonce ?? '');",
    "const supplied = Buffer.from(String(body.hmac ?? ''), 'hex');",
    "const expected = createHmac('sha256', secret).update(canonicalModernMeshRequest(body, responseNonce), 'utf8').digest();",
    "if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) throw new Error('N01_TO_N02_RESPONSE_HMAC_INVALID');",
    "console.log('N01_TO_N02_REAL_PROCESS_E2E_PASS ' + JSON.stringify({source:body.source,target:body.target,capability:body.capability,requestAuthentication:'HMAC-SHA256',responseAuthentication:'HMAC-SHA256',payload:body.payload}));",
  ].join('\n');

  const evidence = await runN02Client(driver);
  if (!evidence.includes('N02_TO_N01_REAL_PROCESS_E2E_PASS')
    || !evidence.includes('N02_TO_N01_SIGNED_HEALTH_PASS')
    || !evidence.includes('N01_TO_N02_DIRECT_HTTP_PROBE_PASS')
    || !evidence.includes('N01_TO_N02_SIGNED_HEALTH_PASS')
    || !evidence.includes('N01_TO_N02_REAL_PROCESS_E2E_PASS')) {
    throw new Error('N01_N02_BIDIRECTIONAL_PASS_MARKERS_MISSING.\n' + evidence);
  }
  console.log(JSON.stringify({
    system: 'SOUL',
    stage: 'N01_N02_REAL_PROCESS_PAIR_E2E',
    status: 'PASS',
    evidence: evidence.trim(),
    independentProcesses: true,
    requestAndResponseAuthentication: 'HMAC-SHA256',
    secret: 'ephemeral process environment; never persisted',
    checkedAt: new Date().toISOString(),
  }, null, 2));
} catch (error) {
  console.error(JSON.stringify({
    system: 'SOUL',
    stage: 'N01_N02_REAL_PROCESS_PAIR_E2E',
    status: 'FAILED',
    error: error instanceof Error ? error.message : String(error),
    serverLogs: Object.fromEntries(output),
  }, null, 2));
  process.exitCode = 1;
} finally {
  await Promise.all(children.reverse().map(stop));
}
