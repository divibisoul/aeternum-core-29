/** Canonical Soul Mesh wire contract. Provider/framework neutral and shared by all seven nuclei. */
export const SOUL_MESH_PROTOCOL = 'soul-mesh/1' as const;
export const SOUL_MESH_CONTRACT_VERSION = '1.1.0' as const;
export const SOUL_NUCLEI = ['N01', 'N02', 'N03', 'N04', 'N05', 'N06', 'N07'] as const;
export type SoulNucleus = typeof SOUL_NUCLEI[number];
export type SoulMeshKind = 'request' | 'response' | 'event' | 'error';
export type SoulMeshTransportKind = 'IN_PROCESS' | 'WEBVIEW_BRIDGE' | 'LOOPBACK_HTTP' | 'HTTP' | 'REALTIME';
export interface SoulMeshMeta { runtime?: string; transport?: SoulMeshTransportKind; encoding?: string; version?: string; nonce?: string; traceId?: string; }
export interface SoulMeshMessage<T = unknown> { protocol: typeof SOUL_MESH_PROTOCOL; contractVersion: typeof SOUL_MESH_CONTRACT_VERSION; id: string; correlationId: string; source: SoulNucleus; target: SoulNucleus; kind: SoulMeshKind; capability?: string; payload: T; timestamp: number; transport?: SoulMeshTransportKind; meta?: SoulMeshMeta; }
export interface SoulMeshTransport { send(message: SoulMeshMessage): Promise<void>; onMessage(handler: (message: SoulMeshMessage) => void | Promise<void>): () => void; }
export function isSoulNucleus(value: unknown): value is SoulNucleus { return typeof value === 'string' && (SOUL_NUCLEI as readonly string[]).includes(value); }
export function createSoulMeshMessage<T>(input: Omit<SoulMeshMessage<T>, 'protocol' | 'contractVersion' | 'id' | 'timestamp'>): SoulMeshMessage<T> { const id = crypto.randomUUID(); return { protocol: SOUL_MESH_PROTOCOL, contractVersion: SOUL_MESH_CONTRACT_VERSION, id, timestamp: Date.now(), correlationId: input.correlationId || id, ...input }; }
export function isSoulMeshMessage(value: unknown): value is SoulMeshMessage { if (!value || typeof value !== 'object') return false; const m = value as Record<string, unknown>; return m.protocol === SOUL_MESH_PROTOCOL && m.contractVersion === SOUL_MESH_CONTRACT_VERSION && typeof m.id === 'string' && m.id.length > 0 && typeof m.correlationId === 'string' && m.correlationId.length > 0 && isSoulNucleus(m.source) && isSoulNucleus(m.target) && m.source !== m.target && ['request','response','event','error'].includes(m.kind as string) && (m.kind !== 'request' || (typeof m.capability === 'string' && m.capability.trim().length > 0)) && typeof m.timestamp === 'number' && Number.isFinite(m.timestamp); }

/** Only known read-only observations are replay-safe across uncertain transports.
 * Mutation and unknown capabilities fail closed. A pre-dispatch failure is different.
 */
const READ_ONLY_MESH_CAPABILITIES = new Set([
  'mesh.ping','mesh.handshake','mesh.health','mesh.describe','mesh.discovery','mesh.capabilities',
  'mesh.resident.describe@1.0.0','capability.list','sara.health','sara.capabilities','sara.state','sara.trace',
]);
export function isReadOnlyMeshRequest(message: SoulMeshMessage): boolean {
  return message.kind==='request' && typeof message.capability==='string' && READ_ONLY_MESH_CAPABILITIES.has(message.capability);
}
export class SoulMeshNotDispatchedError extends Error {
  constructor(message:string){super(message);this.name='SoulMeshNotDispatchedError';}
}

/** MESH structural genealogy; executable mechanisms retain their native authority. */
export const MESH_RELATIONAL_GENEALOGY = [
 {foundation:'F-MESH-01',foundationDefinition:'Each nucleus has identity and a native authority; relation is distinct from its endpoints.',
  principle:'P-MESH-01',principleDefinition:'Compose reciprocal directed links without conflating topology with live circulation.',
  law:'L-MESH-01',lawDefinition:'For n distinct nuclei there are n(n-1) directed edges and twice that number of endpoint direction labels.',
  rule:'R-MESH-01',ruleDefinition:'Derive counts from canonical nuclei; label structural evidence separately.',mechanism:'describeSoulMeshTopology / gateway fusion snapshot'},
 {foundation:'F-MESH-02',foundationDefinition:'A response is meaningful only in the relationship that generated the request.',
  principle:'P-MESH-02',principleDefinition:'Authenticate and correlate source, target, capability, contract and time before observation.',
  law:'L-MESH-02',lawDefinition:'Wrong route, capability, timestamp or correlation cannot complete the expected request.',
  rule:'R-MESH-02',ruleDefinition:'Reject unrelated deliveries before passing to the observer or caller.',mechanism:'strictPeer / SoulMeshRouter pending identity / HortaCoreMeshBridge'},
 {foundation:'F-MESH-03',foundationDefinition:'An observed operation identity retains history across repeated deliveries.',
  principle:'P-MESH-03',principleDefinition:'Preserve one effect for each admitted identity while exposing replay ambiguity.',
  law:'L-MESH-03',lawDefinition:'Within the bounded process-local admission window a duplicate does not execute again.',
  rule:'R-MESH-03',ruleDefinition:'Register admission before handler; protect active entries; reject duplicate or capacity overflow without state mutation.',
  mechanism:'SoulMeshRouter observedRequests / replay window'},
 {foundation:'F-MESH-04',foundationDefinition:'A relation has finite resources and its outcome may be unconfirmed.',
  principle:'P-MESH-04',principleDefinition:'Release pressure once and recover without silently repeating uncertain effects.',
  law:'L-MESH-04',lawDefinition:'Only proven pre-dispatch failure or explicitly read-only operation allows fallback; completion claims need evidence.',
  rule:'R-MESH-04',ruleDefinition:'Bound transmission, settle once, refuse ambiguous replay, preserve Horta rejection.',
  mechanism:'SoulMeshRouter / SoulMeshHttpTransport / SoulMeshMultiplexTransport'},
] as const;
