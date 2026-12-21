export const SOUL_MESH_VERSION = '1.0' as const;
export const SOUL_MESH_CONTRACT_VERSION = '1.1.0' as const;

export const MESSAGE_TYPES = ['PING','HEALTH','CAPABILITY_REQUEST','TASK','TASK_RESULT','ERROR'] as const;
export type MessageType = typeof MESSAGE_TYPES[number];
export type SoulNodeId = 'N01' | 'N02' | 'N03' | 'N04' | 'N05' | 'N06' | 'N07' | 'BROADCAST';

export interface SoulMeshEnvelope<T = unknown> {
  version: typeof SOUL_MESH_VERSION;
  contractVersion: typeof SOUL_MESH_CONTRACT_VERSION;
  messageId: string;
  source: SoulNodeId;
  target: SoulNodeId;
  timestamp: number;
  nonce: string;
  correlationId: string;
  type: MessageType;
  ttl?: number;
  hmac: string;
  payload: T;
  operation?: string;
  metadata?: Record<string, string>;
}

export interface EnvelopeValidationOptions { nowMs?: number; maxClockSkewMs?: number; seenNonces?: Set<string>; requireContractVersion?: boolean; }
const encoder = new TextEncoder();

function compareUtf8(left: string, right: string): number {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return a.length - b.length;
}

/** Mirrors Go encoding/json's float64 formatting threshold and exponent notation. */
function canonicalGoNumber(value: number): string {
  if (!Number.isFinite(value)) throw new Error('Invalid JSON number in SOUL Mesh envelope');
  if (Object.is(value, -0)) return '-0';
  const raw = JSON.stringify(value);
  if (raw === undefined) throw new Error('Invalid JSON number in SOUL Mesh envelope');
  const [rawMantissa, exponentText] = raw.toLowerCase().split('e');
  const sign = rawMantissa.startsWith('-') ? '-' : '';
  const mantissa = sign ? rawMantissa.slice(1) : rawMantissa;
  const exponent = exponentText === undefined ? 0 : Number.parseInt(exponentText, 10);
  const point = mantissa.indexOf('.');
  let digits = mantissa.replace('.', '');
  let decimalPosition = (point < 0 ? mantissa.length : point) + exponent;
  while (digits.startsWith('0') && digits.length > 1) {
    digits = digits.slice(1);
    decimalPosition -= 1;
  }
  while (digits.endsWith('0') && digits.length > 1) digits = digits.slice(0, -1);
  if (digits === '0') return '0';
  const scientificExponent = decimalPosition - 1;
  if (scientificExponent < -4 || scientificExponent >= 6) {
    const fraction = digits.length > 1 ? `.${digits.slice(1)}` : '';
    const exponentSign = scientificExponent >= 0 ? '+' : '-';
    const magnitude = String(Math.abs(scientificExponent)).padStart(2, '0');
    return `${sign}${digits[0]}${fraction}e${exponentSign}${magnitude}`;
  }
  if (decimalPosition <= 0) return `${sign}0.${'0'.repeat(-decimalPosition)}${digits}`;
  if (decimalPosition >= digits.length) return `${sign}${digits}${'0'.repeat(decimalPosition - digits.length)}`;
  return `${sign}${digits.slice(0, decimalPosition)}.${digits.slice(decimalPosition)}`;
}

function canonicalGoInt64(value: number): string {
  if (!Number.isSafeInteger(value)) throw new Error('N07 int64 field is outside JavaScript safe integer range');
  return String(value);
}

function canonicalGoValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string') {
    return JSON.stringify(value)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }
  if (typeof value === 'number') return canonicalGoNumber(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return `[${value.map(canonicalGoValue).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort(compareUtf8);
    return `{${keys.map(key => `${canonicalGoValue(key)}:${canonicalGoValue(record[key])}`).join(',')}}`;
  }
  throw new Error('Unsupported value in SOUL Mesh JSON envelope');
}

/** Reproduces N07 protocol.MeshEnvelope's Go struct order and encoding/json map rules. */
function canonicalUnsignedEnvelope<T>(envelope: SoulMeshEnvelope<T>): string {
  const fields: Array<readonly [string, unknown]> = [
    ['version', envelope.version],
    ['contractVersion', envelope.contractVersion],
    ['messageId', envelope.messageId],
    ['source', envelope.source],
    ['target', envelope.target],
    ['timestamp', envelope.timestamp],
    ['nonce', envelope.nonce],
    ['correlationId', envelope.correlationId],
    ['type', envelope.type],
  ];
  if (envelope.ttl !== undefined) fields.push(['ttl', envelope.ttl]);
  fields.push(['payload', envelope.payload]);
  if (envelope.operation) fields.push(['operation', envelope.operation]);
  if (envelope.metadata && Object.keys(envelope.metadata).length > 0) {
    fields.push(['metadata', envelope.metadata]);
  }
  return `{${fields.map(([key, value]) => {
    const encoded = key === 'timestamp' || key === 'ttl'
      ? canonicalGoInt64(value as number)
      : canonicalGoValue(value);
    return `${canonicalGoValue(key)}:${encoded}`;
  }).join(',')}}`;
}
function bytesToHex(bytes: ArrayBuffer): string { return [...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join(''); }
function hexToBytes(hex: string): Uint8Array { if(!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('Invalid HMAC-SHA256 value'); const bytes=new Uint8Array(hex.length/2); for(let i=0;i<bytes.length;i+=1) bytes[i]=Number.parseInt(hex.slice(i*2,i*2+2),16); return bytes; }
async function importHmacKey(secret: Uint8Array): Promise<CryptoKey> { if(secret.byteLength<16) throw new Error('HMAC secret must contain at least 16 bytes'); return crypto.subtle.importKey('raw',secret,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']); }
export async function signEnvelope<T>(envelope: Omit<SoulMeshEnvelope<T>,'hmac'>, secret: Uint8Array): Promise<SoulMeshEnvelope<T>> { const key=await importHmacKey(secret); const signature=await crypto.subtle.sign('HMAC',key,encoder.encode(canonicalUnsignedEnvelope({...envelope,hmac:''}))); return {...envelope,hmac:bytesToHex(signature)}; }
export async function verifyEnvelope<T>(envelope:SoulMeshEnvelope<T>,secret:Uint8Array,options:EnvelopeValidationOptions={}):Promise<boolean>{if(envelope.version!==SOUL_MESH_VERSION)throw new Error('Unsupported SOUL Mesh envelope version');if(options.requireContractVersion&&envelope.contractVersion!==SOUL_MESH_CONTRACT_VERSION)throw new Error('Unsupported SOUL Mesh contract version');if(!MESSAGE_TYPES.includes(envelope.type))throw new Error(`Unsupported message type: ${envelope.type}`);if(!envelope.messageId||!envelope.nonce||!envelope.correlationId)throw new Error('Envelope identity fields are required');if(envelope.source===envelope.target&&envelope.target!=='BROADCAST')throw new Error('Envelope source and target cannot be identical');if(envelope.ttl!==undefined&&(!Number.isInteger(envelope.ttl)||envelope.ttl<0))throw new Error('Invalid envelope TTL');const nowMs=options.nowMs??Date.now();const maxClockSkewMs=options.maxClockSkewMs??30000;if(!Number.isFinite(envelope.timestamp)||Math.abs(nowMs-envelope.timestamp)>maxClockSkewMs)throw new Error('Envelope timestamp outside accepted clock skew');if(options.seenNonces?.has(envelope.nonce))throw new Error('Replay detected: nonce already observed');const key=await importHmacKey(secret);const valid=await crypto.subtle.verify('HMAC',key,hexToBytes(envelope.hmac),encoder.encode(canonicalUnsignedEnvelope(envelope)));if(!valid)throw new Error('Invalid SOUL Mesh HMAC');options.seenNonces?.add(envelope.nonce);return true;}
export function createEnvelope<T>(input:Omit<SoulMeshEnvelope<T>,'version'|'contractVersion'|'messageId'|'timestamp'|'nonce'|'hmac'>):Omit<SoulMeshEnvelope<T>,'hmac'>{return{...input,version:SOUL_MESH_VERSION,contractVersion:SOUL_MESH_CONTRACT_VERSION,messageId:crypto.randomUUID(),timestamp:Date.now(),nonce:crypto.randomUUID()};}
