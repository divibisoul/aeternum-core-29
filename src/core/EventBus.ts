/**
 * NERVO VAGO - Global Event Bus (Pub/Sub)
 * Fully typed async event bus for decoupled component communication.
 */
export interface AeternumEvents {
  'system:init': { timestamp: number };
  'system:ready': { modules: string[] };
  'system:error': { error: string; context?: string };
  'module:registered': { id: string; name: string };
  'module:unregistered': { id: string };
  'module:activated': { id: string };
  'module:deactivated': { id: string };
  'module:error': { id: string; error: string };
  'neural-management:processed': { requestId: string; processingTimeMs: number; neuralOutputSize: number };
  'orchestrator:start': { taskId: string; prompt: string };
  'orchestrator:persona:start': { taskId: string; persona: string };
  'orchestrator:persona:end': { taskId: string; persona: string; result: unknown };
  'orchestrator:complete': { taskId: string; result: unknown };
  'orchestrator:error': { taskId: string; error: string };
  'telemetry:update': TelemetryData;
  'telemetry:latency': { latencyMs: number };
  'telemetry:tokens': { tokensPerSecond: number };
  'chat:message:sent': { content: string; sessionId: string };
  'chat:message:received': { content: string; sessionId: string };
  'chat:stream:start': { sessionId: string };
  'chat:stream:chunk': { content: string; sessionId: string };
  'chat:stream:end': { sessionId: string };
  'auth:login': { userId: string };
  'auth:logout': void;
  'auth:session:expired': void;
  'apikey:configured': { provider: string };
  'apikey:removed': { provider: string };
  'apikey:validation:start': { provider: string };
  'apikey:validation:success': { provider: string };
  'apikey:validation:error': { provider: string; error: string };
  'audit:warning': { message: string; severity: 'low' | 'medium' | 'high' };
  'audit:block': { message: string; reason: string };
  'memory:stored': { id: string; type: string };
  'memory:retrieved': { count: number };
  'nav:module:select': { moduleId: string };
  'nav:settings:open': void;
  'soul:mesh:message': unknown;
  'soul.federated.event.received': {payload:Record<string,unknown>;correlationId:string;admissionToken:string};
  'soul.federated.event.outbound': { eventId:string; origin:'N01'; target:string; correlationId:string; type:'soul.observation'; data:Record<string,unknown> };
  'aeternum:bridge': { event:string; data:unknown };
  'clareira.packet.ingested': { correlationId: string; sourceId: string };
  'clareira.packet.processed': { correlationId: string; latencyMs: number };
  'clareira.packet.dropped': { correlationId: string; reason: string };
  'clareira.degraded': { reason: string };
  'clareira.started': { at: number };
  'clareira.stopped': { at: number };
  // Observations only: EventBus does not authorize or execute vagal commands.
  'clareira.vagus.observation': { direction: 'AFFERENT' | 'EFFERENT'; state: 'DELIVERED' | 'APPLIED' | 'NO_EFFECT' | 'REJECTED'; nodeId: string; signalId: string; causationId?: string; reason?: string };
}
export interface TelemetryData { latencyMs: number; tokensPerSecond: number; activeModules: number; memoryUsage: number; uptime: number; }
export type BoundedEventReceipt = { traceId:string; event:string; state:'DELIVERED'|'NO_SUBSCRIBERS'|'PARTIAL'|'REJECTED'; listenerCount:number; completed:number; failed:number; reason?:string; rejectedDescendants:number; scope:'PROCESS_LOCAL_CAUSAL_DISPATCH_ONLY' };
export type BoundedEventContext = { readonly traceId:string; readonly path:readonly string[]; emit<K extends keyof AeternumEvents>(event:K,data:AeternumEvents[K]):Promise<BoundedEventReceipt> };
type EventCallback<T> = (data: T, context?:BoundedEventContext) => void | Promise<void>;
type CausalBudget = {traceId:string; count:number; rejected:number; failed:number; deadline:number};
const MAX_CAUSAL_DEPTH=8,MAX_CAUSAL_DISPATCHES=64,MAX_CAUSAL_LISTENERS=64,CAUSAL_WINDOW_MS=15000;
type UnsubscribeFn = () => void;
interface Subscription { id: number; callback: EventCallback<unknown>; once: boolean; }
class EventBusImpl {
  private listeners = new Map<keyof AeternumEvents, Subscription[]>();
  private subscriptionId = 0;
  private eventLog: Array<{ event: string; data: unknown; timestamp: number }> = [];
  private maxLogSize = 100;
  on<K extends keyof AeternumEvents>(event: K, callback: EventCallback<AeternumEvents[K]>): UnsubscribeFn { return this.addListener(event, callback, false); }
  once<K extends keyof AeternumEvents>(event: K, callback: EventCallback<AeternumEvents[K]>): UnsubscribeFn { return this.addListener(event, callback, true); }
  async emit<K extends keyof AeternumEvents>(event: K, data: AeternumEvents[K]): Promise<void> {
    this.logEvent(event, this.snapshotEvent(event, data)); const listeners = this.listeners.get(event); if (!listeners?.length) return;
    const copy = [...listeners];
    // Consume once subscriptions before dispatch; do not resurrect a topic removed asynchronously.
    this.listeners.set(event, listeners.filter(sub => !sub.once));
    await Promise.allSettled(copy.map(async (sub) => { try { await sub.callback(this.snapshotEvent(event, data)); } catch (error) { console.error(`[EventBus] ${String(event)}`, error); if (event !== 'system:error') await this.emit('system:error', { error: error instanceof Error ? error.message : 'Unknown error', context: `EventBus listener for ${String(event)}` }); } }));

  }
  /** Explicit causal context, same subscriber registry. Legacy emit remains
   * intact. Only descendants emitted through the supplied context share the
   * budget; this is not a distributed loop guard or execution authorization.
   * Deadlines block subsequent dispatch, not an already running callback. */
  emitBounded<K extends keyof AeternumEvents>(event:K,data:AeternumEvents[K],traceId:string):Promise<BoundedEventReceipt>{
    if(typeof traceId!=='string'||! /^[A-Za-z0-9._:-]{1,128}$/.test(traceId))throw new Error('EVENT_TRACE_ID_REQUIRED');
    return this.dispatchBounded(event,data,{traceId,count:0,rejected:0,failed:0,deadline:Date.now()+CAUSAL_WINDOW_MS},[]);
  }
  private async dispatchBounded<K extends keyof AeternumEvents>(event:K,data:AeternumEvents[K],budget:CausalBudget,path:readonly string[]):Promise<BoundedEventReceipt>{
    const base={traceId:budget.traceId,event:String(event),scope:'PROCESS_LOCAL_CAUSAL_DISPATCH_ONLY' as const};
    const initialRejected=budget.rejected,initialFailed=budget.failed;
    const reject=(reason:string):BoundedEventReceipt=>{budget.rejected++;return {...base,state:'REJECTED',listenerCount:0,completed:0,failed:0,reason,rejectedDescendants:0};};
    if(path.includes(String(event)))return reject('EVENT_CAUSAL_REENTRY');
    if(path.length>=MAX_CAUSAL_DEPTH||budget.count>=MAX_CAUSAL_DISPATCHES)return reject('EVENT_CAUSAL_BUDGET');
    if(Date.now()>budget.deadline)return reject('EVENT_CAUSAL_DEADLINE');
    const listeners=this.listeners.get(event)??[];
    if(listeners.length>MAX_CAUSAL_LISTENERS)return reject('EVENT_LISTENER_BOUND');
    budget.count++;
    this.logEvent(event,this.snapshotEvent(event,data));
    if(!listeners.length)return {...base,state:'NO_SUBSCRIBERS',listenerCount:0,completed:0,failed:0,rejectedDescendants:0};
    const copy=[...listeners],nextPath=Object.freeze([...path,String(event)]);
    // Same once-consumption semantics as the historic emitter.
    this.listeners.set(event,listeners.filter(sub=>!sub.once));
    let completed=0,failed=0;
    const ctx:BoundedEventContext=Object.freeze({traceId:budget.traceId,path:nextPath,emit:<T extends keyof AeternumEvents>(child:T,payload:AeternumEvents[T])=>this.dispatchBounded(child,payload,budget,nextPath)});
    await Promise.allSettled(copy.map(async sub=>{
      try{await sub.callback(this.snapshotEvent(event,data),ctx);completed++;}
      catch(error){failed++;budget.failed++;console.error('[EventBus bounded]',event,error);
        if(event!=='system:error')await this.dispatchBounded('system:error',{error:error instanceof Error?error.message:'Unknown error',context:'Bounded EventBus listener for '+String(event)},budget,nextPath);
      }
    }));
    const rejectedDescendants=budget.rejected-initialRejected;
    return {...base,state:failed||rejectedDescendants||budget.failed>initialFailed?'PARTIAL':'DELIVERED',listenerCount:copy.length,completed,failed,rejectedDescendants};
  }
  off<K extends keyof AeternumEvents>(event: K): void { this.listeners.delete(event); }
  clear(): void { this.listeners.clear(); }
  getLog(): Array<{ event: string; data: unknown; timestamp: number }> { return this.eventLog.map(item => (item.event === "clareira.vagus.observation" || item.event === "soul.federated.event.outbound" || item.event === "soul.federated.event.received") ? {...item, data: this.snapshotEvent(item.event, item.data)} : item); }
  private snapshotEvent<T>(event: string, data: T): T {
    // New typed, flat metadata observations cannot be changed by another
    // consumer. Retain historical behavior for unrelated event contracts.
    return (event === "clareira.vagus.observation" || event === "soul.federated.event.outbound" || event === "soul.federated.event.received") ? structuredClone(data) : data;
  }
  listenerCount<K extends keyof AeternumEvents>(event: K): number { return this.listeners.get(event)?.length ?? 0; }
  private addListener<K extends keyof AeternumEvents>(event: K, callback: EventCallback<AeternumEvents[K]>, once: boolean): UnsubscribeFn { const id = ++this.subscriptionId; const subscription = { id, callback: callback as EventCallback<unknown>, once }; if (!this.listeners.has(event)) this.listeners.set(event, []); this.listeners.get(event)!.push(subscription); return () => { const subs = this.listeners.get(event); if (subs) { const index = subs.findIndex(s => s.id === id); if (index > -1) subs.splice(index, 1); } }; }
  private logEvent(event: string, data: unknown): void { this.eventLog.push({ event, data, timestamp: Date.now() }); if (this.eventLog.length > this.maxLogSize) this.eventLog.shift(); if (import.meta.env?.DEV) console.log(`[EventBus] ${event}`, data); }
}
export const EventBus = new EventBusImpl();
import { useEffect } from 'react';
export function useEventBus<K extends keyof AeternumEvents>(event: K, callback: EventCallback<AeternumEvents[K]>, deps: React.DependencyList = []): void { useEffect(() => { const unsubscribe = EventBus.on(event, callback); return unsubscribe; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, ...deps]); }
