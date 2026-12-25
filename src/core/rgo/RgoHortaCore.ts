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

export function storeRgoStageInHortaCore(stage: RgoStagePayload): RgoHortaCoreWrite {
  if (!stage || !stage.finding_id || !stage.cycle_id || !stage.stage || !stage.output_hash) {
    throw new Error('RGO_HORTA_STAGE_REQUIRED');
  }
  const key = ['rgo', 'trinity', stage.finding_id, stage.cycle_id, stage.stage, stage.output_hash].join('.');
  const change = hortaCore.set(key, { ...stage });
  return { key, output_hash: stage.output_hash, sequence: change.sequence, change_timestamp: change.timestamp };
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
