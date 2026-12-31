/** Optional signed causal declaration for federated observations. Legacy observations
 * remain compatible but are NOT certified for distributed causal control. */
const TAG='soul_causal_chain_v1';
const DOMAIN='soul.causal-chain/1';
const TTL_MS=30000,MAX_HOPS=8,MAX_ROOTS=4096;
const own=new Set(['N01','N02','N03','N04','N05','N06','N07','SARA','CCRO','JEV']);
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fields=['schema','root_event_id','root_origin','issued_at_ms','path','hop','remaining_hops','parent_event_id'];
export type CausalChain={schema:'soul.causal-chain/1';root_event_id:string;root_origin:string;issued_at_ms:number;path:string[];hop:number;remaining_hops:number;parent_event_id:string|null};
const reject=(code:string,status=422)=>Object.assign(new Error(code),{status});
export function validateCausalObservation(data:Record<string,unknown>,eventId:string,origin:string,target:string,now=Date.now()):CausalChain|null{
 if(!Object.hasOwn(data,TAG))return null;
 const x=data[TAG];
 if(!obj(x)||Object.keys(x).length!==fields.length||!fields.every(k=>Object.hasOwn(x,k))||x.schema!==DOMAIN||
    !id(x.root_event_id)||typeof x.root_origin!=='string'||!own.has(x.root_origin)||!Number.isSafeInteger(x.issued_at_ms)||
    !Array.isArray(x.path)||x.path.length<1||x.path.length>MAX_HOPS||
    x.path.some(p=>typeof p!=='string'||!own.has(p))||x.path[0]!==x.root_origin||x.path.at(-1)!==origin||
    new Set(x.path).size!==x.path.length||!own.has(target))throw reject('CAUSAL_CHAIN_SHAPE');
 const hop=x.path.length-1;
 if(x.hop!==hop||x.remaining_hops!==MAX_HOPS-hop||hop>=MAX_HOPS)throw reject('CAUSAL_CHAIN_BUDGET');
 const issued=x.issued_at_ms as number;
 if(issued>now+1000||now-issued>=TTL_MS)throw reject('CAUSAL_CHAIN_EXPIRED');
 if(x.path.includes(target))throw reject('CAUSAL_CHAIN_REVISIT',409);
 if(hop===0?(x.parent_event_id!==null||x.root_event_id!==eventId):( !id(x.parent_event_id)||x.parent_event_id===eventId||x.root_event_id===eventId))throw reject('CAUSAL_CHAIN_PARENT');
 return structuredClone(x) as CausalChain;
}
/** Process-local owner-level root admission shared by origin receivers; not durable. */
export class OwnerCausalLedger{
 private seen=new Map<string,number>();
 admit(chain:CausalChain|null,now=Date.now()){
  if(!chain)return;
  for(const [k,until] of this.seen)if(now>=until)this.seen.delete(k);
  const k=JSON.stringify([chain.root_origin,chain.root_event_id]);
  if(this.seen.has(k))throw reject('CAUSAL_CHAIN_ROOT_DUPLICATE',409);
  if(this.seen.size>=MAX_ROOTS)throw reject('CAUSAL_CHAIN_CAPACITY',429);
  this.seen.set(k,chain.issued_at_ms+TTL_MS);
 }
}
export const n01CausalLedger=new OwnerCausalLedger();
/** Builds a derived context only from an already validated parent. Caller must
 * hold the actual owner receipt; this function alone is not authorization. */
export function deriveCausalObservation(parent:CausalChain,parentEventId:string,owner:string,nextTarget:string,now=Date.now()):CausalChain{
 if(!id(parentEventId)||!own.has(owner)||parent.path.includes(owner))throw reject('CAUSAL_CHAIN_PARENT');
 const path=[...parent.path,owner],hop=path.length-1;
 const next={...parent,path,hop,remaining_hops:MAX_HOPS-hop,parent_event_id:parentEventId};
 validateCausalObservation({[TAG]:next},'derived-draft-not-an-event-id',owner,nextTarget,now);
 return next;
}
