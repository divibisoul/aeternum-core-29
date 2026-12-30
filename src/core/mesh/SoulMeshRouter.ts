import type { SoulMeshMessage, SoulNucleus, SoulMeshTransport } from './SoulMeshProtocol';
import { SOUL_MESH_CONTRACT_VERSION, SOUL_MESH_PROTOCOL, isSoulMeshMessage } from './SoulMeshProtocol';
import { EventBus } from '../EventBus';

export type SoulMeshRequestHandler = (message: SoulMeshMessage) => unknown | Promise<unknown>;
export interface SoulMeshTrafficObserver {
  beforeSend?(message:SoulMeshMessage):unknown;
  afterSend?(message:SoulMeshMessage,receipt:unknown,error?:unknown):void;
  onReceive?(message:SoulMeshMessage):void;
  onRejectedReceive?(message:SoulMeshMessage,reason:string):void;
}

/** Bidirectional nucleus router. Requests are executed locally and answered; events are published internally. */
export class SoulMeshRouter {
  private readonly pending = new Map<string, { resolve: (message: SoulMeshMessage) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout>; peer:SoulNucleus; capability:string; settleTransport:(error?:unknown)=>void }>();
  private readonly observedRequests = new Map<string,{settledAt:number|null}>();
  private readonly replayWindowMs = 5*60_000;
  private readonly replayCapacity = 4096;
  private closed=false;
  private readonly activeTransmits=new Set<(error:Error)=>void>();
  private readonly handlers = new Map<string, SoulMeshRequestHandler>();
  private readonly unsubscribe: () => void;
  private trafficObserver?: SoulMeshTrafficObserver;

  constructor(private readonly transport: SoulMeshTransport, private readonly local: SoulNucleus, private readonly timeoutMs = 30000) {
    this.unsubscribe = transport.onMessage(async (message) => this.handle(message));
  }

