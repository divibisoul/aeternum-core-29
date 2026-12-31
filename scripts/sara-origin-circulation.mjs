/** Authenticated Mesh entry selects physical source before this bounded relay.
 * SARA/CCRO keys remain only at actual origin and owner; gateway never signs owner receipts. */
export const SARA_ORIGIN_CIRCULATION='sara.origin.circulation@1.0.0';
const caps=new Set(['soul.event.deliver@1.0.0','soul.vagus.regulate@1.0.0']);
export async function relayOriginCirculation(message,{base=process.env.SARA_SERVICE_URL||process.env.SARA_BASE_URL,token=process.env.SARA_SERVICE_TOKEN||process.env.SARA_API_TOKEN,fetcher=fetch,observeAttestation}={}){
 const p=message?.payload,packet=p?.packet,corr=message?.correlationId;
 const logical=packet?.origin,mediator={SARA:'N01',CCRO:'N01',JEV:'N07'};
 const validSource=Object.hasOwn(mediator,logical)?process.env.SOUL_ORIGIN_CIRCULATION_V3_ENABLED==='true'&&message.source===mediator[logical]:/^N0[2-7]$/.test(message.source)&&packet?.origin===message.source;
 if(message?.target!=='N01'||message.kind!=='request'||message.capability!==SARA_ORIGIN_CIRCULATION||!validSource||typeof corr!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(corr)||typeof p!=='object'||Object.keys(p).length!==2||!caps.has(p.capability)||!packet||Object.keys(packet).length!==4||!['CCRO','SARA'].includes(packet.target)||typeof packet.body_b64!=='string'||packet.body_b64.length>10924||typeof packet.originProof!=='string'||!/^[a-f0-9]{64}$/.test(packet.originProof))throw Error('CIRCULATION_IDENTITY');
 let u;try{u=new URL(base)}catch{throw Error('CIRCULATION_ROUTE')}
 if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||!token)throw Error('CIRCULATION_ROUTE');
 const body=JSON.stringify({source:logical,gateway:'N01',capability:p.capability,correlation_id:corr,payload:packet});
 const response=await fetcher(u.origin+'/v1/circulation/v3',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,'X-Correlation-ID':corr},body,redirect:'error',signal:AbortSignal.timeout(6000)});
 if(response.headers.get('X-Correlation-ID')!==corr)throw Error('CIRCULATION_CORRELATION');
 if(!response.ok){const e=Object.assign(Error('CIRCULATION_OWNER_REJECTED'),{status:response.status});throw e}
 const reader=response.body.getReader();let size=0;const chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16384)throw Error('CIRCULATION_RECEIPT_BOUND');chunks.push(value)}}finally{await reader.cancel()}
 const responseBytes=Buffer.concat(chunks);
 const r=JSON.parse(responseBytes.toString('utf8'));
 if(!r||Object.keys(r).length!==2||typeof r.receipt_b64!=='string'||r.receipt_b64.length>10924||typeof r.consumerProof!=='string'||!/^[a-f0-9]{64}$/.test(r.consumerProof))throw Error('CIRCULATION_RECEIPT_INVALID');
 if(typeof observeAttestation==='function'){try{observeAttestation({message,requestBytes:Buffer.from(body),responseBytes,headers:response.headers});}catch{/* A reference failure cannot invalidate the original receipt. */}}
 return r;
}
