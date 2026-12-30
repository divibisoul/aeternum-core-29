/**
 * hortaCore — memória central de estado do Aeternum.
 * Não é persistência de disco. É estado em memória com observadores.
 * Complementa (não substitui) qualquer store já existente no N01.
 *
 * A mudança registrada aqui é funcional: além do valor atual, cada alteração
 * recebe uma sequência monotônica e entra no changelog para rastreabilidade.
 */

export interface HortaChange {
  key: string;
  oldValue: unknown;
  newValue: unknown;
  timestamp: number;
  sequence: number;
}


export type HortaVascularDirection = 'inbound' | 'outbound';
export type HortaVascularOutcome = 'started' | 'completed' | 'failed' | 'rejected';
export interface HortaVessel {
  id:string; source:string; target:string; direction:HortaVascularDirection;
  capacityBytes:number; resistance:number; inFlightBytes:number;
  totalPulses:number; completedPulses:number; failedPulses:number; rejectedPulses:number;
  totalBytes:number; totalDurationMs:number; lastPressure:number; lastPerfusionIndex:number;
  lastThroughputBytesPerSecond:number; lastPulseAt?:number;
}
export interface HortaVascularPulse {
  id:string; vesselId:string; source:string; target:string; direction:HortaVascularDirection;
  bytes:number; correlationId?:string; messageId?:string; kind?:string; capability?:string; startedAt:number;
}
export interface HortaVascularHealth {
  status:'HEALTHY'|'DEGRADED'; vesselCount:number; activePulses:number; inFlightBytes:number;
  totalPulses:number; completedPulses:number; failedPulses:number; rejectedPulses:number;
  utilization:number; pressure:number; perfusionIndex:number; throughputBytesPerSecond:number;
}

/**
 * Relação funcional dentro da mesma HortaCore.
 *
 * O link não cria outro HortaCore nem outro armazenamento: descreve como um
 * vaso pode cooperar com outro componente/órgão do sistema.
 */
export interface HortaFunctionalLink {
  id: string;
  source: string;
  target: string;
  direction: HortaVascularDirection;
  role: string;
  active: boolean;
  capacityBytes: number;
  resistance: number;
  createdAt: number;
}

/**
 * Recovered synergistic flow identity, with observed branch-level receipts.
 * Structural links are not proof of delivery.
 */
export interface HortaSynergisticBranch {
  target: string; pulseId?: string;
  status: 'started' | 'completed' | 'failed' | 'rejected' | 'unconfirmed';
  error?: string; observedAt: number;
}
export interface HortaSynergisticFlow {
  id: string; source: string; targets: string[]; acceptedPulseIds: string[];
  rejectedTargets: Array<{ target: string; error: string }>;
  correlationId?: string; startedAt: number;
  status: 'accepted' | 'partial' | 'rejected' | 'completed';
  phase: 'open' | 'closed';
  branches: HortaSynergisticBranch[];
}

