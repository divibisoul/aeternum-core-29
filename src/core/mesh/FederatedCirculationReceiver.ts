import {createHash,createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
import {makeN01SandhiObservation,type SandhiPublisher} from './N01SandhiObservation';
import {EventBus} from '../EventBus';
import {validateCausalObservation,n01CausalLedger,type CausalChain} from './FederatedCausalChain';
import {FederatedObservationAdmission} from '../neural/VagusNerve';
export const EVENT='soul.event.deliver@1.0.0';
export const CONTROL='soul.vagus.regulate@1.0.0';
const OWNER='N01';
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(s);
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const nativeOrigin=(v:string)=>/^N0[1-7]$/.test(v)&&v!==OWNER;
const mediators:Record<string,string>={SARA:'N01',CCRO:'N01',JEV:'N07'};
const origins=[...Array.from({length:7},(_,i)=>'N0'+(i+1)),...Object.keys(mediators)];
const allowedOrigin=(v:string)=>nativeOrigin(v)||(Object.hasOwn(mediators,v)&&process.env.SOUL_ORIGIN_CIRCULATION_V3_ENABLED==='true');
// Mesh ingress authenticates the physical source. Logical authority requires an exact mediator plus its own end-to-end proof below.
const originOf=(m:{source:string;payload:unknown}):string=>{
 const claimed=record(m.payload)?m.payload.origin:undefined;
 if(typeof claimed==='string'&&Object.hasOwn(mediators,claimed)){
  if(!allowedOrigin(claimed)||m.source!==mediators[claimed])throw err('CIRCULATION_IDENTITY');
  return claimed;
 }
 if(!nativeOrigin(m.source))throw err('CIRCULATION_IDENTITY');
 return m.source;
};
const v3=(key:string,part:string,origin:string,target:string,cap:string,corr:string,body:string)=>createHmac('sha256',key).update('soul.circulation/3'+part+'\n'+origin+'\n'+target+'\n'+cap+'\n'+corr+'\n'+body).digest('hex');
const equal=(a:string,b:unknown)=>typeof b==='string'&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
const err=(code:string,status=422)=>Object.assign(new Error(code),{status});
type Inbound={source:string;target:string;kind:string;capability?:string;correlationId:string;timestamp:number;payload:unknown};
type Delivery={payload:Record<string,unknown>;correlationId:string;admissionToken:string};
type Receipt=Record<string,unknown>&{state:string};
export class N01CirculationReceiver {
 private readonly seen=new Map<string,number>();
 private readonly receipts=new Map<string,Receipt>();
 private readonly admitted=new Map<string,{token:string;correlation:string}>();
 private readonly history:Receipt[]=[];
 private readonly offEvent:()=>void;
 private readonly gate:FederatedObservationAdmission;private inflight=0;
 constructor(private readonly target:string,private readonly key:string,private readonly clock=Date.now,private readonly origin="N02",private readonly sandhiPublisher?:SandhiPublisher){
   if(target!==OWNER||!allowedOrigin(origin)||Buffer.byteLength(key)<32)throw err('CIRCULATION_CONFIG_INVALID',503);
   this.gate=new FederatedObservationAdmission(clock);
   this.offEvent=EventBus.on('soul.federated.event.received',message=>this.consume(message));
 }
 private consume(message:Delivery){
   const p=message.payload;const allowed=this.admitted.get(String(p.eventId));if(!allowed||allowed.token!==message.admissionToken||allowed.correlation!==message.correlationId)return;
   const receipt={state:'CONSUMED',consumer:this.target,eventId:p.eventId,correlationId:message.correlationId,scope:'PROCESS_LOCAL_OBSERVATION_SUBSCRIBER',dataSha256:digest(p.data)};
   this.history.push(structuredClone(receipt));if(this.history.length>100)this.history.shift();
   this.receipts.set(String(p.eventId),receipt);
 }
 private regulate(message:Delivery){
   const p=message.payload;const allowed=this.admitted.get(String(p.commandId));if(!allowed||allowed.token!==message.admissionToken||allowed.correlation!==message.correlationId)return;const effect=this.gate.calm(Number(p.processingRateFactor));
   const r={...effect,target:this.target,commandId:p.commandId,causationId:message.correlationId,effect:'OBSERVATION_ADMISSION_LIMIT',ttlSeconds:10,scope:'PROCESS_LOCAL_FEDERATED_OBSERVATION_ADMISSION_ONLY'};
   this.history.push(structuredClone(r));if(this.history.length>100)this.history.shift();this.receipts.set(String(p.commandId),r);
 }
 async receive(m:Inbound):Promise<Record<string,unknown>>{
   if(originOf(m)!==this.origin||m.target!==this.target||m.kind!=='request'||!(m.capability===EVENT||m.capability===CONTROL)||!id(m.correlationId)||!Number.isFinite(m.timestamp)||Math.abs(Date.now()-m.timestamp)>30000||!record(m.payload))throw err('CIRCULATION_IDENTITY');
   let p:Record<string,unknown>;
      const outer=m.payload;
      if(!exact(outer,['origin','target','body_b64','originProof'])||outer.origin!==this.origin||outer.target!==this.target)throw err('CIRCULATION_IDENTITY');
      const body=outer.body_b64;
      if(typeof body!=='string'||body.length>10924||!equal(v3(this.key,'',this.origin,this.target,m.capability,m.correlationId,body),outer.originProof))throw err('CIRCULATION_AUTH_REQUIRED',403);
      const bytes=Buffer.from(body,'base64');
      if(bytes.length>8192||bytes.toString('base64')!==body)throw err('CIRCULATION_PAYLOAD_BOUND',413);
      try{const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!record(value))throw Error();p=value}catch{throw err('CIRCULATION_PAYLOAD_INVALID')}
   if(p.origin!==this.origin||p.target!==this.target)throw err('CIRCULATION_IDENTITY');
   const event=m.capability===EVENT;
   let identifier:string;
   let causal:CausalChain|null=null;
   if(event){
      if(!exact(p,['origin','target','eventId','correlationId','type','data'])||!id(p.eventId)||p.correlationId!==m.correlationId||p.type!=='soul.observation'||!record(p.data)||Buffer.byteLength(JSON.stringify(p.data))>4096)throw err('CIRCULATION_EVENT_INVALID');
      identifier=p.eventId;
      causal=validateCausalObservation(p.data as Record<string,unknown>,identifier,this.origin,this.target,this.clock());
   }else{
      if(!exact(p,['origin','target','commandId','causationId','command','processingRateFactor','priority'])||!id(p.commandId)||p.causationId!==m.correlationId||p.command!=='calm'||typeof p.processingRateFactor!=='number'||!Number.isFinite(p.processingRateFactor)||p.processingRateFactor<.1||p.processingRateFactor>1||typeof p.priority!=='number'||!Number.isFinite(p.priority)||p.priority<0||p.priority>1)throw err('CIRCULATION_CONTROL_INVALID');
      identifier=p.commandId;
   }
   for(const [k,t] of this.seen)if(this.clock()-t>=120000)this.seen.delete(k);
   if(this.seen.has(identifier))throw err('CIRCULATION_DUPLICATE',409);
   if(this.seen.size>=4096||this.inflight>=3)throw err('CIRCULATION_CAPACITY',429);
   n01CausalLedger.admit(causal,this.clock());
   this.seen.set(identifier,this.clock());
   if(event&&!this.gate.consume())throw err('CIRCULATION_RATE_LIMIT',429);
   this.inflight++;const admissionToken=randomUUID();this.admitted.set(identifier,{token:admissionToken,correlation:m.correlationId});
   try{
      const delivery={payload:structuredClone(p),correlationId:m.correlationId,admissionToken};
      if(event){
        const dispatch=await EventBus.emitBounded('soul.federated.event.received',delivery,m.correlationId);
        if(dispatch.state==='PARTIAL'||dispatch.state==='REJECTED')console.warn(JSON.stringify({kind:'N01_EVENTBUS_LOCAL_DISPATCH_BOUNDARY',correlation_id:m.correlationId,state:dispatch.state,failed:dispatch.failed,rejected_descendants:dispatch.rejectedDescendants}));
      }else this.regulate(delivery);
      const receipt=this.receipts.get(identifier);if(!receipt)throw err('CIRCULATION_SUBSCRIBER_UNCONFIRMED',502);
      // Observation cannot retry or revoke an already completed owner effect.
      if(this.sandhiPublisher){
        try{const observation=makeN01SandhiObservation(m.capability!,this.origin,m.correlationId,p,receipt);if(observation)await this.sandhiPublisher(observation);}
        catch{ console.warn(JSON.stringify({kind:'N01_SANDHI_OBSERVATION',operation_correlation_id:m.correlationId,state:'UNCONFIRMED'})); }
      }
      const receipt_b64=Buffer.from(JSON.stringify({...receipt,origin:this.origin})).toString('base64');
      return {receipt_b64,consumerProof:v3(this.key,'/receipt',this.origin,this.target,m.capability,m.correlationId,receipt_b64)};
   }finally{this.inflight--;this.receipts.delete(identifier);this.admitted.delete(identifier)}
 }
 dispose(){this.offEvent()}
}
let sandhiPublisher:SandhiPublisher|undefined;
export function configureN01SandhiPublisher(publisher:SandhiPublisher){if(receivers.size||sandhiPublisher)throw err('SANDHI_PUBLISHER_ALREADY_CONFIGURED');sandhiPublisher=publisher;}
const receivers=new Map<string,{key:string,receiver:N01CirculationReceiver}>();
const keyFor=(origin:string)=>process.env['SOUL_CIRCULATION_'+origin+'_'+OWNER+'_KEY']||'';
const configured=(origin:string)=>{
 if(!allowedOrigin(origin))return false;
 const key=keyFor(origin);
 return Buffer.byteLength(key)>=32&&![process.env.SOUL_MESH_SECRET,process.env.SOUL_MESH_HMAC_SECRET,process.env.SOUL_MESH_TOKEN,process.env.SOUL_N01_CIRCULATION_KEY,process.env.SOUL_LOGICAL_SARA_GATEWAY_KEY,process.env.SOUL_LOGICAL_CCRO_GATEWAY_KEY,process.env.SOUL_LOGICAL_JEV_GATEWAY_KEY].includes(key)&&!origins.some(peer=>peer!==origin&&allowedOrigin(peer)&&keyFor(peer)===key);
};
export function n01CirculationEnabled(){return process.env.SOUL_N01_CIRCULATION_ENABLED==='true'}
export function n01CirculationReady(){
 return n01CirculationEnabled()&&process.env.SOUL_MESH_N01_HOST==='127.0.0.1'&&origins.some(configured);
}
export async function receiveN01Circulation(m:Inbound){
 if(!n01CirculationEnabled())throw err('CIRCULATION_DISABLED',503);
 const origin=originOf(m);
 if(!(process.env.SOUL_MESH_N01_HOST==='127.0.0.1')||!configured(origin))throw err('CIRCULATION_CONFIG_INVALID',503);
 const key=keyFor(origin);
 let entry=receivers.get(origin);
 // A changed secret requires a controlled process restart; never reset replay state.
 if(entry&&entry.key!==key)throw err('CIRCULATION_CONFIG_INVALID',503);
 if(!entry){entry={key,receiver:new N01CirculationReceiver(OWNER,key,Date.now,origin,sandhiPublisher)};receivers.set(origin,entry);}
 return entry.receiver.receive(m);
}
