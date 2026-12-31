/**
 * nervoVago — fachada de observabilidade sobre o EventBus REAL do N01.
 * NÃO é um segundo bus. NÃO substitui src/core/EventBus.ts.
 * Compõe: delega publicação/assinatura ao EventBus real e mantém
 * histórico em memória para auditoria.
 */

import { EventBus as RealEventBus } from './EventBus.ts';

type Listener = (data: any) => void;
type Unsubscribe = () => void;

interface HistoryEntry {
  event: string;
  data: any;
  timestamp: number;
}

class NervoVagoFacade {
  private history: HistoryEntry[] = [];
  private readonly maxHistory = 1000;
  private readonly bus: any;
  private readonly subscriptions = new Map<string, Map<Listener, Set<Unsubscribe>>>();

  constructor(bus: any) {
    this.bus = bus;
  }

  async emit(event: string, data?: any): Promise<void> {
    this.history.push({ event, data, timestamp: Date.now() });
    if (this.history.length > this.maxHistory) this.history.shift();
    if (typeof this.bus.publish === 'function') await this.bus.publish(event, data);
    else if (typeof this.bus.emit === 'function') await this.bus.emit(event, data);
    else throw new Error('EventBus real não expõe publish/emit');
  }

  on(event: string, listener: Listener): Unsubscribe {
    // The actual bus returns a precise unsubscribe callback. Never fall back
    // to deleting a whole topic, because other owners may share it.
    const register = typeof this.bus.subscribe === 'function' ? this.bus.subscribe.bind(this.bus) : this.bus.on?.bind(this.bus);
    if (!register) throw new Error('EventBus real não expõe subscribe/on');
    const unsub = register(event, listener);
    if (typeof unsub !== 'function') throw new Error('EVENT_PRECISE_UNSUBSCRIBE_REQUIRED');
    const byListener = this.subscriptions.get(event) ?? new Map<Listener,Set<Unsubscribe>>();
    const own = byListener.get(listener) ?? new Set<Unsubscribe>();
    let active=true;
    const release=()=>{
      if(!active)return;active=false;unsub();own.delete(release);
      if(!own.size)byListener.delete(listener);
      if(!byListener.size)this.subscriptions.delete(event);
    };
    own.add(release);byListener.set(listener,own);this.subscriptions.set(event,byListener);
    return release;
  }

  off(event: string, listener: Listener): void {
    for(const release of [...(this.subscriptions.get(event)?.get(listener)??[])])release();
  }

  getHistory(): HistoryEntry[] { return [...this.history]; }

  getRegisteredEvents(): string[] {
    return Array.from(new Set(this.history.map(h => h.event)));
  }
}

const realBus = RealEventBus;

export const nervoVago = new NervoVagoFacade(realBus);