/** The operative local genealogy. Each documented chain is used by the relation projection. */
export interface HortaGenealogyChain {
  foundation:string; foundationDefinition:string;
  principle:string; principleDefinition:string;
  law:string; lawDefinition:string;
  rule:string; ruleDefinition:string;
  mechanism:string;
}
const RELATIONAL_GENEALOGY: readonly HortaGenealogyChain[] = [
  {
    foundation:'F-HORTA-01', foundationDefinition:'A relação funcional depende da identidade e origem de cada participante e de uma autoridade de estado comum.',
    principle:'P-HORTA-01', principleDefinition:'Integrar por afinidade sem duplicar a autoridade existente.',
    law:'L-HORTA-01', lawDefinition:'Vínculo estrutural não comprova circulação; a identidade do vaso e função são preservadas.',
    rule:'R-HORTA-01', ruleDefinition:'Registrar e consultar o vínculo no mesmo HortaCore, sem inferir entrega.',
    mechanism:'ensureFunctionalLink / listFunctionalLinks / canonical facade',
  },
  {
    foundation:'F-HORTA-02', foundationDefinition:'A manifestação funcional depende de condições materiais, capacidade e fluxo.',
    principle:'P-HORTA-02', principleDefinition:'Distribuir uma intenção sem apagar a condição de cada ramo.',
    law:'L-HORTA-02', lawDefinition:'Um vaso só admite fluxo dentro da capacidade; cada ramo conserva a identidade e o resultado.',
    rule:'R-HORTA-02', ruleDefinition:'Reservar capacidade por pulso, registrar rejeições e liberar a capacidade apenas uma vez.',
    mechanism:'beginVascularPulse / completeVascularPulse / beginSynergisticPulse',
  },
  {
    foundation:'F-HORTA-03', foundationDefinition:'A relação gera um fruto distinto das suas partes, que retorna como evidência.',
    principle:'P-HORTA-03', principleDefinition:'A sinergia conserva os efeitos individuais e transforma a percepção do conjunto.',
    law:'L-HORTA-03', lawDefinition:'A conclusão agregada não pode esconder falha, rejeição ou ausência de confirmação de um ramo.',
    rule:'R-HORTA-03', ruleDefinition:'Derivar estado e fase dos recibos de ramo, sem sobrescrever um resultado terminal.',
    mechanism:'updateSynergyFruit / completeSynergisticPulse / getSynergisticFlow',
  },
  {
    foundation:'F-HORTA-04', foundationDefinition:'Uma relação pode manifestar dois polos e uma consequência observável ao longo do tempo.',
    principle:'P-HORTA-04', principleDefinition:'Relacionar ida e retorno por identidade, correlação e evidência, não por mera semelhança.',
    law:'L-HORTA-04', lawDefinition:'Reciprocidade observada requer dois sentidos da mesma correlação; erro de aplicação não equivale a êxito de transporte.',
    rule:'R-HORTA-04', ruleDefinition:'Projetar ida, retorno, fruto, dimensões e limites da janela; falta de evidência não é inexistência.',
    mechanism:'getRelationCycle / HortaCoreMeshBridge / SoulMeshRouter',
  },
];
class HortaBackpressureError extends Error {
  readonly pulseId:string;
  constructor(vesselId:string, pulseId:string) { super(`HORTA_VESSEL_BACKPRESSURE:${vesselId}`); this.pulseId=pulseId; }
}
export interface HortaRelationObservation {
  pulseId?: string; source: string; target: string; direction?: HortaVascularDirection;
  outcome: HortaVascularOutcome; observedAt: number; error?: string; flowId?: string; kind?: string; messageId?: string;
}
export interface HortaRelationCycle {
  source: string; target: string; correlationId: string;
  outbound: HortaRelationObservation[]; return: HortaRelationObservation[];
  structuralLinks: HortaFunctionalLink[];
  fruit: { state: 'NO_OBSERVED_PULSE' | 'ONE_DIRECTION_OBSERVED' | 'RECIPROCAL_COMPLETED' | 'INCOMPLETE_OR_FAILED';
    forwardCompleted: number; returnCompleted: number; scope:'CIRCULATION_ONLY' };
  genealogy: HortaGenealogyChain[];
  stages: Array<{stage:'beginning'|'middle'|'fruit';state:string;observations:number}>;
  dimensions: {
    scale:'PROCESS_LOCAL_N01'; height:readonly ['pulse','relation','HortaCore'];
    length:{source:string;target:string}; depth:string[];
    temporal:{firstObservedAt:number|null;lastObservedAt:number|null;historyComplete:false;windowLimit:number};
  };
  storageScope: 'PROCESS_LOCAL_RETAINED_WINDOW';
  historyComplete: false;
}

type ObserverCallback = (value: unknown, change: HortaChange) => void;
type Unsubscribe = () => void;

export class HortaCore {
  private readonly data = new Map<string, unknown>();
  private readonly observers = new Map<string, ObserverCallback[]>();
  private readonly allObservers = new Set<(change: HortaChange) => void>();
  private readonly changeLog: HortaChange[] = [];
  private readonly maxLog = 2000;
  private readonly vessels = new Map<string, HortaVessel>();
  private readonly activePulses = new Map<string, HortaVascularPulse>();
  private readonly completedFlowLog: Array<{pulse:HortaVascularPulse;outcome:HortaVascularOutcome;durationMs:number;error?:string}> = [];
  private readonly vascularMaxLog = 2000;
  private readonly functionalLinks = new Map<string, HortaFunctionalLink>();
  private readonly synergisticFlows = new Map<string, HortaSynergisticFlow>();
  private readonly pulseToSynergy = new Map<string, string>();
  private synergySequence = 0;
  private sequence = 0;
  private vascularSequence = 0;

