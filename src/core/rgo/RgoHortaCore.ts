import { hortaCore } from '../hortaCore';

export interface RgoStagePayload {
  stage: string;
  scale: string;
  finding_id: string;
  cycle_id: string;
  parent_stage: string | null;
  parent_hash: string;
  input_hash: string;
  output_hash: string;
  status: string;
  data: Record<string, unknown>;
  sequence_index?: number;
  correlation_id?: string;
  trace_id?: string;
  source?: string;
  identity?: string;
  eru_snapshot_hash?: string;
  evidence_chain_hash?: string;
}

export interface RgoHortaCoreWrite {
  key: string;
  output_hash: string;
  sequence: number;
  change_timestamp: number;
}

// The RGO boundary receives JSON, not arbitrary JavaScript graphs. Snapshot
// before storing and freeze only this adapter's retained data, not other Horta
// consumers. Sorted keys make replay comparison independent of object key order.
function immutableWireSnapshot(input: unknown): unknown {
  let visited = 0;
  function visit(value: unknown, depth: number): unknown {
    if (++visited > 100000 || depth > 64) throw new Error('RGO_HORTA_JSON_BOUND');
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (Array.isArray(value)) {
      if (Object.keys(value).length !== value.length ||
          Object.keys(value).some((key, index) => key !== String(index))) throw new Error('RGO_HORTA_JSON_INVALID');
      return Object.freeze(value.map(item => visit(item, depth + 1)));
    }
    if (value !== null && typeof value === 'object' &&
        (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
      const entries = Object.keys(value).sort().map(key => {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (!descriptor || !('value' in descriptor)) throw new Error('RGO_HORTA_JSON_INVALID');
        return [key, visit(descriptor.value, depth + 1)] as const;
      });
      return Object.freeze(Object.fromEntries(entries));
    }
    throw new Error('RGO_HORTA_JSON_INVALID');
  }
  return visit(input, 0);
}

function isFrozenWireSnapshot(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return true;
  return Object.isFrozen(value) && Object.values(value).every(isFrozenWireSnapshot);
}

export function storeRgoStageInHortaCore(stage: RgoStagePayload): RgoHortaCoreWrite {
  if (!stage || !stage.finding_id || !stage.cycle_id || !stage.stage || !stage.output_hash) {
    throw new Error('RGO_HORTA_STAGE_REQUIRED');
  }
  // A reported output_hash is identity material, not a proof that the producer
  // hash was recomputed here. Preserve its exact existing key format.
  const snapshot = immutableWireSnapshot(stage) as RgoStagePayload;
  const key = ['rgo', 'trinity', snapshot.finding_id, snapshot.cycle_id, snapshot.stage, snapshot.output_hash].join('.');
  if (hortaCore.has(key)) {
    const retained = hortaCore.get(key);
    if (JSON.stringify(immutableWireSnapshot(retained)) !== JSON.stringify(snapshot)) {
      throw new Error('RGO_HORTA_IDENTITY_CONFLICT');
    }
    // The generic store has a finite journal. Absence/ambiguity of a receipt
    // is not evidence of non-execution, nor permission to overwrite history.
    const entries = hortaCore.getChangeLog().filter(change => change.key === key);
    if (!isFrozenWireSnapshot(retained) || entries.length !== 1 || entries[0].newValue !== retained ||
        !Number.isSafeInteger(entries[0].sequence) || entries[0].sequence <= 0 ||
        !Number.isFinite(entries[0].timestamp)) {
      throw new Error('RGO_HORTA_RECEIPT_UNCONFIRMED');
    }
    return { key, output_hash: snapshot.output_hash, sequence: entries[0].sequence, change_timestamp: entries[0].timestamp };
  }
  const change = hortaCore.set(key, snapshot);
  if (hortaCore.get(key) !== snapshot || change.key !== key || change.newValue !== snapshot ||
      !Number.isSafeInteger(change.sequence) || change.sequence <= 0 || !Number.isFinite(change.timestamp)) {
    throw new Error('RGO_HORTA_RECEIPT_UNCONFIRMED');
  }
  return { key, output_hash: snapshot.output_hash, sequence: change.sequence, change_timestamp: change.timestamp };
}

export function createRgoHortaCoreReceipt(stored: RgoHortaCoreWrite, responseTimestamp = Date.now()) {
  return {
    ...stored,
    persisted: false,
    durable: false,
    storedInMemory: true,
    storage_scope: 'PROCESS_LOCAL' as const,
    storage_authority: 'N01.HortaCore' as const,
    timestamp: responseTimestamp,
  };
}
