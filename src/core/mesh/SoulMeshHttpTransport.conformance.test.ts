import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { canonicalN07Request, verifyN07LegacyResponse } from './SoulMeshHttpTransport.ts';
import type { SoulMeshMessage } from './SoulMeshProtocol.ts';

test('N01 modern request HMAC matches the N07 Go canonicalWire golden vector', () => {
  const secret = '01234567890123456789012345678901';
  const nonce = 'modern-vector-nonce';
  const message: SoulMeshMessage = {
    protocol: 'soul-mesh/1',
    contractVersion: '1.1.0',
    id: 'modern-vector-1',
    correlationId: 'modern-correlation',
    source: 'N01',
    target: 'N07',
    kind: 'request',
    capability: 'mesh.ping',
    payload: {
      z: '<tag>&',
      a: { '10': 'ten', '2': 'two', line: '\u2028' },
      floatLarge: 1e6,
      floatSmall: 1e-6,
      floatNegative: -1e-5,
    },
    timestamp: 1790000000000,
    meta: { runtime: 'n01', transport: 'HTTP', encoding: 'json', version: '1.1.0', nonce },
  };
  const signature = createHmac('sha256', secret).update(canonicalN07Request(message, nonce), 'utf8').digest('hex');
  assert.equal(signature, 'b7ec3645a6ebd0304145e337c26f9ad1dcac9ebd544e535838b66d4ce75654c2');
});

test('N01 verifies the N07 Go-signed legacy response golden vector', () => {
  const secret = '01234567890123456789012345678901';
  const request: SoulMeshMessage = {
    protocol: 'soul-mesh/1',
    contractVersion: '1.1.0',
    id: 'request-vector',
    correlationId: 'modern-correlation',
    source: 'N01',
    target: 'N07',
    kind: 'request',
    capability: 'mesh.ping',
    payload: {},
    timestamp: 1790000000000,
  };
  const nonce = 'legacy-vector-nonce';
  const response: SoulMeshMessage & { nonce: string; hmac: string } = {
    protocol: 'soul-mesh/1',
    contractVersion: '1.1.0',
    id: 'legacy-vector-response',
    correlationId: 'modern-correlation',
    source: 'N07',
    target: 'N01',
    kind: 'response',
    capability: 'mesh.ping',
    payload: {
      z: '<tag>&',
      a: { '10': 'ten', '2': 'two', line: '\\u2028' },
      floatLarge: 1e6,
      floatSmall: 1e-6,
      floatNegative: -1e-5,
    },
    timestamp: 1790000000000,
    nonce,
    hmac: 'fe32fed7613fbb6a2b14257d86e2d393c436c1e60e1397de94ffab45483db46f',
  };
  assert.equal(verifyN07LegacyResponse(request, response, secret, nonce, response.hmac, 1790000000000), true);
  assert.equal(verifyN07LegacyResponse(request, { ...response, payload: { ok: false } }, secret, nonce, response.hmac, 1790000000000), false);
});