  set<T>(key: string, value: T): HortaChange {
    const change: HortaChange = {
      key,
      oldValue: this.data.get(key),
      newValue: value,
      timestamp: Date.now(),
      sequence: ++this.sequence,
    };

    this.data.set(key, value);
    this.changeLog.push(change);
    if (this.changeLog.length > this.maxLog) this.changeLog.shift();

    for (const observer of [...(this.observers.get(key) ?? [])]) {
      try {
        observer(value, change);
      } catch (error) {
        console.error(`[hortaCore] observer error em "${key}"`, error);
      }
    }

    for (const observer of [...this.allObservers]) {
      try {
        observer(change);
      } catch (error) {
        console.error('[hortaCore] global observer error', error);
      }
    }

    return change;
  }

  get<T = unknown>(key: string): T | undefined {
    return this.data.get(key) as T | undefined;
  }

  has(key: string): boolean {
    return this.data.has(key);
  }

  delete(key: string): void {
    this.data.delete(key);
  }

  observe(key: string, cb: ObserverCallback): Unsubscribe {
    const observers = this.observers.get(key) ?? [];
    observers.push(cb);
    this.observers.set(key, observers);

    return () => {
      const current = this.observers.get(key);
      if (!current) return;
      const index = current.indexOf(cb);
      if (index >= 0) current.splice(index, 1);
      if (current.length === 0) this.observers.delete(key);
    };
  }

  observeAll(cb: (change: HortaChange) => void): Unsubscribe {
    this.allObservers.add(cb);
    return () => this.allObservers.delete(cb);
  }

  keys(): string[] {
    return [...this.data.keys()].sort();
  }

  snapshot(): Record<string, unknown> {
    return Object.fromEntries(this.data.entries());
  }

  getChangeLog(): HortaChange[] {
    return [...this.changeLog];
  }


  ensureVessel(source:string,target:string,options:{capacityBytes?:number;resistance?:number;direction?:HortaVascularDirection}={}):HortaVessel{
    const s=String(source).trim(), t=String(target).trim();
    if(!s||!t||s===t) throw new Error('HORTA_INVALID_VESSEL_ENDPOINTS');
    const direction=options.direction??'outbound';
    const id=`artery:${s}->${t}:${direction}`;
    const existing=this.vessels.get(id); if(existing) return {...existing};
    const capacity=Number.isFinite(options.capacityBytes)&&Number(options.capacityBytes)>0?Math.floor(Number(options.capacityBytes)):1024*1024;
    const resistance=Number.isFinite(options.resistance)&&Number(options.resistance)>0?Number(options.resistance):1;
    const vessel:HortaVessel={id,source:s,target:t,direction,capacityBytes:Math.max(1,capacity),resistance,inFlightBytes:0,totalPulses:0,completedPulses:0,failedPulses:0,rejectedPulses:0,totalBytes:0,totalDurationMs:0,lastPressure:1,lastPerfusionIndex:1,lastThroughputBytesPerSecond:0};
    this.vessels.set(id,vessel); this.set(`vascular.vessel.${id}.state`,'HEALTHY'); return {...vessel};
  }

  /**
   * Registra uma função de cooperação dentro da mesma rede vascular.
   *
   * O vínculo é estrutural e observável; execução continua passando pelo
   * beginVascularPulse/beginSynergisticPulse, portanto não há PASS sintético.
   */
  ensureFunctionalLink(
    source: string,
    target: string,
    options: {
      role?: string;
      direction?: HortaVascularDirection;
      capacityBytes?: number;
      resistance?: number;
    } = {},
  ): HortaFunctionalLink {
    const vessel = this.ensureVessel(source, target, options);
    const id = `link:${vessel.id}:${options.role?.trim() || 'cooperation'}`;
    const existing = this.functionalLinks.get(id);
    if (existing) return { ...existing };

    const link: HortaFunctionalLink = {
      id,
      source: vessel.source,
      target: vessel.target,
      direction: vessel.direction,
      role: options.role?.trim() || 'cooperation',
      active: true,
      capacityBytes: vessel.capacityBytes,
      resistance: vessel.resistance,
      createdAt: Date.now(),
    };
    this.functionalLinks.set(id, link);
    this.set(`vascular.link.${id}.state`, 'ACTIVE');
    return { ...link };
  }

