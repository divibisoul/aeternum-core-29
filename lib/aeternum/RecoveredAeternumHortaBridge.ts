import { hortaCore, type HortaCore } from "../../src/core/hortaCore";
import { aeternumHortaCore, type AeternumHortaCore, type HortaChange } from "./HortaCore";

type BridgeMode = "DISCONNECTED" | "SHARED_AUTHORITY" | "MIRROR";

/** Compatibility bridge; shared authorities are recognized instead of mirrored recursively. */
export class RecoveredAeternumHortaBridge {
  private connected = false;
  private sharedAuthority = false;
  private unsubscribe: (() => void) | null = null;
  private mirroredChanges = 0;

  constructor(
    private readonly source: AeternumHortaCore = aeternumHortaCore,
    private readonly target: HortaCore = hortaCore,
  ) {}

  connect(): void {
    if (this.connected) return;
    this.connected = true;
    if (this.source.isBackedBy(this.target)) {
      this.sharedAuthority = true;
      this.target.set("continuity.recovered.aeternum.bridge", this.status());
      return;
    }
    this.sharedAuthority = false;
    for (const [key, value] of Object.entries(this.source.snapshot())) {
      this.mirror({ key, oldValue: undefined, newValue: value, timestamp: Date.now(), sequence: 0 });
    }
    this.unsubscribe = this.source.observeAll((change) => this.mirror(change));
    this.target.set("continuity.recovered.aeternum.bridge", this.status());
  }

  disconnect(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.connected = false;
    this.sharedAuthority = false;
    this.target.set("continuity.recovered.aeternum.bridge", this.status());
  }

  status(): { connected: boolean; mode: BridgeMode; mirroredChanges: number; sourceKeys: number; targetKeys: number } {
    return {
      connected: this.connected,
      mode: !this.connected ? "DISCONNECTED" : this.sharedAuthority ? "SHARED_AUTHORITY" : "MIRROR",
      mirroredChanges: this.mirroredChanges,
      sourceKeys: this.source.keys().length,
      targetKeys: this.target.keys().length,
    };
  }

  private mirror(change: HortaChange): void {
    if (this.sharedAuthority) return;
    this.mirroredChanges += 1;
    this.target.set("continuity.recovered.aeternum.state." + change.key, change.newValue);
    this.target.set("continuity.recovered.aeternum.lastChange", {
      key: change.key,
      sourceSequence: change.sequence,
      timestamp: change.timestamp,
      mirroredAt: Date.now(),
    });
  }
}

export const recoveredAeternumHortaBridge = new RecoveredAeternumHortaBridge();
