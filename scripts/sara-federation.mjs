import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
/**
 * SARA federation adapter for the N01 Soul gateway.
 *
 * SARA remains the owner of SARA operations. This adapter is transport glue:
 * it never invents a success response and never treats configuration as
 * proof of connectivity.
 */

const OPERATION_ROUTES = Object.freeze({
  'sara.health': { method: 'GET', path: '/health' },
  'sara.capabilities': { method: 'GET', path: '/v1/capabilities' },
  'sara.state': { method: 'GET', path: '/v1/state' },
  'sara.cycle': { method: 'POST', path: '/v1/cycle' },
  'sara.audit': { method: 'POST', path: '/v1/audit' },
  'sara.regenerate': { method: 'POST', path: '/v1/regenerate' },
  'sara.trace': { method: 'GET', path: '/v1/trace/{cycle_id}' },
  'sara.vagus.publish': { method:'POST',path:'/v1/vagus' },
  'sara.ccro.validate': { method:'POST',path:'/v1/ccro/validate' },
  'sara.ccro.describe': { method:'GET',path:'/v1/ccro/state' },
  'sara.ccro.transition': { method:'POST',path:'/v1/ccro/transition' },
  'sara.ccro.reopen': { method:'POST',path:'/v1/ccro/reopen' },
  'sara.continuity.record': { method:'POST',path:'/v1/continuity/record' },
  'sara.continuity.recover': { method:'POST',path:'/v1/continuity/recover' },
  'sara.continuity.status': { method:'GET',path:'/v1/continuity/status' },
  'sara.hortacore.assess@1.0.0': { method: 'POST', path: '/v1/hortacore/assess', explicitAssessment: true },
});

export const SARA_MESH_BASE_OPERATIONS=Object.freeze(Object.keys(OPERATION_ROUTES).filter(id=>!OPERATION_ROUTES[id].explicitAssessment));

function normalize(value) {
  return typeof value === 'string' ? value.trim().replace(/\/$/, '') : '';
}

function envValue(primary, fallback) {
  return normalize(process.env[primary] || process.env[fallback] || '');
}

function config() {
  return {
    baseUrl: envValue('SARA_SERVICE_URL', 'SARA_BASE_URL'),
    token: envValue('SARA_SERVICE_TOKEN', 'SARA_API_TOKEN'),
  };
}

export function saraConfigured() {
  const { baseUrl, token } = config();
  return Boolean(baseUrl && token);
}

export function saraHealthConfigured() {
  return Boolean(config().baseUrl);
}

export function saraDescribe() {
  const { baseUrl, token } = config();
  return {
    provider: 'SARA',
    protocol: 'sara-http/1',
    contractVersion: '1.0.0',
    configured: Boolean(baseUrl && token),
    credentialsPresent: Boolean(token),
    meshRelayContract:'soul.sara.mesh-relay/1',
    meshVersionedCapabilities:SARA_MESH_BASE_OPERATIONS.map(x=>x+'@1.0.0'),
    operations: Object.entries(OPERATION_ROUTES).map(([id, route]) => ({
      id,
      method: route.method,
      endpoint: route.path,
      owner: 'SARA',
      ...(route.explicitAssessment ? { requiresExplicitAssessment: true } : {}),
    })),
    proofRule: {
      configured: 'URL + credential',
      connected: 'real request + correlated valid response',
      failure: 'explicit error; no synthetic success',
    },
  };
}

function routeFor(capability, payload) {
  const route = OPERATION_ROUTES[capability];
  if (!route) throw new Error('SARA_CAPABILITY_NOT_SUPPORTED');

  if (capability === 'sara.trace') {
    const cycleId = payload && typeof payload === 'object' ? String(payload.cycle_id || '').trim() : '';
    if (!cycleId) throw new Error('SARA_CYCLE_ID_REQUIRED');
    return { ...route, path: '/v1/trace/' + encodeURIComponent(cycleId) };
  }
  return route;
}

