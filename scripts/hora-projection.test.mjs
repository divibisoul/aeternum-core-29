import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HortaCore } from '../src/core/hortaCore.ts';

test('HORA real projection keeps scoped native HortaCore identity and history', async () => {
  const { queryHortaHoraProjection } = await import('../src/core/hora/HoraProjection.ts');
  const corpusFile=process.env.SOUL_HORA_PUBLIC_CORPUS;
  assert.ok(corpusFile, 'real recovered public-source corpus required');
  const corpus=JSON.parse(fs.readFileSync(corpusFile,'utf8'));
  const state=new HortaCore();
  const allowed=[];
  for(const source of corpus){
    const key='public-source:'+source.identity;
    state.set(key,source.text);
    allowed.push(key);
  }
  state.set('not-authorized:private','memory graph persistence relevance');
  const previous=state.getChangeLog().map(x=>({...x}));
  const receipt=queryHortaHoraProjection(state,{query:'memory graph persistence',allowedKeys:allowed,scopeId:'public-source-audit',limit:10});
  assert.equal(receipt.state,'EXECUTED_LOCAL_PROJECTION');
  assert.equal(receipt.durable,false);
  assert.equal(receipt.authority,'N01.HortaCore');
  assert.ok(receipt.hits.length>0);
  assert.ok(receipt.hits.every(x=>allowed.includes(x.key)&&x.sourceFingerprint.length===64&&x.sequence>0&&Number.isFinite(x.score)));
  assert.ok(receipt.hits.some(x=>x.key.includes('hora-graph-core')));
  assert.deepEqual(state.getChangeLog(),previous);
  assert.equal(state.get('not-authorized:private'),'memory graph persistence relevance');
  const exactPhraseCount=corpus.filter(x=>x.text.toLowerCase().includes('memory graph persistence')).length;
  console.log('HORA lexical projection:',receipt.hits.length,'ranked results; exact phrase count:',exactPhraseCount,'(not a performance benchmark)');
  console.log('HORA real recovered corpus:',receipt.hits.map(x=>x.key).join(', '));
});

test('HORA does not interpret deleted state or omitted evidence as memory', async () => {
  const { queryHortaHoraProjection } = await import('../src/core/hora/HoraProjection.ts');
  const state=new HortaCore();
  state.set('allowed','memory persistence');
  state.set('deleted','memory history');
  state.delete('deleted');
  const receipt=queryHortaHoraProjection(state,{query:'memory',allowedKeys:['allowed','deleted','never-recorded'],scopeId:'scope',limit:3});
  assert.equal(receipt.state,'EXECUTED_LOCAL_PROJECTION');
  assert.deepEqual(receipt.hits.map(x=>x.key),['allowed']);
  assert.ok(receipt.exclusions.some(x=>x.key==='deleted'&&x.reason==='NO_CURRENT_VALUE'));
  assert.ok(receipt.exclusions.some(x=>x.key==='never-recorded'&&x.reason==='NO_CURRENT_VALUE'));
  assert.equal(receipt.exclusions.find(x=>x.key==='deleted').lastObservedSequence,2);
  assert.equal(receipt.exclusions.find(x=>x.key==='never-recorded').lastObservedSequence,undefined);
  assert.equal(state.has('deleted'),false);
});

test('HORA never collapses distinct source identities with identical text', async () => {
  const { queryHortaHoraProjection } = await import('../src/core/hora/HoraProjection.ts');
  const state=new HortaCore(); state.set('origin-A','same memory graph');state.set('origin-B','same memory graph');
  const out=queryHortaHoraProjection(state,{query:'memory',allowedKeys:['origin-A','origin-B'],scopeId:'scope',limit:2});
  assert.equal(out.state,'EXECUTED_LOCAL_PROJECTION');
  assert.deepEqual(out.hits.map(x=>x.key).sort(),['origin-A','origin-B']);
  assert.notEqual(out.hits[0].sourceFingerprint,out.hits[1].sourceFingerprint);
});

test('HORA binds the receipt to scoped relation without changing source identity', async () => {
  const { queryHortaHoraProjection }=await import('../src/core/hora/HoraProjection.ts');
  const state=new HortaCore();state.set('k','graph memory');
  const a=queryHortaHoraProjection(state,{query:'graph',allowedKeys:['k'],scopeId:'scope-a',limit:1});
  const b=queryHortaHoraProjection(state,{query:'graph',allowedKeys:['k'],scopeId:'scope-b',limit:1});
  assert.equal(a.hits[0].sourceFingerprint,b.hits[0].sourceFingerprint);
  assert.equal(a.sourceSnapshotHash,b.sourceSnapshotHash);
  assert.equal(typeof a.relationFingerprint,'string');
  assert.notEqual(a.relationFingerprint,b.relationFingerprint);
});

test('HORA preserves an existing source whose changelog fell outside the 2000-entry window', async () => {
  const { queryHortaHoraProjection }=await import('../src/core/hora/HoraProjection.ts');
  const state=new HortaCore();state.set('old','memory evidence');
  for(let i=0;i<2001;i++)state.set('other','entry '+i);
  const out=queryHortaHoraProjection(state,{query:'memory',allowedKeys:['old'],scopeId:'scope',limit:1});
  assert.equal(out.state,'BLOCKED'); assert.equal(out.reason,'NO_ELIGIBLE_RECORDS');
  assert.deepEqual(out.exclusions,[{key:'old',reason:'NO_PROVENANCE_IN_WINDOW'}]);
  assert.equal(state.get('old'),'memory evidence');assert.equal(state.has('old'),true);
});

