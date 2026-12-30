/**
 * PROJETO CLAREIRA — Nervo Vago Digital
 *
 * Transporte autonômico local, prioritário e bidirecional.
 * Não simula Android/firmware: transporta estados reais produzidos pelo
 * runtime Clareira e deixa integrações externas em adaptadores explícitos.
 */
import type { VagalCommand, VagalSignal } from './types';
import { EventBus } from '../EventBus';
import { VAGUS_BRANCH_QUEUE_SIZE, VAGUS_TICK_INTERVAL_MS } from './types';
import type { HomeostasisManager } from './HomeostasisManager';
import type { ProcessingNode } from './ProcessingNode';

// Bounded, cloneable local payload. Reject before admission; no silent mutation.
function snapshotVagalPayload(payload: Record<string, unknown>): Record<string, unknown> | null {
  try {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const snapshot = structuredClone(payload);
    const encoded = JSON.stringify(snapshot);
    return typeof encoded === 'string' && new TextEncoder().encode(encoded).byteLength <= 64 * 1024 ? snapshot : null;
  } catch { return null; }
}

function createVagalId(prefix: 'vagal_in' | 'vagal_out'): string {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.randomUUID !== 'function') {
    throw new Error('CRYPTO_RANDOM_UUID_UNAVAILABLE');
  }
  return `${prefix}_${cryptoApi.randomUUID()}`;
}

export interface VagusBranchMetrics {
  nodeId: string;
  active: boolean;
  afferentPending: number;
  efferentPending: number;
  signalsIn: number;
  signalsOut: number;
}

class VagusBranch {
  readonly node: ProcessingNode;
  readonly afferentQueue: VagalSignal[] = [];
  readonly efferentQueue: VagalCommand[] = [];

  active = true;
  signalsIn = 0;
  signalsOut = 0;

  constructor(node: ProcessingNode) {
    this.node = node;
  }

  snapshot(): VagusBranchMetrics {
    return {
      nodeId: this.node.id,
      active: this.active,
      afferentPending: this.afferentQueue.length,
      efferentPending: this.efferentQueue.length,
      signalsIn: this.signalsIn,
      signalsOut: this.signalsOut,
    };
  }
}

class VagusPlexus {
  private readonly primary = new Map<string, VagusBranch>();
  private readonly backups = new Map<string, VagusBranch[]>();

  register(branch: VagusBranch): void {
    const nodeId = branch.node.id;
    if (!this.primary.has(nodeId)) {
      this.primary.set(nodeId, branch);
      return;
    }
    const list = this.backups.get(nodeId) ?? [];
    list.push(branch);
    this.backups.set(nodeId, list);
  }

  getActive(nodeId: string): VagusBranch | null {
    const main = this.primary.get(nodeId);
    if (main?.active) return main;
    return (this.backups.get(nodeId) ?? []).find(branch => branch.active) ?? null;
  }

  all(): VagusBranch[] {
    return [...this.primary.values(), ...[...this.backups.values()].flat()];
  }
}

export type RemoteVagusReceipt = {
  target: string; commandId: string; causationId?: string;
  state: 'APPLIED'|'NO_EFFECT'|'REJECTED'|'UNCONFIRMED';
  effect?: string; reason?: string;
};
type RemoteVagusDispatch = (command: VagalCommand) => Promise<RemoteVagusReceipt>;
type RemoteVagusPending = { command: VagalCommand; dispatch: RemoteVagusDispatch; settle: (receipt: RemoteVagusReceipt) => void };
const REMOTE_DOMAINS = new Set(['N02','N03','N04','N05','N06','N07','SARA','CCRO','JEV']);
export class VagusNerve {
  readonly name = 'VagusNerve';
  readonly version = '1.0.0';
  private readonly plexus = new VagusPlexus();
  private readonly afferentQueue: VagalSignal[] = [];
  private readonly efferentQueue: Array<{ nodeId: string; command: VagalCommand }> = [];
  private interval: ReturnType<typeof setInterval> | null = null;
  private readonly remoteBranches = new Map<string,RemoteVagusDispatch>();
  private readonly remoteQueue: RemoteVagusPending[] = [];
  private remoteActive = 0;
  private _active = false;
  private _vagalTone = 0.5;
  private lastToneUpdate = 0;
  private signalsIn = 0;
  private signalsOut = 0;
  private observedLatencyTotalMs = 0;
  private observedLatencySamples = 0;