// A witness belongs to the exact locally authenticated adapter result,
// not a serialized caller assertion. No raw MAC or body is retained.
const verifiedN01Receipts=new WeakMap();
export function readVerifiedN01Receipt(result){
  const proof=result && verifiedN01Receipts.get(result);
  return proof?{...proof}:null;
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function correlationFrom(payload, fallback) {
  if (isRecord(payload) && typeof payload.correlation_id === 'string' && payload.correlation_id.trim()) {
    return payload.correlation_id.trim();
  }
  if (isRecord(payload) && typeof payload.cycle_id === 'string' && payload.cycle_id.trim()) {
    return payload.cycle_id.trim();
  }
  return fallback;
}

function buildBody(capability, payload, correlationId) {
  if (capability === 'sara.hortacore.assess@1.0.0') {
    if (!isRecord(payload) || !isRecord(payload.proposal)) throw new Error('SARA_HORTACORE_PROPOSAL_REQUIRED');
    return { proposal: payload.proposal };
  }
  if (capability === 'sara.vagus.publish' || capability === 'sara.ccro.validate' || capability === 'sara.continuity.record' || capability === 'sara.continuity.recover') {
    if (!isRecord(payload)) throw new Error('SARA_OBJECT_REQUIRED');
    return { ...payload };
  }
  if (capability === 'sara.cycle') {
    if (!isRecord(payload) || typeof payload.input !== 'string' || !payload.input.trim()) {
      throw new Error('SARA_INPUT_REQUIRED');
    }
    return {
      ...payload,
      cycle_id: typeof payload.cycle_id === 'string' && payload.cycle_id.trim()
        ? payload.cycle_id.trim()
        : correlationId,
    };
  }

  if (capability === 'sara.audit' || capability === 'sara.regenerate') {
    if (!isRecord(payload) || typeof payload.input !== 'string' || !payload.input.trim()) {
      throw new Error('SARA_INPUT_REQUIRED');
    }
    return { ...payload };
  }

  if (capability === 'sara.ccro.transition') {
    if (
      !isRecord(payload)
      || typeof payload.current_state !== 'string' || !payload.current_state.trim()
      || typeof payload.next_state !== 'string' || !payload.next_state.trim()
      || !isRecord(payload.evidence) || Object.keys(payload.evidence).length === 0
    ) throw new Error('SARA_CCRO_TRANSITION_INPUT_REQUIRED');
    return {
      current_state: payload.current_state.trim(),
      next_state: payload.next_state.trim(),
      evidence: payload.evidence,
    };
  }

  if (capability === 'sara.ccro.reopen') {
    if (
      !isRecord(payload)
      || typeof payload.current_state !== 'string' || !payload.current_state.trim()
      || typeof payload.target_state !== 'string' || !payload.target_state.trim()
      || typeof payload.reason !== 'string' || !payload.reason.trim()
      || !Array.isArray(payload.provenance_refs) || payload.provenance_refs.length === 0
      || payload.provenance_refs.some(item => typeof item !== 'string' || !item.trim())
    ) throw new Error('SARA_CCRO_REOPEN_INPUT_REQUIRED');
    return {
      current_state: payload.current_state.trim(),
      target_state: payload.target_state.trim(),
      reason: payload.reason.trim(),
      provenance_refs: payload.provenance_refs.map(item => item.trim()),
    };
  }

  return undefined;
}

export async function requestSara(capability, payload = {}, correlationId, options = {}) {
  if ((capability==='sara.vagus.publish'||capability.startsWith('sara.ccro.')||capability.startsWith('sara.continuity.'))&&!options.strictCorrelation) throw new Error('SARA_VERSIONED_MESH_REQUIRED');
  if (capability === 'sara.hortacore.assess@1.0.0' && options.explicitAssessment !== true) throw new Error('SARA_EXPLICIT_ASSESSMENT_REQUIRED');
  const { baseUrl, token } = config();
  if (!baseUrl || (capability !== 'sara.health' && !token)) {
    throw new Error('SARA_SERVICE_NOT_CONFIGURED');
  }

  const route = routeFor(capability, payload);
  const signedCorrelation=typeof correlationId==='string'?correlationId:'';
  if(options.strictCorrelation && (!signedCorrelation.trim() || signedCorrelation!==signedCorrelation.trim() || (isRecord(payload)&&typeof payload.correlation_id==='string'&&payload.correlation_id!==signedCorrelation))) throw new Error('SARA_SIGNED_CORRELATION_MISMATCH');
  const correlation = options.strictCorrelation ? signedCorrelation : correlationFrom(payload, signedCorrelation || crypto.randomUUID());
  const controller = new AbortController();
  const timeoutMs = options.strictCorrelation ? 15_000 : Number(process.env.SARA_REQUEST_TIMEOUT_MS || 30_000);
  const timer = setTimeout(() => controller.abort(), Math.max(250, timeoutMs));

  try {
    const headers = {
      accept: 'application/json',
      'X-Correlation-ID': correlation,
    };
    const body = buildBody(capability, payload, correlation);
    if (route.method === 'POST') {
      headers['content-type'] = 'application/json';
      headers.authorization = 'Bearer ' + token;
    } else if (capability !== 'sara.health') {
      headers.authorization = 'Bearer ' + token;
    }

    const encodedBody = body === undefined ? undefined : JSON.stringify(body);
    let circulationReceiptVerifier,verifiedCirculationProof;
    if(options.n01Circulation === true){
      const key=process.env.SOUL_N01_CIRCULATION_KEY||'';
      const targetUrl=new URL(baseUrl);
      if(capability!=='sara.vagus.publish'||!['soul.event.observation@1.0.0','soul.vagus.calm@1.0.0'].includes(body?.type)||body.source!=='N01'||targetUrl.hostname!=='127.0.0.1'||Buffer.byteLength(key)<32||key===token||key===process.env.SOUL_MESH_HMAC_SECRET||key===process.env.SOUL_MESH_SECRET||key===process.env.SOUL_MESH_TOKEN)throw new Error('N01_CIRCULATION_AUTH_OR_ROUTE_INVALID');
      headers['X-N01-Circulation-Hmac']=createHmac('sha256',key).update(encodedBody).digest('hex');
      const requestDigest=createHash('sha256').update(encodedBody).digest('hex');
      circulationReceiptVerifier=(bytes,response)=>{
        const actual=response.headers.get('X-N01-Circulation-Receipt-Hmac')||'';
        const expected=createHmac('sha256',key).update('receipt:'+requestDigest+':').update(bytes).digest('hex');
        if(!/^[a-f0-9]{64}$/.test(actual)||!timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expected,'hex')))throw new Error('N01_CIRCULATION_RECEIPT_AUTH_INVALID');
        verifiedCirculationProof={scheme:'N01_SARA_LEGACY_HMAC_SHA256',verified:true,
          request_body_sha256:requestDigest,response_body_sha256:createHash('sha256').update(bytes).digest('hex'),
          receipt_mac_sha256:createHash('sha256').update(Buffer.from(actual,'hex')).digest('hex')};
      };
    }
    const response = await fetch(baseUrl + route.path, {
      method: route.method,
      headers,
      ...(encodedBody === undefined ? {} : { body: encodedBody }),
      signal: controller.signal,
      cache: 'no-store',
      ...(options.requireCorrelationEvidence ? { redirect: 'error' } : {}),
    });
    const responsePayload = options.strictCorrelation ? await boundedJson(response,768*1024,circulationReceiptVerifier) : await response.json().catch(() => null);

    if (!response.ok) {
      const detail = isRecord(responsePayload) && 'error' in responsePayload
        ? JSON.stringify(responsePayload.error)
        : 'request failed';
      throw new Error('SARA_HTTP_' + response.status + ':' + detail);
    }

    if (!isRecord(responsePayload)) throw new Error('SARA_INVALID_RESPONSE');
    const echoedCorrelation = response.headers.get('X-Correlation-ID');
    if(options.strictCorrelation && echoedCorrelation !== correlation) throw new Error('SARA_CORRELATION_EVIDENCE_REQUIRED');
    if (options.requireCorrelationEvidence && echoedCorrelation !== correlation && responsePayload.correlation_id !== correlation) throw new Error('SARA_CORRELATION_EVIDENCE_REQUIRED');
    if (echoedCorrelation && echoedCorrelation !== correlation) {
      throw new Error('SARA_CORRELATION_ID_MISMATCH');
    }
    if (
      capability !== 'sara.health' &&
      capability !== 'sara.state' &&
      capability !== 'sara.capabilities' &&
      capability !== 'sara.trace' &&
      typeof responsePayload.correlation_id === 'string' &&
      responsePayload.correlation_id !== correlation
    ) {
      throw new Error('SARA_CORRELATION_ID_MISMATCH');
    }

    const result={
      capability,
      correlationId: correlation,
      provider: 'SARA',
      payload: responsePayload,
      ...(options.requireCorrelationEvidence ? { correlationVerified: true } : {}),
    };
    if(verifiedCirculationProof&&options.strictCorrelation&&options.requireCorrelationEvidence)verifiedN01Receipts.set(result,Object.freeze(verifiedCirculationProof));
    return result;
  } finally {
    clearTimeout(timer);
  }
}

async function boundedJson(response,limit,verify){
  const declared=Number(response.headers.get('Content-Length')||0);
  if(declared>limit) throw new Error('SARA_RESPONSE_BOUND');
  if(!response.body)throw new Error('SARA_INVALID_RESPONSE');
  const reader=response.body.getReader();let count=0;const chunks=[];
  try {while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();throw new Error('SARA_RESPONSE_BOUND');}chunks.push(Buffer.from(value));}}
  finally{reader.releaseLock();}
  const bytes=Buffer.concat(chunks);if(verify)verify(bytes,response);
  try{return JSON.parse(bytes.toString('utf8'));}catch{throw new Error('SARA_INVALID_RESPONSE');}
}
export { OPERATION_ROUTES };