  getFunctionalLink(id: string): HortaFunctionalLink | undefined {
    const link = this.functionalLinks.get(id);
    return link ? { ...link } : undefined;
  }

  listFunctionalLinks(): HortaFunctionalLink[] {
    return [...this.functionalLinks.values()].map(link => ({ ...link }));
  }

  getVessel(id:string):HortaVessel|undefined{const v=this.vessels.get(id);return v?{...v}:undefined;}
  listVessels():HortaVessel[]{return [...this.vessels.values()].map(v=>({...v}));}

  beginVascularPulse(input:{source:string;target:string;direction?:HortaVascularDirection;bytes:number;correlationId?:string;messageId?:string;kind?:string;capability?:string;capacityBytes?:number;resistance?:number}):HortaVascularPulse{
    const bytes=Math.max(1,Math.floor(Number.isFinite(input.bytes)&&input.bytes>=0?input.bytes:0));
    const vessel=this.ensureVessel(input.source,input.target,{direction:input.direction,capacityBytes:input.capacityBytes,resistance:input.resistance});
    if((vessel.inFlightBytes+bytes)/vessel.capacityBytes>1){
      vessel.rejectedPulses++; this.vessels.set(vessel.id,vessel);
      // A rejected attempt is evidence too. It reserves no capacity.
      const at = Date.now();
      const rejected:HortaVascularPulse = {id:`pulse-${++this.vascularSequence}`,vesselId:vessel.id,source:vessel.source,target:vessel.target,
        direction:vessel.direction,bytes,correlationId:input.correlationId,messageId:input.messageId,kind:input.kind,capability:input.capability,startedAt:at};
      const error = new HortaBackpressureError(vessel.id,rejected.id);
      this.completedFlowLog.push({pulse:rejected,outcome:'rejected',durationMs:0,error:error.message});
      if(this.completedFlowLog.length>this.vascularMaxLog)this.completedFlowLog.shift();
      this.set(`vascular.vessel.${vessel.id}.state`,'BACKPRESSURED');
      throw error;
    }
    vessel.inFlightBytes+=bytes; vessel.totalPulses++; vessel.lastPulseAt=Date.now();
    const util=Math.min(1,vessel.inFlightBytes/vessel.capacityBytes); vessel.lastPressure=1-util; vessel.lastPerfusionIndex=vessel.lastPressure/vessel.resistance;
    this.vessels.set(vessel.id,vessel);
    const pulse:HortaVascularPulse={id:`pulse-${++this.vascularSequence}`,vesselId:vessel.id,source:vessel.source,target:vessel.target,direction:input.direction??'outbound',bytes,correlationId:input.correlationId,messageId:input.messageId,kind:input.kind,capability:input.capability,startedAt:Date.now()};
    this.activePulses.set(pulse.id,pulse); this.set(`vascular.pulse.${pulse.id}.state`,'started'); return {...pulse};
  }