test('HORA rejects an unverified executable before running it', async () => {
  const { queryHortaHoraProjection }=await import('../src/core/hora/HoraProjection.ts');
  const state=new HortaCore();state.set('allowed','memory evidence');
  const original=process.env.N01_HORA_BINARY_SHA256;
  try{
    process.env.N01_HORA_BINARY_SHA256='0'.repeat(64);
    const out=queryHortaHoraProjection(state,{query:'memory',allowedKeys:['allowed'],scopeId:'scope',limit:1});
    assert.equal(out.state,'BLOCKED');assert.equal(out.reason,'HORA_BINARY_DIGEST_MISMATCH');assert.deepEqual(out.hits,[]);
  }finally{if(original===undefined)delete process.env.N01_HORA_BINARY_SHA256;else process.env.N01_HORA_BINARY_SHA256=original;}
});

test('HORA retroalimentação: new state is retrievable while the old native version remains in history', async () => {
  const { queryHortaHoraProjection }=await import('../src/core/hora/HoraProjection.ts');
  const state=new HortaCore();
  state.set('source','historical memory');
  const a=queryHortaHoraProjection(state,{query:'historical',allowedKeys:['source'],scopeId:'scope',limit:1});
  state.set('source','expanded genealogy relationship');
  const b=queryHortaHoraProjection(state,{query:'genealogy',allowedKeys:['source'],scopeId:'scope',limit:1});
  assert.equal(a.hits[0].key,b.hits[0].key);
  assert.notEqual(a.hits[0].sourceFingerprint,b.hits[0].sourceFingerprint);
  assert.equal(b.hits[0].sequence,a.hits[0].sequence+1);
  assert.equal(state.getChangeLog()[0].newValue,'historical memory');
  assert.equal(state.getChangeLog()[1].oldValue,'historical memory');
  assert.equal(state.get('source'),'expanded genealogy relationship');
  assert.equal(a.hits[0].sequence,1);
});

test('HORA indexes explicitly selected fields from HortaCore continuity objects without leaking other fields', async()=>{
  const {queryHortaHoraProjection}=await import('../src/core/hora/HoraProjection.ts');
  const state=new HortaCore();
  state.set('continuity.fusion.processor.N01-mesh-agent',{
    effectiveState:'DEGRADED',commissioning:'OPERATIONAL',lastError:'secret-sentinel',
    context:{description:'memory continuity unavailable',private:'secret-sentinel'}
  });
  const key='continuity.fusion.processor.N01-mesh-agent';
  const selection={ [key]: ['effectiveState','context.description'] };
  const r=queryHortaHoraProjection(state,{query:'memory continuity',allowedKeys:[key],fieldSelectors:selection,scopeId:'ops',limit:1});
  assert.equal(r.state,'EXECUTED_LOCAL_PROJECTION');assert.equal(r.hits[0].key,key);
  assert.equal(r.hits[0].projectionMode,'OBSERVED_CURRENT_SELECTED_FIELDS');
  assert.deepEqual(r.hits[0].fields,['context.description','effectiveState']);
  const denied=queryHortaHoraProjection(state,{query:'secret-sentinel',allowedKeys:[key],fieldSelectors:selection,scopeId:'ops',limit:1});
  assert.deepEqual(denied.hits,[]);
  assert.equal(state.get(key).lastError,'secret-sentinel');
});

test('HORA does not invoke accessors while selecting a structured source field', async()=>{
  const {queryHortaHoraProjection}=await import('../src/core/hora/HoraProjection.ts');
  const state=new HortaCore();let calls=0;
  const value={status:'memory'};
  Object.defineProperty(value,'danger',{enumerable:true,get(){calls++;return 'private';}});
  state.set('record',value);
  const r=queryHortaHoraProjection(state,{query:'private',allowedKeys:['record'],fieldSelectors:{record:['danger']},scopeId:'scope',limit:1});
  assert.equal(r.state,'BLOCKED');assert.equal(calls,0);
  assert.equal(r.exclusions[0].reason,'NON_ELIGIBLE_OR_UNMATCHED_VALUE');
});

test('HORA executed contract carries the prior FPLR and authority identity', async()=>{
  const {HORA_PROJECTION_CONTRACT,HORA_SOURCE_REVISION}=await import('../src/core/hora/HoraProjection.ts');
  const contract=JSON.parse(fs.readFileSync(new URL('../config/hora-projection-contract.v1.json',import.meta.url),'utf8'));
  assert.equal(contract.contract_id,HORA_PROJECTION_CONTRACT);
  assert.equal(contract.source.revision,HORA_SOURCE_REVISION);
  assert.equal(contract.native_authorities.memory_and_state,'N01.HortaCore');
  assert.equal(contract.native_authorities.authority_transfer,false);
  assert.equal(contract.genealogy.retrospective_rule,'JACÓ-RETRO-01');
  for(const key of ['foundation_refs','principle_refs','law_refs','rule_refs']) assert.ok(contract.genealogy[key].length>0);
});
