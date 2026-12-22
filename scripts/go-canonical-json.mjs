const encoder = new TextEncoder();

function compareUtf8(left, right) {
  return Buffer.compare(encoder.encode(left), encoder.encode(right));
}

function goString(value) {
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new Error('N01_GO_JSON_STRING_INVALID');
  return encoded.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(new RegExp(String.fromCharCode(0x2028), 'g'), '\\u2028').replace(new RegExp(String.fromCharCode(0x2029), 'g'), '\\u2029');
}

function goValue(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return goString(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('N01_GO_JSON_NUMBER_INVALID');
    return Object.is(value, -0) ? '-0' : JSON.stringify(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return '[' + value.map(item => item === undefined ? 'null' : goValue(item)).join(',') + ']';
  if (typeof value === 'object') {
    const record = value;
    const keys = Object.keys(record).filter(key => record[key] !== undefined).sort(compareUtf8);
    return '{' + keys.map(key => goString(key) + ':' + goValue(record[key])).join(',') + '}';
  }
  throw new Error('N01_GO_JSON_VALUE_UNSUPPORTED');
}

function canonicalGoStruct(fields, int64Fields = []) {
  return '{' + fields.map(([key, value]) => {
    if (int64Fields.includes(key)) {
      if (!Number.isSafeInteger(value)) throw new Error('N01_GO_INT64_OUT_OF_RANGE');
      return goString(key) + ':' + String(value);
    }
    return goString(key) + ':' + goValue(value);
  }).join(',') + '}';
}

export function canonicalModernMeshRequest(message, nonce) {
  return canonicalGoStruct([
    ['protocol', message.protocol],
    ['contractVersion', message.contractVersion],
    ['id', String(message.id ?? '').trim()],
    ['correlationId', message.correlationId],
    ['source', message.source],
    ['target', message.target],
    ['kind', String(message.kind ?? '').trim()],
    ['capability', String(message.capability ?? '').trim()],
    ['payload', message.payload],
    ['timestamp', message.timestamp],
    ['transport', message.meta?.transport ?? null],
    ['meta', message.meta ?? null],
    ['nonce', nonce],
  ], ['timestamp']);
}

export function canonicalLegacyMeshResponse(body, nonce) {
  return canonicalGoStruct([
    ['version', '1.0'],
    ['contractVersion', body.contractVersion],
    ['messageId', body.id],
    ['source', body.source],
    ['target', body.target],
    ['timestamp', body.timestamp],
    ['nonce', nonce],
    ['correlationId', body.correlationId],
    ['type', body.kind === 'error' ? 'ERROR' : 'TASK_RESULT'],
    ['payload', { capability: String(body.capability ?? '').trim(), payload: body.payload ?? {} }],
  ], ['timestamp']);
}
