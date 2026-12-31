import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { goRequest, legacyResponse } from './soul-mesh-wire-canonical.mjs';

const publicPort = Number(process.env.SOUL_MESH_N01_PORT || process.env.PORT || 8080);
const internalPort = publicPort + 1;
const host = process.env.SOUL_MESH_N01_HOST || '0.0.0.0';
const N07_URL = String(process.env.SOUL_MESH_N07_URL || '').trim().replace(/\/$/, '');
const KEY1=String(process.env.SOUL_MESH_SECRET||'').trim(),KEY2=String(process.env.SOUL_MESH_HMAC_SECRET||'').trim();
if(KEY1&&KEY2&&KEY1!==KEY2)throw new Error('MESH_SECRET_ALIAS_MISMATCH');
const SECRET=KEY1||KEY2;
const RELAY_TOKEN=String(process.env.SOUL_MESH_N01_RELAY_TOKEN||'').trim();
const RELAY_IDS=new Map();
function relayAuthorized(req){
 if(Buffer.byteLength(RELAY_TOKEN)<32||RELAY_TOKEN===SECRET||RELAY_TOKEN===process.env.SOUL_MESH_TOKEN||RELAY_TOKEN===process.env.SOUL_CONTINUITY_MESH_KEY) return false;
 const actual=Buffer.from(String(req.headers.authorization||'')),expected=Buffer.from('Bearer '+RELAY_TOKEN);
 return actual.length===expected.length&&crypto.timingSafeEqual(actual,expected);
}
const PROTOCOL = 'soul-mesh/1';
const CONTRACT_VERSION = '1.1.0';
const childArgs=(process.env.SOUL_HORTACORE_GATEWAY_OBSERVE==='true'||process.env.SOUL_SARA_OUTBOUND_MESH==='true'||process.env.SOUL_N01_CIRCULATION_ENABLED==='true'||process.env.SOUL_HORTACORE_V3_ATTESTATION_ENABLED==='true')?['--experimental-transform-types','--loader','./scripts/n01-ts-extension-loader.mjs','scripts/soul-mesh-server.mjs']:['scripts/soul-mesh-server.mjs'];
const child = spawn(process.execPath, childArgs, {
  env: { ...process.env, SOUL_MESH_SECRET:SECRET, SOUL_MESH_N01_PORT: String(internalPort) },
  stdio: 'inherit',
});

function upstreamPath(reqUrl) {
  if (reqUrl === '/api/soul-mesh/register') return '/mesh/register';
  if (reqUrl === '/api/soul-mesh/peers' || reqUrl === '/api/soul-mesh/discovery') return '/mesh/discovery';
  if (reqUrl === '/api/soul-mesh/health') return '/mesh/health';
  return reqUrl;
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 2_000_000) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(Buffer.from(chunk));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function writeDirect(res, status, body) {
  const output = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(output.length),
  });
  res.end(output);
}

function canonicalN07Relay(message, nonce) {
  return JSON.stringify({
    protocol: message.protocol,
    contractVersion: message.contractVersion,
    id: message.id,
    correlationId: message.correlationId,
    source: message.source,
    target: message.target,
    kind: message.kind,
    capability: message.capability,
    payload: message.payload || {},
    timestamp: message.timestamp,
    transport: message.meta?.transport,
    meta: message.meta,
    nonce,
  });
}

function signN07Relay(message, nonce) {
  return crypto.createHmac('sha256', SECRET).update(goRequest(message, nonce)).digest('hex');
}

function verifyN07Response(message) {
  if (!message || message.protocol !== PROTOCOL || message.contractVersion !== CONTRACT_VERSION) throw new Error('INVALID_N07_RESPONSE_CONTRACT');
  if (message.source !== 'N07' || message.target !== 'N01') throw new Error('INVALID_N07_RESPONSE_ROUTE');
  if (!message.correlationId || !message.nonce || !message.hmac) throw new Error('INVALID_N07_RESPONSE_AUTH');
  if (!Number.isFinite(message.timestamp) || Math.abs(Date.now() - message.timestamp) > 30_000) throw new Error('N07_RESPONSE_TIMESTAMP_OUT_OF_RANGE');
  const canonical = legacyResponse(message,message.nonce,true);
  const expected = crypto.createHmac('sha256', SECRET).update(canonical).digest('hex');
  const actual = String(message.hmac);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) throw new Error('N07_RESPONSE_HMAC_INVALID');
}

