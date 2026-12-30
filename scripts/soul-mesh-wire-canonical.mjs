/** Shared wire canonicalization; preserves peer dialects. Source: N02/N03/N04/N05/N06/N07 authentic contracts. */
export function nativeCanonical(m,nonce) {
  return JSON.stringify({protocol:m.protocol,contractVersion:m.contractVersion,id:m.id,correlationId:m.correlationId,
    source:m.source,target:m.target,kind:m.kind,capability:m.capability??'',payload:m.payload,timestamp:m.timestamp,
    transport:m.transport??m.meta?.transport??null,meta:m.meta??null,nonce});
}
function goValue(v) {
  if(v==null)return 'null';
  if(typeof v==='string')return JSON.stringify(v).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  if(typeof v==='number'){if(!Number.isFinite(v))throw new Error('MESH_NONFINITE');return JSON.stringify(v);}
  if(typeof v==='boolean')return JSON.stringify(v);
  if(Array.isArray(v))return '['+v.map(goValue).join(',')+']';
  if(typeof v==='object'){const record=v;return '{'+Object.keys(record).sort((a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b))).map(k=>goValue(k)+':'+goValue(record[k])).join(',')+'}';}
  throw new Error('MESH_UNSUPPORTED_WIRE_VALUE');
}
function goStruct(fields) {
  return '{'+fields.map(([k,v])=>goValue(k)+':'+goValue(v)).join(',')+'}';
}
export function goRequest(m,nonce) {
  return goStruct([['protocol',m.protocol],['contractVersion',m.contractVersion],['id',m.id],['correlationId',m.correlationId],
    ['source',m.source],['target',m.target],['kind',m.kind],['capability',m.capability??''],['payload',m.payload],
    ['timestamp',m.timestamp],['transport',m.transport??m.meta?.transport??null],['meta',m.meta??null],['nonce',nonce]]);
}
export function legacyResponse(m,nonce,go) {
  const fields=[['version','1.0'],['contractVersion',m.contractVersion],['messageId',m.id],
    ['source',m.source],['target',m.target],['timestamp',m.timestamp],['nonce',nonce],['correlationId',m.correlationId],
    ['type',m.kind==='error'?'ERROR':'TASK_RESULT'],['payload',{capability:m.capability??'',payload:m.payload??{}}]];
  return go?goStruct(fields):JSON.stringify(Object.fromEntries(fields));
}