  setTrafficObserver(observer?: SoulMeshTrafficObserver):void{this.trafficObserver=observer;}
  private beginTransmit(message:SoulMeshMessage):unknown{return this.trafficObserver?.beforeSend?.(message);}
  private finishTransmit(message:SoulMeshMessage,receipt:unknown,error?:unknown):void{try{this.trafficObserver?.afterSend?.(message,receipt,error);}catch(observerError){console.error('[SoulMeshRouter] traffic observer error',observerError);}}
  private async transmit(message:SoulMeshMessage):Promise<void>{
    if(this.closed)throw new Error('Soul Mesh router closed');
    const receipt=this.beginTransmit(message);
    return new Promise<void>((resolve,reject)=>{
      let settled=false;
      const finish=(error?:unknown)=>{
        if(settled)return;settled=true;clearTimeout(timer);this.activeTransmits.delete(cancel);
        this.finishTransmit(message,receipt,error);
        if(error)reject(error instanceof Error?error:new Error(String(error)));else resolve();
      };
      const cancel=(error:Error)=>finish(error);
      const timer=setTimeout(()=>finish(new Error('Soul Mesh transmit timeout; effect unconfirmed')),this.timeoutMs);
      this.activeTransmits.add(cancel);
      void Promise.resolve().then(()=>{if(settled)return;return this.transport.send(message);}).then(()=>finish(),error=>finish(error));
    });
  }
  async request<T = unknown>(target: SoulNucleus, capability: string, payload: T): Promise<SoulMeshMessage> {
    if(this.closed)throw new Error('Soul Mesh router closed');
    const correlationId = crypto.randomUUID();
    const message: SoulMeshMessage<T> = {
      protocol: SOUL_MESH_PROTOCOL, contractVersion: SOUL_MESH_CONTRACT_VERSION,
      id: crypto.randomUUID(), correlationId, source: this.local, target,
      kind: 'request', capability, payload, timestamp: Date.now(),
    };
    let receipt:unknown;
    try{receipt=this.beginTransmit(message);}catch(error){return Promise.reject(error instanceof Error?error:new Error(String(error)));}
    let transportSettled=false;
    const settleTransport=(error?:unknown)=>{if(transportSettled)return;transportSettled=true;this.finishTransmit(message,receipt,error);};
    return new Promise<SoulMeshMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(correlationId);
        const error=new Error(`Soul Mesh request timeout: ${target}/${capability}`);
        settleTransport(error);reject(error);
      }, this.timeoutMs);
      this.pending.set(correlationId, { resolve, reject, timer, peer:target, capability, settleTransport });
      void Promise.resolve().then(()=>{if(!this.pending.has(correlationId))return;return this.transport.send(message)}).then(
        ()=>settleTransport(),
        (error)=>{settleTransport(error);clearTimeout(timer);this.pending.delete(correlationId);reject(error instanceof Error?error:new Error(String(error)));}
      );
    });
  }

  onRequest(capability: string, handler: SoulMeshRequestHandler): () => void {
    this.handlers.set(capability, handler);
    return () => { if (this.handlers.get(capability) === handler) this.handlers.delete(capability); };
  }

  async sendEvent(target: SoulNucleus, capability: string, payload: unknown): Promise<void> {
    const message:SoulMeshMessage={protocol:SOUL_MESH_PROTOCOL,contractVersion:SOUL_MESH_CONTRACT_VERSION,id:crypto.randomUUID(),correlationId:crypto.randomUUID(),source:this.local,target,kind:'event',capability,payload,timestamp:Date.now()};
    await this.transmit(message);
  }

  private rejectObservation(message:SoulMeshMessage,reason:string):void{
    try{this.trafficObserver?.onRejectedReceive?.(message,reason);}catch(error){console.error('[SoulMeshRouter] rejected receive observer error',error);}
  }
  private observeReceive(message:SoulMeshMessage):void{
    try{this.trafficObserver?.onReceive?.(message);}catch(error){console.error('[SoulMeshRouter] receive traffic observer error',error);}
  }
  private reply(message:SoulMeshMessage,kind:'response'|'error',payload:unknown):Promise<void>{
    return this.transmit({protocol:SOUL_MESH_PROTOCOL,contractVersion:SOUL_MESH_CONTRACT_VERSION,id:crypto.randomUUID(),
      correlationId:message.correlationId,source:this.local,target:message.source,kind,capability:message.capability,payload,timestamp:Date.now()});
  }
  private async handle(message: SoulMeshMessage): Promise<void> {
    if(this.closed||!isSoulMeshMessage(message)||message.target!==this.local||message.source===this.local)return;
    if(Math.abs(Date.now()-message.timestamp)>30_000){this.rejectObservation(message,'MESH_TIMESTAMP_OUT_OF_RANGE');return;}
    if (message.kind === 'response' || message.kind === 'error') {
      const pending = this.pending.get(message.correlationId);
      if(!pending){this.rejectObservation(message,'MESH_UNSOLICITED_RESPONSE');return;}
      if(message.source!==pending.peer||message.capability!==pending.capability){
        this.rejectObservation(message,'MESH_RESPONSE_IDENTITY_OR_CAPABILITY_MISMATCH');return;
      }
      this.observeReceive(message);
      // A matching observed response closes delivery pressure once, even if a
      // callback/transport acknowledgement is still outstanding.
      pending.settleTransport();
      clearTimeout(pending.timer); this.pending.delete(message.correlationId);
      if (message.kind === 'error') pending.reject(new Error(String((message.payload as { error?: unknown })?.error ?? 'Soul Mesh error')));
      else pending.resolve(message);
      return;
    }

    const now=Date.now();
    for(const [key,entry] of this.observedRequests)if(entry.settledAt!==null&&now-entry.settledAt>this.replayWindowMs)this.observedRequests.delete(key);
    const identity=message.source+':'+message.id;
    const prior=this.observedRequests.get(identity);
    if(prior){
      this.rejectObservation(message,'MESH_DUPLICATE_REQUEST_OR_EVENT');
      // For concurrent duplicates, let the original operation supply its result.
      // After termination, acknowledge ambiguity without replaying effect or storing its payload.
      if(message.kind==='request'&&prior.settledAt!==null)await this.reply(message,'error',{error:'MESH_DUPLICATE_REQUEST_EFFECT_UNCONFIRMED'});
      return;
    }
    if(this.observedRequests.size>=this.replayCapacity){
      this.rejectObservation(message,'MESH_REPLAY_WINDOW_CAPACITY');
      if(message.kind==='request')await this.reply(message,'error',{error:'MESH_REPLAY_WINDOW_CAPACITY'});
      return;
    }
    const admission={settledAt:null as number|null};
    this.observedRequests.set(identity,admission);
    this.observeReceive(message);
    try{
      if(message.kind==='request'){
        const handler=message.capability?this.handlers.get(message.capability):undefined;
        if(!handler){await this.reply(message,'error',{error:`Capability not registered: ${message.capability??'unknown'}`});return;}
        // Separate handler failure from delivery failure. A failed return transport
        // does not authorize another execution or a fabricated error response.
        let result:unknown;
        try{result=await handler(message);}catch(error){await this.reply(message,'error',{error:error instanceof Error?error.message:String(error)});return;}
        await this.reply(message,'response',result);
      }else{
        await EventBus.emit('soul:mesh:message' as never,message as never).catch(()=>undefined);
      }
    }finally{admission.settledAt=Date.now();}
  }

  close(): void { if(this.closed)return;this.closed=true;this.unsubscribe();for(const cancel of [...this.activeTransmits])cancel(new Error('Soul Mesh router closed')); for (const pending of this.pending.values()) { clearTimeout(pending.timer); const error=new Error('Soul Mesh router closed');pending.settleTransport(error);pending.reject(error); } this.pending.clear(); this.handlers.clear();this.observedRequests.clear(); this.trafficObserver=undefined; }
}