async function relayToN07(message) {
  if (!N07_URL) throw new Error('SOUL_MESH_N07_URL_NOT_CONFIGURED');
  if (Buffer.byteLength(SECRET)<32) throw new Error('SOUL_MESH_SECRET_NOT_CONFIGURED');
  if (!message || message.protocol !== PROTOCOL || message.contractVersion !== CONTRACT_VERSION || message.source !== 'N01' || message.target !== 'N07') throw new Error('INVALID_N01_TO_N07_REQUEST');
  if (!message.id || !message.correlationId || message.kind !== 'request' || !message.capability || !Number.isFinite(message.timestamp)) throw new Error('INVALID_N01_TO_N07_REQUEST');
  const now=Date.now();
  if(Math.abs(now-message.timestamp)>30000||typeof message.id!=='string'||!message.id.trim()||message.id.length>128||typeof message.correlationId!=='string'||!message.correlationId.trim()||message.correlationId.length>512)throw new Error('N01_RELAY_IDENTITY_INVALID');
  for(const [id,at] of RELAY_IDS)if(now-at>60000)RELAY_IDS.delete(id);
  if(RELAY_IDS.has(message.id))throw new Error('N01_RELAY_EFFECT_ALREADY_OBSERVED');
  if(RELAY_IDS.size>=4096)throw new Error('N01_RELAY_EFFECT_WINDOW_FULL');
  RELAY_IDS.set(message.id,now);
  const nonce = crypto.randomUUID().replaceAll('-','');
  const wire={...message,nonce,meta:{...(message.meta||{}),transport:'HTTP',nonce,traceId:message.correlationId}};
  const signature = signN07Relay(wire, nonce);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${N07_URL}/api/soul-mesh`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-soul-correlation-id': message.correlationId,
        'x-soul-mesh-nonce': nonce,
        'x-soul-mesh-hmac': signature,
      },
      body: JSON.stringify(wire),
      signal: controller.signal,
      cache: 'no-store',redirect:'error',
    });
    const body = await response.json().catch(() => ({}));
    if (body.correlationId !== message.correlationId||body.capability!==message.capability||!['response','error'].includes(body.kind)) throw new Error('N07_CORRELATION_MISMATCH');
    verifyN07Response(body);
    if (!response.ok&&body.kind!=='error') throw new Error(`N07_HTTP_${response.status}`);
    return body;
  } finally {
    clearTimeout(timer);
  }
}

async function proxy(req, res) {
  const rawBody = req.method === 'POST' ? await readRequestBody(req) : Buffer.alloc(0);

  if (req.method === 'POST' && req.url === '/api/soul-mesh/n07') {
    // This endpoint generates a trusted N01 signature. The claimed source
    // field or a shared Mesh credential is not permission to sign as N01.
    if(!relayAuthorized(req)){writeDirect(res,403,{error:'N01_RELAY_APP_AUTH_REQUIRED'});return;}
    try {
      const message = JSON.parse(rawBody.toString('utf8'));
      if (message?.source !== 'N01' || message?.target !== 'N07') {
        writeDirect(res, 400, { error: 'N01_N07_ROUTE_REQUIRED' });
        return;
      }
      const body = await relayToN07(message);
      writeDirect(res, body.kind === 'error' ? 502 : 200, body);
      return;
    } catch (error) {
      writeDirect(res, 502, { error: error instanceof Error ? error.message : 'N07_RELAY_ERROR' });
      return;
    }
  }

  if (req.method === 'POST' && req.url === '/api/soul-mesh') {
    try {
      const message = JSON.parse(rawBody.toString('utf8'));
      if (message?.protocol === PROTOCOL && message.source === 'N07' && message.target === 'N01' && ['response','error'].includes(message.kind)) {
        if (message.contractVersion !== CONTRACT_VERSION || !message.id || !message.correlationId || !['response', 'error'].includes(message.kind)) {
          writeDirect(res, 400, {
            protocol: PROTOCOL, contractVersion: CONTRACT_VERSION, id: crypto.randomUUID(),
            correlationId: message.correlationId || crypto.randomUUID(), source: 'N01', target: 'N07',
            kind: 'error', capability: message.capability || '',
            payload: { error: 'INVALID_N07_RESPONSE_CONTRACT' }, timestamp: Date.now(),
          });
          return;
        }
        if(Buffer.byteLength(SECRET)<32){writeDirect(res,403,{error:'N07_RESPONSE_AUTH_REQUIRED'});return;} verifyN07Response(message);
        writeDirect(res, message.kind === 'error' ? 502 : 200, message);
        return;
      }
    } catch {
      // Let the internal server return its normal INVALID_JSON response.
    }
  }

  const requestPath = upstreamPath(req.url);
  const headers = { ...req.headers, host: `127.0.0.1:${internalPort}` };
  const request = http.request({ hostname: '127.0.0.1', port: internalPort, path: requestPath, method: req.method, headers }, (upstream) => {
    const chunks = [];
    upstream.on('data', chunk => chunks.push(Buffer.from(chunk)));
    upstream.on('end', () => {
      const body = Buffer.concat(chunks);
      // Forward exact bytes; never rewrite a signed response's version.
      const output=body;
      const responseHeaders = { ...upstream.headers, 'content-length': String(output.length) };
      delete responseHeaders['transfer-encoding'];
      res.writeHead(upstream.statusCode || 502, responseHeaders);
      res.end(output);
    });
  });
  request.on('error', error => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'SOUL_MESH_UPSTREAM_ERROR', detail: error.message }));
  });
  request.end(rawBody);
}

const server = http.createServer((req, res) => proxy(req, res).catch(error => {
  if (!res.headersSent) res.writeHead(400, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'SOUL_MESH_INGRESS_ERROR' }));
}));
server.on('error', error => {
  console.error(`Soul Mesh public ingress bind error on ${host}:${publicPort}:`, error);
  child.kill('SIGTERM');
  process.exitCode = 1;
});
server.listen(publicPort, host);

function shutdown(signal) {
  server.close(() => child.kill('SIGTERM'));
  setTimeout(() => child.kill('SIGKILL'), 5_000).unref();
  console.log(`Soul Mesh ingress stopped (${signal})`);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
child.on('error', error => {
  console.error('Soul Mesh internal child spawn error:', error);
});

child.on('exit', (code, signal) => {
  console.error(`Soul Mesh internal child exited (code=${code ?? 'null'}, signal=${signal ?? 'null'})`);
  if (code !== 0 && signal === null) process.exit(code ?? 1);
});
