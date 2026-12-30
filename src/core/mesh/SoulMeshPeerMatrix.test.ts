import assert from 'node:assert/strict';
import test from 'node:test';
import { R1_PEER_ROUTES, SOUL_MESH_PEERS, SOUL_MESH_DIRECTIONAL_CHANNEL_COUNT, SOUL_MESH_ENDPOINT_DIRECTION_COUNT, describeSoulMeshTopology } from './SoulMeshPeerMatrix';
// Historical R1 assertion: 5 IN + 5 OUT = 10 for six nuclei. Preserve its genealogy,
// but the current seven-nucleus contract explicitly includes N07.
test('seven canonical nuclei produce six in and six out endpoints per nucleus', () => {
  assert.deepEqual(SOUL_MESH_PEERS,['N02','N03','N04','N05','N06','N07']);
  assert.equal(R1_PEER_ROUTES.length,12);
  assert.equal(R1_PEER_ROUTES.filter(r=>r.direction==='in').length,6);
  assert.equal(R1_PEER_ROUTES.filter(r=>r.direction==='out').length,6);
  assert.ok(R1_PEER_ROUTES.every(r=>r.enabled));
});
test('distinguish directed links from endpoint direction labels without claiming runtime connection',()=>{
  const topology=describeSoulMeshTopology();
  assert.equal(SOUL_MESH_DIRECTIONAL_CHANNEL_COUNT,42);
  assert.equal(SOUL_MESH_ENDPOINT_DIRECTION_COUNT,84);
  assert.equal(topology.directedLinks,42);
  assert.equal(topology.endpoints,84);
  assert.equal(topology.evidence,'STRUCTURAL_CONTRACT_ONLY');
});
