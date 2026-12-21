import assert from 'node:assert/strict';
import test from 'node:test';
import { signEnvelope, verifyEnvelope, type SoulMeshEnvelope } from './SoulMeshEnvelope.ts';

const secret = new TextEncoder().encode('01234567890123456789012345678901');

test('N01 HMAC matches the N07 Go encoding/json golden vector', async () => {
  const unsigned: Omit<SoulMeshEnvelope, 'hmac'> = {
    version: '1.0',
    contractVersion: '1.1.0',
    messageId: 'vector-1',
    source: 'N01',
    target: 'N07',
    timestamp: 1790000000000,
    nonce: 'vector-nonce',
    correlationId: 'vector-correlation',
    type: 'TASK',
    ttl: 7,
    payload: {
      z: '<tag>&',
      a: { '10': 'ten', '2': 'two', line: '\u2028' },
      floatLarge: 1e6,
      floatSmall: 1e-6,
      floatNegative: -1e-5,
    },
    operation: 'mesh.execute@1.0.0',
    metadata: { traceparent: '00-vector' },
  };
  const signed = await signEnvelope(unsigned, secret);
  assert.equal(signed.hmac, '50cfe370a6f19d03bcd70d06d85b7d6a1efeb9dac692f07075c851e80237fb41');
  assert.equal(await verifyEnvelope(signed, secret, {
    nowMs: unsigned.timestamp,
    requireContractVersion: true,
  }), true);
});

test('N01 Go-compatible canonicalization preserves omitted Go fields and rejects tampering', async () => {
  const unsigned: Omit<SoulMeshEnvelope, 'hmac'> = {
    version: '1.0',
    contractVersion: '1.1.0',
    messageId: 'vector-omitted',
    source: 'N01',
    target: 'N07',
    timestamp: 1790000000000,
    nonce: 'vector-omitted-nonce',
    correlationId: 'vector-omitted-correlation',
    type: 'PING',
    payload: { ok: true },
    operation: '',
    metadata: {},
  };
  const signed = await signEnvelope(unsigned, secret);
  assert.equal(await verifyEnvelope(signed, secret, { nowMs: unsigned.timestamp }), true);
  await assert.rejects(
    verifyEnvelope({ ...signed, metadata: { traceparent: 'tampered' } }, secret, { nowMs: unsigned.timestamp }),
    /Invalid SOUL Mesh HMAC/,
  );
});
