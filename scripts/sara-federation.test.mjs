import http from 'node:http';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { requestSara, saraConfigured, saraHealthConfigured, saraDescribe } from './sara-federation.mjs';

const original = {
  serviceUrl: process.env.SARA_SERVICE_URL,
  serviceToken: process.env.SARA_SERVICE_TOKEN,
};

function restoreEnv() {
  if (original.serviceUrl === undefined) delete process.env.SARA_SERVICE_URL;
  else process.env.SARA_SERVICE_URL = original.serviceUrl;
  if (original.serviceToken === undefined) delete process.env.SARA_SERVICE_TOKEN;
  else process.env.SARA_SERVICE_TOKEN = original.serviceToken;
}

const ccroRequests = [];
const server = http.createServer((req, res) => {
  const correlation = String(req.headers['x-correlation-id'] || '');
  res.setHeader('content-type', 'application/json');
  if (req.url === '/health') {
    res.statusCode = 200;
    res.end(JSON.stringify({ service: 'SARA', ready: true }));
    return;
  }
  if (req.headers.authorization !== 'Bearer test-token') {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: 'UNAUTHORIZED' }));
    return;
  }
  if (req.url === '/v1/capabilities') {
    res.setHeader('x-correlation-id', correlation);
    res.statusCode = 200;
    res.end(JSON.stringify({ service: 'SARA', correlation_id: correlation, operations: ['sara.cycle@1.0.0', 'sara.ccro.describe@1.0.0', 'sara.ccro.validate@1.0.0', 'sara.ccro.transition@1.0.0', 'sara.ccro.reopen@1.0.0'] }));
    return;
  }
  if (req.url === '/v1/cycle' && req.method === 'POST') {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      const body = JSON.parse(raw);
      res.setHeader('x-correlation-id', correlation);
      res.statusCode = 200;
      res.end(JSON.stringify({
        cycle_id: body.cycle_id,
        final_state: 'validated',
        correlation_id: correlation,
      }));
    });
    return;
  }
  if (req.url === '/v1/ccro/state' && req.method === 'GET') {
    res.setHeader('x-correlation-id', correlation);
    res.statusCode = 200;
    res.end(JSON.stringify({ available: true, model_valid: true, correlation_id: correlation }));
    return;
  }
  if (req.url.startsWith('/v1/ccro/') && req.method === 'POST') {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      ccroRequests.push({ path: req.url, body, correlation });
      res.setHeader('x-correlation-id', correlation);
      res.statusCode = 200;
      res.end(JSON.stringify({
        operation: req.url.split('/').pop(),
        correlation_id: correlation,
        result: { valid: true, state_mutated: false, persisted: false, history_policy: 'APPEND_ONLY' },
      }));
    });
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'NOT_FOUND' }));
});

try {
  delete process.env.SARA_SERVICE_URL;
  delete process.env.SARA_SERVICE_TOKEN;
  assert.equal(saraConfigured(), false);
  assert.equal(saraHealthConfigured(), false);
  assert.equal(saraDescribe().configured, false);

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  process.env.SARA_SERVICE_URL = `http://127.0.0.1:${port}`;
  delete process.env.SARA_SERVICE_TOKEN;

  assert.equal(saraConfigured(), false);
  assert.equal(saraHealthConfigured(), true);
  const health = await requestSara('sara.health', {}, 'n01-sara-health-001');
  assert.equal(health.payload.service, 'SARA');

  process.env.SARA_SERVICE_TOKEN = 'test-token';
  assert.equal(saraConfigured(), true);
  const correlationId = 'n01-sara-test-001';
  const discovery = await requestSara('sara.capabilities', {}, correlationId);
  assert.equal(discovery.provider, 'SARA');
  assert.equal(discovery.correlationId, correlationId);
  assert.deepEqual(discovery.payload.operations, ['sara.cycle@1.0.0', 'sara.ccro.describe@1.0.0', 'sara.ccro.validate@1.0.0', 'sara.ccro.transition@1.0.0', 'sara.ccro.reopen@1.0.0']);
  assert.equal(new Set(saraDescribe().operations.map(item => item.id)).size, saraDescribe().operations.length);

  const cycle = await requestSara('sara.cycle', { input: 'preservar capacidade', cycle_id: correlationId }, correlationId);
  assert.equal(cycle.provider, 'SARA');
  assert.equal(cycle.correlationId, correlationId);
  assert.equal(cycle.payload.cycle_id, correlationId);
  assert.equal(cycle.payload.final_state, 'validated');

  const ccroDescribe = await requestSara('sara.ccro.describe', {}, 'n01-ccro-describe-001', {strictCorrelation:true,requireCorrelationEvidence:true});
  assert.equal(ccroDescribe.payload.model_valid, true);
  const ccroValidation = await requestSara('sara.ccro.validate', {}, 'n01-ccro-validate-001', {strictCorrelation:true,requireCorrelationEvidence:true});
  assert.equal(ccroValidation.payload.result.valid, true);
  const evidence = { identity: 'known', provenance: 'source-ref' };
  const ccroTransition = await requestSara('sara.ccro.transition', {
    current_state: 'IDENTIFIED', next_state: 'INVESTIGATED', evidence,
  }, 'n01-ccro-transition-001', {strictCorrelation:true,requireCorrelationEvidence:true});
  assert.equal(ccroTransition.payload.result.state_mutated, false);
  const ccroReopen = await requestSara('sara.ccro.reopen', {
    current_state: 'VALIDATED', target_state: 'INVESTIGATED',
    reason: 'new evidence', provenance_refs: ['docs/source.md'],
  }, 'n01-ccro-reopen-001', {strictCorrelation:true,requireCorrelationEvidence:true});
  assert.equal(ccroReopen.payload.result.history_policy, 'APPEND_ONLY');
  assert.equal(ccroRequests.length, 3);
  assert.deepEqual(ccroRequests.map(item => item.path), [
    '/v1/ccro/validate', '/v1/ccro/transition', '/v1/ccro/reopen',
  ]);
  assert.equal(ccroRequests[1].body.current_state, 'IDENTIFIED');
  assert.equal(ccroRequests[1].body.next_state, 'INVESTIGATED');
  assert.deepEqual(ccroRequests[1].body.evidence, evidence);
  assert.equal(ccroRequests[2].body.target_state, 'INVESTIGATED');
  assert.deepEqual(ccroRequests[2].body.provenance_refs, ['docs/source.md']);

  await assert.rejects(
    requestSara('sara.ccro.transition', { current_state: 'IDENTIFIED', next_state: 'VALIDATED' }, 'missing-evidence',{strictCorrelation:true,requireCorrelationEvidence:true}),
    /SARA_CCRO_TRANSITION_INPUT_REQUIRED/,
  );

  await assert.rejects(requestSara('sara.ccro.describe',{},'legacy-ccro'),/SARA_VERSIONED_MESH_REQUIRED/);
  await assert.rejects(requestSara('sara.ccro.reopen',{},'legacy-ccro'),/SARA_VERSIONED_MESH_REQUIRED/);
  console.log('N01 SARA federation adapter checks: PASS');
} finally {
  server.close();
  await once(server, 'close').catch(() => undefined);
  restoreEnv();
}