  constructor(private readonly homeostasis: HomeostasisManager) {}

  get active(): boolean {
    return this._active;
  }

  get vagalTone(): number {
    return this._vagalTone;
  }

  registerNode(node: ProcessingNode): void {
    if (this.plexus.getActive(node.id)) return;
    const branch = new VagusBranch(node);
    const backup = new VagusBranch(node);
    this.plexus.register(branch);
    this.plexus.register(backup);
    node.setVagusAfferentReporter((signalType, payload, priority = 0.5) => {
      this.publishAfferent(node.id, signalType, payload, priority);
    });
  }

  publishAfferent(
    sourceNodeId: string,
    signalType: VagalSignal['signalType'],
    payload: Record<string, unknown>,
    priority = 0.5,
  ): boolean {
    const id = createVagalId('vagal_in');
    const branch = this.plexus.getActive(sourceNodeId);
    if (!branch) {
      void EventBus.emit('clareira.vagus.observation', {direction:'AFFERENT', state:'REJECTED', nodeId:sourceNodeId, signalId:id, reason:'NODE_NOT_REGISTERED'});
      return false;
    }
    const snapshot = snapshotVagalPayload(payload);
    if (!snapshot || !['thermal_critical','overload','energy_low','fault'].includes(signalType)) {
      void EventBus.emit('clareira.vagus.observation', {direction:'AFFERENT', state:'REJECTED', nodeId:sourceNodeId, signalId:id, reason:'PAYLOAD_OR_SIGNAL_INVALID'});
      return false;
    }
    const signal: VagalSignal = {
      id,
      sourceNodeId,
      signalType,
      payload: snapshot,
      priority: Number.isFinite(priority) ? Math.max(0, Math.min(1, priority)) : 0.5,
      timestamp: Date.now(),
    };
    if (branch.afferentQueue.length >= VAGUS_BRANCH_QUEUE_SIZE || this.afferentQueue.length >= VAGUS_BRANCH_QUEUE_SIZE * 16) {
      void EventBus.emit('clareira.vagus.observation', {direction:'AFFERENT', state:'REJECTED', nodeId:sourceNodeId, signalId:id, reason:'QUEUE_FULL'});
      return false;
    }
    branch.afferentQueue.push(signal);
    branch.signalsIn += 1;
    this.afferentQueue.push(signal);
    this.signalsIn += 1;
    return true;
  }

  sendEfferent(
    nodeId: string,
    command: VagalCommand['command'],
    payload: Record<string, unknown> = {},
    priority = 0.5,
    causationId?: string,
  ): boolean {
    const id = createVagalId('vagal_out');
    const branch = this.plexus.getActive(nodeId);
    if (!branch || (command !== 'calm' && command !== 'reduce_thermal')) {
      void EventBus.emit('clareira.vagus.observation', {direction:'EFFERENT', state:'REJECTED', nodeId, signalId:id, causationId, reason:!branch?'NODE_NOT_REGISTERED':'COMMAND_NOT_SUPPORTED'});
      return false;
    }
    const snapshot = snapshotVagalPayload(payload);
    if (!snapshot) {
      void EventBus.emit('clareira.vagus.observation', {direction:'EFFERENT', state:'REJECTED', nodeId, signalId:id, causationId, reason:'PAYLOAD_INVALID'});
      return false;
    }
    const cmd: VagalCommand = {
      id,
      causationId,
      nodeId,
      command,
      payload: snapshot,
      priority: Number.isFinite(priority) ? Math.max(0, Math.min(1, priority)) : 0.5,
      timestamp: Date.now(),
    };
    if (branch.efferentQueue.length >= VAGUS_BRANCH_QUEUE_SIZE || this.efferentQueue.length >= VAGUS_BRANCH_QUEUE_SIZE * 16) {
      void EventBus.emit('clareira.vagus.observation', {direction:'EFFERENT', state:'REJECTED', nodeId, signalId:id, causationId, reason:'QUEUE_FULL'});
      return false;
    }
    branch.efferentQueue.push(cmd);
    this.efferentQueue.push({ nodeId, command: cmd });
    return true;
  }

  /** Explicit federated branch: no fake local ProcessingNode or physical effect. */
  registerRemoteBranch(target: string, dispatch: RemoteVagusDispatch): () => void {
    if(!REMOTE_DOMAINS.has(target)||this.remoteBranches.has(target)||typeof dispatch!=='function')throw new Error('REMOTE_VAGUS_BRANCH_INVALID');
    this.remoteBranches.set(target,dispatch);
    return ()=>{if(this.remoteBranches.get(target)===dispatch)this.remoteBranches.delete(target);};
  }

