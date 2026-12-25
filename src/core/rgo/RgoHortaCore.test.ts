import test from 'node:test';
import assert from 'node:assert/strict';
import { hortaCore } from '../hortaCore';
import { createRgoHortaCoreReceipt, storeRgoStageInHortaCore } from './RgoHortaCore';

test('RGO stage is stored in the existing process-local HortaCore with immutable key material', () => {
  const result = storeRgoStageInHortaCore({
    stage: 'ARA', scale: 'MICRO', finding_id: 'f1', cycle_id: 'c1',
    parent_stage: 'RGO', parent_hash: 'sha256:p', input_hash: 'sha256:p',
    output_hash: 'sha256:o', status: 'EXECUTED', data: { finding: 'x' },
    sequence_index: 1, correlation_id: 'corr-1', trace_id: 'trace-1',
    source: 'N03', identity: 'agent-1', eru_snapshot_hash: 'sha256:eru', evidence_chain_hash: 'sha256:chain',
  });
  const stored = hortaCore.get(result.key) as Record<string, unknown> | undefined;
  assert.equal(result.output_hash, 'sha256:o');
  assert.equal(stored?.output_hash, 'sha256:o');
  assert.equal(stored?.finding_id, 'f1');
  assert.equal(stored?.correlation_id, 'corr-1');
  assert.equal(stored?.trace_id, 'trace-1');
  assert.equal(stored?.source, 'N03');
  assert.equal(stored?.identity, 'agent-1');
  assert.equal(result.sequence, 1);
});

test('RGO HortaCore receipt never claims durable persistence', () => {
  const receipt = createRgoHortaCoreReceipt({
    key: 'rgo.trinity.f1.c1.ARA.sha256:o',
    output_hash: 'sha256:o',
    sequence: 7,
    change_timestamp: 100,
  }, 200);
  assert.equal(receipt.persisted, false);
  assert.equal(receipt.durable, false);
  assert.equal(receipt.storedInMemory, true);
  assert.equal(receipt.storage_scope, 'PROCESS_LOCAL');
  assert.equal(receipt.storage_authority, 'N01.HortaCore');
  assert.equal(receipt.sequence, 7);
  assert.equal(receipt.change_timestamp, 100);
  assert.equal(receipt.timestamp, 200);
});