  /** A correlated intention branches into the existing vascular authority, never a duplicate engine. */
  beginSynergisticPulse(input: {
    source: string; targets: string[]; bytes: number; direction?: HortaVascularDirection;
    correlationId?: string; messageId?: string; kind?: string; capability?: string; role?: string;
    capacityBytes?: number; resistance?: number;
  }): HortaSynergisticFlow {
    const source = String(input.source).trim();
    const targets = [...new Set((input.targets ?? []).map(target => String(target).trim()).filter(Boolean))];
    if (!source || targets.length === 0) throw new Error('HORTA_SYNERGY_ENDPOINTS_REQUIRED');
    if (targets.includes(source)) throw new Error('HORTA_SYNERGY_SELF_TARGET_FORBIDDEN');
    const id = `synergy-${++this.synergySequence}`;
    const flow: HortaSynergisticFlow = { id, source, targets, acceptedPulseIds: [], rejectedTargets: [],
      correlationId: input.correlationId, startedAt: Date.now(), status: 'accepted', phase: 'open', branches: [] };
    this.synergisticFlows.set(id, flow);
    for (const target of targets) {
      try {
        this.ensureFunctionalLink(source, target, { role: input.role ?? 'synergy', direction: input.direction,
          capacityBytes: input.capacityBytes, resistance: input.resistance });
        const pulse = this.beginVascularPulse({ source, target, direction: input.direction, bytes: input.bytes,
          correlationId: input.correlationId, messageId: input.messageId, kind: input.kind,
          capability: input.capability, capacityBytes: input.capacityBytes, resistance: input.resistance });
        flow.acceptedPulseIds.push(pulse.id);
        // An observer is allowed to complete a pulse before begin returns. Reconcile actual retained evidence.
        const terminal = this.completedFlowLog.find(e => e.pulse.id === pulse.id);
        const observed = this.activePulses.has(pulse.id) ? 'started' : terminal?.outcome === 'completed' || terminal?.outcome === 'failed'
          ? terminal.outcome : 'unconfirmed';
        flow.branches.push({target, pulseId: pulse.id, status: observed, observedAt: terminal ? pulse.startedAt + terminal.durationMs : pulse.startedAt,
          ...(terminal?.error ? {error: terminal.error} : {})});
        if (observed === 'started') this.pulseToSynergy.set(pulse.id, id);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        flow.rejectedTargets.push({ target, error: detail });
        flow.branches.push({ target, status: 'rejected', error: detail, observedAt: Date.now(), ...(error instanceof HortaBackpressureError?{pulseId:error.pulseId}:{}) });
      }
    }
    this.updateSynergyFruit(flow);
    this.set(`vascular.synergy.${id}.acceptedTargets`, flow.acceptedPulseIds.length);
    this.set(`vascular.synergy.${id}.rejectedTargets`, flow.rejectedTargets.length);
    return this.copySynergy(flow);
  }

  private copySynergy(flow: HortaSynergisticFlow): HortaSynergisticFlow {
    return { ...flow, targets: [...flow.targets], acceptedPulseIds: [...flow.acceptedPulseIds],
      rejectedTargets: flow.rejectedTargets.map(item => ({...item})), branches: flow.branches.map(item => ({...item})) };
  }

  private updateSynergyFruit(flow: HortaSynergisticFlow): void {
    const open = flow.branches.length < flow.targets.length || flow.branches.some(branch => branch.status === 'started');
    const allCompleted = flow.branches.length === flow.targets.length && flow.branches.every(branch => branch.status === 'completed');
    const allAccepted = flow.branches.every(branch => branch.status === 'started' || branch.status === 'completed');
    flow.phase = open ? 'open' : 'closed';
    flow.status = !flow.acceptedPulseIds.length ? 'rejected' : allCompleted ? 'completed' : allAccepted && open ? 'accepted' : 'partial';
    this.set(`vascular.synergy.${flow.id}.state`, flow.status);
    this.set(`vascular.synergy.${flow.id}.phase`, flow.phase);
  }

  completeSynergisticPulse(flowId: string, outcome: Exclude<HortaVascularOutcome,'started'|'rejected'>, error?: string): HortaSynergisticFlow | undefined {
    const flow = this.synergisticFlows.get(flowId);
    if (!flow) return;
    // Only in-flight branches receive a terminal event; already observed failure cannot be overwritten.
    for (const branch of flow.branches) if (branch.status === 'started' && branch.pulseId) {
      this.completeVascularPulse(branch.pulseId, outcome, error);
    }
    return this.copySynergy(flow);
  }

  getSynergisticFlow(id: string): HortaSynergisticFlow | undefined {
    const flow = this.synergisticFlows.get(id); return flow ? this.copySynergy(flow) : undefined;
  }

  listSynergisticFlows(): HortaSynergisticFlow[] {
    return [...this.synergisticFlows.values()].map(flow => this.copySynergy(flow));
  }