  sendRemoteEfferent(target:string, command:VagalCommand['command'], payload:Record<string,unknown>, priority:number, causationId:string):Promise<RemoteVagusReceipt> {
    const id=createVagalId('vagal_out'),snapshot=snapshotVagalPayload(payload);
    const reject=(reason:string):Promise<RemoteVagusReceipt>=>Promise.resolve({target,commandId:id,causationId,state:'REJECTED',reason});
    const dispatch=this.remoteBranches.get(target);
    if(!this._active||!dispatch)return reject('REMOTE_BRANCH_NOT_ACTIVE');
    if(command!=='calm'||!snapshot||!causationId||causationId.length>128||!Number.isFinite(priority)||
       typeof snapshot.processingRateFactor!=='number'||!Number.isFinite(snapshot.processingRateFactor)||snapshot.processingRateFactor<0.1||snapshot.processingRateFactor>1)return reject('REMOTE_COMMAND_INVALID');
    if(this.remoteQueue.length>=VAGUS_BRANCH_QUEUE_SIZE)return reject('REMOTE_QUEUE_FULL');
    const cmd:VagalCommand={id,causationId,nodeId:target,command,payload:snapshot,priority:Math.max(0,Math.min(1,priority)),timestamp:Date.now()};
    return new Promise(settle=>this.remoteQueue.push({command:cmd,dispatch,settle}));
  }

  private dispatchRemoteBatch():void {
    const batch=this.takePriority(this.remoteQueue,Math.max(0,3-this.remoteActive),item=>item.command.priority);
    for(const item of batch){
      const cmd=item.command;
      if(this.remoteBranches.get(cmd.nodeId)!==item.dispatch||Date.now()-cmd.timestamp>30000){
        item.settle({target:cmd.nodeId,commandId:cmd.id,causationId:cmd.causationId,state:'REJECTED',reason:'REMOTE_BRANCH_CHANGED_OR_EXPIRED'});continue;
      }
      this.remoteActive++;
      const unknown:RemoteVagusReceipt={target:cmd.nodeId,commandId:cmd.id,causationId:cmd.causationId,state:'UNCONFIRMED',reason:'REMOTE_EFFECT_UNCONFIRMED'};
      let timer:ReturnType<typeof setTimeout>;
      const timeout=new Promise<RemoteVagusReceipt>(resolve=>{timer=setTimeout(()=>resolve(unknown),15000)});
      // Keep the admission slot until the underlying dispatch really settles.
      // Timeout reports uncertainty without allowing unlimited hung dispatches.
      const dispatch=Promise.resolve().then(()=>item.dispatch(cmd));
      void dispatch.then(()=>{this.remoteActive--;},()=>{this.remoteActive--;});
      void Promise.race([dispatch,timeout]).then(r=>{
        if(r.target!==cmd.nodeId||r.commandId!==cmd.id||r.causationId!==cmd.causationId||!['APPLIED','NO_EFFECT','REJECTED','UNCONFIRMED'].includes(r.state)||(r.state==='APPLIED'&&!r.effect)){item.settle(unknown);return;}
        item.settle(r);
      },()=>item.settle(unknown)).finally(()=>{clearTimeout(timer);});
    }
  }

  start(): void {
    if (this.interval) return;
    this._active = true;
    this.interval = setInterval(() => this.tick(), VAGUS_TICK_INTERVAL_MS);
  }

  stop(): void {
    this._active = false;
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
    for(const item of this.remoteQueue.splice(0))item.settle({target:item.command.nodeId,commandId:item.command.id,causationId:item.command.causationId,state:'REJECTED',reason:'VAGUS_STOPPED_BEFORE_DISPATCH'});
  }

