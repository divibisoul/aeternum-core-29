const encoder = new TextEncoder();
function compareUtf8(a: string, b: string): number {
  const left = encoder.encode(a), right = encoder.encode(b), length = Math.min(left.length, right.length);
  for (let i = 0; i < length; i += 1) if (left[i] !== right[i]) return left[i] - right[i];
  return left.length - right.length;
}
function goString(value: string): string {
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new Error('N01_GO_JSON_STRING_INVALID');
  return encoded.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
function goValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return goString(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('N01_GO_JSON_NUMBER_INVALID');
    return Object.is(value, -0) ? '-0' : JSON.stringify(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return `[${value.map(item => item === undefined ? 'null' : goValue(item)).join(',')}]`;
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).filter(key => record[key] !== undefined).sort(compareUtf8);
    return `{${keys.map(key => `${goString(key)}:${goValue(record[key])}`).join(',')}}`;
  }
  throw new Error('N01_GO_JSON_VALUE_UNSUPPORTED');
}
export function canonicalGoStruct(fields: ReadonlyArray<readonly [string, unknown]>, int64Fields: readonly string[] = []): string {
  return `{${fields.map(([key, value]) => {
    if (int64Fields.includes(key)) {
      if (!Number.isSafeInteger(value)) throw new Error('N01_GO_INT64_OUT_OF_RANGE');
      return `${goString(key)}:${String(value)}`;
    }
    return `${goString(key)}:${goValue(value)}`;
  }).join(',')}}`;
}
export function canonicalModernMeshRequest(message: {
  protocol: string; contractVersion: string; id: string; correlationId: string; source: string; target: string;
  kind: string; capability?: string; payload: unknown; timestamp: number;
  meta?: { runtime?: string; transport?: string; encoding?: string; version?: string; nonce?: string; traceId?: string };
}, nonce: string): string {
  return canonicalGoStruct([
    ['protocol', message.protocol], ['contractVersion', message.contractVersion], ['id', message.id],
    ['correlationId', message.correlationId], ['source', message.source], ['target', message.target],
    ['kind', message.kind], ['capability', message.capability?.trim() ?? ''], ['payload', message.payload],
    ['timestamp', message.timestamp], ['transport', message.meta?.transport ?? null], ['meta', message.meta ?? null], ['nonce', nonce],
  ], ['timestamp']);
}

export function canonicalLegacyMeshResponse(response: {
  contractVersion: string; id: string; source: string; target: string; timestamp: number;
  correlationId: string; kind: string; capability?: string; payload?: unknown;
}, nonce: string): string {
  return canonicalGoStruct([
    ['version', '1.0'],
    ['contractVersion', response.contractVersion],
    ['messageId', response.id],
    ['source', response.source],
    ['target', response.target],
    ['timestamp', response.timestamp],
    ['nonce', nonce],
    ['correlationId', response.correlationId],
    ['type', response.kind === 'error' ? 'ERROR' : 'TASK_RESULT'],
    ['payload', { capability: response.capability?.trim() ?? '', payload: response.payload ?? {} }],
  ], ['timestamp']);
}