  /** A dual relationship and its third element (observed fruit), in the exact correlation scope. */
  getRelationCycle(source: string, target: string, correlationId: string): HortaRelationCycle {
    source = source.trim(); target = target.trim(); correlationId = correlationId.trim();
    if (!source || !target || source === target || !correlationId) throw new Error('HORTA_RELATION_IDENTITY_REQUIRED');
    const matches = (s: string, t: string) => (s===source && t===target) || (s===target && t===source);
    const observations: HortaRelationObservation[] = [];
    for (const pulse of this.activePulses.values()) if (pulse.correlationId === correlationId && matches(pulse.source,pulse.target)) {
      observations.push({pulseId:pulse.id,source:pulse.source,target:pulse.target,direction:pulse.direction,kind:pulse.kind,messageId:pulse.messageId,outcome:'started',observedAt:pulse.startedAt});
    }
    for (const entry of this.completedFlowLog) if (entry.pulse.correlationId === correlationId && matches(entry.pulse.source,entry.pulse.target)) {
      const p = entry.pulse;
      observations.push({pulseId:p.id,source:p.source,target:p.target,direction:p.direction,kind:p.kind,messageId:p.messageId,outcome:entry.outcome,
        observedAt:p.startedAt+entry.durationMs,...(entry.error?{error:entry.error}:{})});
    }
    for (const flow of this.synergisticFlows.values()) if (flow.correlationId === correlationId) {
      for (const branch of flow.branches) if (branch.status==='rejected' && matches(flow.source,branch.target) && !observations.some(o=>branch.pulseId && o.pulseId===branch.pulseId)) {
        observations.push({flowId:flow.id,pulseId:branch.pulseId,source:flow.source,target:branch.target,outcome:'rejected',observedAt:branch.observedAt,error:branch.error});
      }
    }
    const outbound = observations.filter(o => o.source===source && o.target===target);
    const returned = observations.filter(o => o.source===target && o.target===source);
    const forwardCompleted = outbound.filter(o => o.outcome==='completed').length;
    const returnCompleted = returned.filter(o => o.outcome==='completed').length;
    const state: HortaRelationCycle['fruit']['state'] = observations.length===0 ? 'NO_OBSERVED_PULSE'
      : observations.some(o=>o.outcome!=='completed' || o.kind==='error') ? 'INCOMPLETE_OR_FAILED'
      : !outbound.length || !returned.length ? 'ONE_DIRECTION_OBSERVED' : 'RECIPROCAL_COMPLETED';
    let firstObservedAt:number|null = null, lastObservedAt:number|null = null;
    for(const observation of observations) {
      firstObservedAt=firstObservedAt===null?observation.observedAt:Math.min(firstObservedAt,observation.observedAt);
      lastObservedAt=lastObservedAt===null?observation.observedAt:Math.max(lastObservedAt,observation.observedAt);
    }
    return {source,target,correlationId,outbound,return:returned,
      structuralLinks:this.listFunctionalLinks().filter(link=>matches(link.source,link.target)),
      fruit:{state,forwardCompleted,returnCompleted,scope:'CIRCULATION_ONLY'},genealogy:RELATIONAL_GENEALOGY.map(chain=>({...chain})),
      stages:[{stage:'beginning',state:observations.length?'OBSERVED':'NOT_OBSERVED',observations:observations.length},
        {stage:'middle',state:!observations.length?'NOT_OBSERVED':observations.some(o=>o.outcome==='started')?'IN_FLIGHT':'RETAINED_TERMINAL_EVIDENCE',observations:observations.length},
        {stage:'fruit',state,observations:forwardCompleted+returnCompleted}],
      dimensions:{scale:'PROCESS_LOCAL_N01',height:['pulse','relation','HortaCore'],length:{source,target},
        depth:RELATIONAL_GENEALOGY.map(chain=>chain.rule),temporal:{firstObservedAt,lastObservedAt,historyComplete:false,windowLimit:this.vascularMaxLog}},
      storageScope:'PROCESS_LOCAL_RETAINED_WINDOW',historyComplete:false};
  }