  private tick(): void {
    const afferentBatch = this.takePriority(this.afferentQueue, 64);
    for (const signal of afferentBatch) {
      for (const branch of this.plexus.all()) {
        const index = branch.afferentQueue.findIndex(item => item.id === signal.id);
        if (index >= 0) {
          branch.afferentQueue.splice(index, 1);
          break;
        }
      }
      this.observedLatencyTotalMs += Math.max(0, Date.now() - signal.timestamp);
      this.observedLatencySamples += 1;
      this.homeostasis.receiveVagalAfferent(signal);
      void EventBus.emit('clareira.vagus.observation', {direction:'AFFERENT', state:'DELIVERED', nodeId:signal.sourceNodeId, signalId:signal.id});
    }

    const efferentBatch = this.takePriority(
      this.efferentQueue,
      64,
      item => item.command.priority,
    );
    for (const item of efferentBatch) {
      const branch = this.plexus.getActive(item.nodeId);
      if (!branch) continue;
      const index = branch.efferentQueue.findIndex(command => command.id === item.command.id);
      if (index < 0) continue;
      const [command] = branch.efferentQueue.splice(index, 1);
      if (!command) continue;
      branch.signalsOut += 1;
      this.signalsOut += 1;
      const applied = branch.node.applyVagalCommand(command.command, command.payload);
      void EventBus.emit('clareira.vagus.observation', {direction:'EFFERENT', state:applied?'APPLIED':'NO_EFFECT', nodeId:item.nodeId, signalId:command.id, causationId:command.causationId});
    }

    this.dispatchRemoteBatch();
    this.adjustTone();
  }

  private adjustTone(): void {
    const now = Date.now();
    if (now - this.lastToneUpdate < 100) return;
    this.lastToneUpdate = now;
    const stress = this.homeostasis.getMetrics().globalStress;
    const target = stress >= 6 ? 0.95 : stress >= 2 ? 0.75 : stress <= 0.5 ? 0.15 : 0.5;
    this._vagalTone = this._vagalTone * 0.7 + target * 0.3;
  }

  private takePriority<T>(
    list: T[],
    limit: number,
    priority: (item: T) => number = item => {
      const candidate = item as unknown as VagalSignal;
      return candidate.priority;
    },
  ): T[] {
    if (list.length === 0) return [];
    list.sort((a, b) => priority(b) - priority(a));
    return list.splice(0, limit);
  }

  snapshot(): {
    name: string;
    version: string;
    active: boolean;
    vagalTone: number;
    queuedAfferent: number;
    queuedEfferent: number;
    signalsIn: number;
    signalsOut: number;
    branches: VagusBranchMetrics[];
    activeNodeBranches: number;
    redundantBranches: number;
    registeredRemoteBranches: number;
    queuedRemoteEfferent: number;
    activeRemoteDispatches: number;
    observedLatencyMs: number | null;
  } {
    const branches = this.plexus.all();
    const uniqueNodeIds = new Set(
      branches.filter(branch => branch.active).map(branch => branch.node.id),
    );

    return {
      name: this.name,
      version: this.version,
      active: this._active,
      vagalTone: Number(this._vagalTone.toFixed(6)),
      queuedAfferent: this.afferentQueue.length,
      queuedEfferent: this.efferentQueue.length,
      signalsIn: this.signalsIn,
      signalsOut: this.signalsOut,
      branches: branches.map(branch => branch.snapshot()),
      activeNodeBranches: uniqueNodeIds.size,
      redundantBranches: Math.max(0, branches.length - uniqueNodeIds.size),
      registeredRemoteBranches: this.remoteBranches.size,
      queuedRemoteEfferent: this.remoteQueue.length,
      activeRemoteDispatches: this.remoteActive,
      observedLatencyMs: this.observedLatencySamples > 0
        ? Number((this.observedLatencyTotalMs / this.observedLatencySamples).toFixed(3))
        : null,
    };
  }
}

export type { VagusBranch };


// Scoped gateway observation admission: separate from physical node homeostasis.
// A remote command cannot alter another origin's allowance or any local node.
export class FederatedObservationAdmission {
 private state={limit:8,used:0,expires:0};
 constructor(private readonly clock=Date.now){}
 private window(){if(this.clock()>=this.state.expires)this.state={limit:8,used:0,expires:this.clock()+10000};return this.state}
 consume(){const state=this.window();if(state.used>=state.limit)return false;state.used++;return true}
 calm(factor:number){
   if(!Number.isFinite(factor)||factor<.1||factor>1)throw Error('CIRCULATION_CONTROL_INVALID');
   const state=this.window(),before=state.limit,after=Math.max(1,Math.floor(8*factor));
   if(before!==after)this.state={limit:after,used:0,expires:this.clock()+10000};
   return {before,after,state:before===after?'NO_EFFECT':'APPLIED'};
 }
}
