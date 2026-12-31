import {EventBus,type AeternumEvents} from '../EventBus';
type Observation=AeternumEvents['soul.federated.event.outbound'];
type Delivery={state:string;detail?:string;evidence?:unknown};
type Send=(event:Observation)=>Promise<Delivery>;
/** Existing EventBus -> explicit per-destination Mesh adapter. No control authority.
 * All receipts remain process-local; a rejected/ambiguous operation is not retried.
 */
export class N01FederatedEventBridge {
  private routes=new Map<string,Send>();
  private pending=new Map<string,{delivery?:Delivery;invocations:number}>();
  private off:()=>void;
  constructor(){
    this.off=EventBus.on('soul.federated.event.outbound',async event=>{
      const pending=this.pending.get(event.eventId);
      if(!pending||pending.invocations>0)return;
      pending.invocations++;
      const send=this.routes.get(event.target);
      if(!send){pending.delivery={state:'FAILED',detail:'EVENT_ROUTE_UNCONFIGURED'};return;}
      try{pending.delivery=await send(event);}
      catch(error){pending.delivery={state:'FAILED',detail:error instanceof Error?error.message:String(error),evidence:(error as {reply?:unknown})?.reply??null};}
    });
  }
  register(target:string,send:Send){
    if(!['N02','N03','N04','N05','N06','N07','SARA','CCRO','JEV'].includes(target)||this.routes.has(target))throw new Error('EVENT_ROUTE_INVALID');
    this.routes.set(target,send);
  }
  async publish(target:string,data:Record<string,unknown>){
    if(!this.routes.has(target)||this.pending.size>=32)throw new Error('EVENT_ROUTE_OR_CAPACITY');
    const snapshot=structuredClone(data);
    if(new TextEncoder().encode(JSON.stringify(snapshot)).byteLength>4096)throw new Error('EVENT_PAYLOAD_BOUND');
    const event:Observation={eventId:crypto.randomUUID(),origin:'N01',target,correlationId:crypto.randomUUID(),type:'soul.observation',data:snapshot};
    const pending:{delivery?:Delivery;invocations:number}={invocations:0};this.pending.set(event.eventId,pending);
    try{
      const dispatch=await EventBus.emitBounded('soul.federated.event.outbound',event,event.correlationId);
      if(dispatch.state==='PARTIAL'||dispatch.state==='REJECTED')console.warn(JSON.stringify({kind:'N01_EVENTBUS_LOCAL_DISPATCH_BOUNDARY',correlation_id:event.correlationId,state:dispatch.state,failed:dispatch.failed,rejected_descendants:dispatch.rejectedDescendants}));
      if(pending.invocations!==1||!pending.delivery)throw new Error('SOURCE_EVENT_SUBSCRIBER_FAILED');
      return {eventId:event.eventId,correlationId:event.correlationId,sourceSubscriberInvocations:pending.invocations,...pending.delivery};
    }finally{this.pending.delete(event.eventId);}
  }
  dispose(){this.off();this.routes.clear();}
}