  completeVascularPulse(pulseId:string,outcome:Exclude<HortaVascularOutcome,'started'|'rejected'>,error?:string):HortaVascularPulse|undefined{
    const pulse=this.activePulses.get(pulseId); if(!pulse)return;
    const vessel=this.vessels.get(pulse.vesselId); if(!vessel){this.activePulses.delete(pulseId);return;}
    const duration=Math.max(0,Date.now()-pulse.startedAt);
    vessel.inFlightBytes=Math.max(0,vessel.inFlightBytes-pulse.bytes); vessel.totalBytes+=pulse.bytes; vessel.totalDurationMs+=duration;
    if(outcome==='completed') vessel.completedPulses++; else vessel.failedPulses++;
    vessel.lastThroughputBytesPerSecond=duration>0?pulse.bytes/(duration/1000):pulse.bytes;
    const util=Math.min(1,vessel.inFlightBytes/vessel.capacityBytes); vessel.lastPressure=1-util; vessel.lastPerfusionIndex=vessel.lastPressure/vessel.resistance;
    this.vessels.set(vessel.id,vessel); this.activePulses.delete(pulseId);
    this.completedFlowLog.push({pulse:{...pulse},outcome,durationMs:duration,...(error?{error}:{})});
    if(this.completedFlowLog.length>this.vascularMaxLog)this.completedFlowLog.shift();
    const synergyId = this.pulseToSynergy.get(pulseId);
    if (synergyId) {
      this.pulseToSynergy.delete(pulseId);
      const flow = this.synergisticFlows.get(synergyId);
      const branch = flow?.branches.find(item => item.pulseId === pulseId);
      if (flow && branch?.status === 'started') {
        branch.status = outcome; branch.observedAt = pulse.startedAt + duration;
        if(error) branch.error = error;
        this.updateSynergyFruit(flow);
      }
    }
    this.set(`vascular.pulse.${pulse.id}.state`,outcome); if(error)this.set(`vascular.pulse.${pulse.id}.error`,error); return {...pulse};
  }

  vascularHealth():HortaVascularHealth{
    const vs=this.listVessels(), active=this.activePulses.size;
    const inFlightBytes=vs.reduce((s,v)=>s+v.inFlightBytes,0), totalPulses=vs.reduce((s,v)=>s+v.totalPulses,0), completedPulses=vs.reduce((s,v)=>s+v.completedPulses,0), failedPulses=vs.reduce((s,v)=>s+v.failedPulses,0), rejectedPulses=vs.reduce((s,v)=>s+v.rejectedPulses,0);
    const utilization=vs.length?vs.reduce((s,v)=>s+v.inFlightBytes/v.capacityBytes,0)/vs.length:0;
    const pressure=vs.length?vs.reduce((s,v)=>s+v.lastPressure,0)/vs.length:1;
    const perfusionIndex=vs.length?vs.reduce((s,v)=>s+v.lastPerfusionIndex,0)/vs.length:1;
    const totalBytes=vs.reduce((s,v)=>s+v.totalBytes,0), totalDurationMs=vs.reduce((s,v)=>s+v.totalDurationMs,0);
    return {status:pressure<0.1?'DEGRADED':'HEALTHY',vesselCount:vs.length,activePulses:active,inFlightBytes,totalPulses,completedPulses,failedPulses,rejectedPulses,utilization,pressure,perfusionIndex,throughputBytesPerSecond:totalDurationMs?totalBytes/(totalDurationMs/1000):0};
  }

  getVascularFlowLog(){return this.completedFlowLog.map(e=>({pulse:{...e.pulse},outcome:e.outcome,durationMs:e.durationMs,...(e.error?{error:e.error}:{})}));}

  clear(): void {
    this.data.clear();
    this.observers.clear();
    this.allObservers.clear();
    this.changeLog.length = 0;
    this.vessels.clear(); this.activePulses.clear(); this.completedFlowLog.length = 0;
    this.functionalLinks.clear(); this.synergisticFlows.clear(); this.pulseToSynergy.clear(); this.synergySequence = 0;
    this.sequence = 0; this.vascularSequence = 0;
  }
}

export const hortaCore = new HortaCore();
