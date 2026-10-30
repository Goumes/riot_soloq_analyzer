import type { Workspace, WorkspaceKey } from "../domain/workspace.ts";

type Writer = (key: WorkspaceKey, value: unknown) => Promise<unknown>;
/** Serial batches retain failed and newer edits, with an immutable account owner. */
export class WorkspaceStore {
  private values: Workspace;
  private pending = new Map<WorkspaceKey, unknown>();
  private listeners = new Set<() => void>();
  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  status: "saved" | "saving" | "error" = "saved";
  constructor(
    initial: Workspace,
    private write: Writer,
  ) {
    this.values = { ...initial };
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  get<K extends WorkspaceKey>(key: K): Workspace[K] {
    return this.values[key];
  }
  private emit() {
    this.listeners.forEach((listener) => listener());
  }
  set<K extends WorkspaceKey>(key: K, value: Workspace[K]) {
    if (Object.is(this.values[key], value)) return;
    this.values = { ...this.values, [key]: value };
    this.pending.set(key, value);
    this.status = "saving";
    this.emit();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.flush().catch(() => {});
    }, 250);
  }
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.running) {
      await this.running;
      if (this.pending.size) await this.flush();
      return;
    }
    if (!this.pending.size) return;
    const run = async () => {
      while (this.pending.size) {
        const batch = [...this.pending];
        this.pending.clear();
        const results = await Promise.allSettled(
          batch.map(([key, value]) =>
            Promise.resolve().then(() => this.write(key, value)),
          ),
        );
        let failed = false;
        results.forEach((result, index) => {
          if (result.status !== "rejected") return;
          const [key, value] = batch[index];
          if (!this.pending.has(key)) this.pending.set(key, value);
          failed = true;
        });
        if (failed) {
          this.status = "error";
          this.emit();
          throw new Error(
            "No se pudieron guardar los últimos cambios. Reintenta antes de cambiar de cuenta.",
          );
        }
      }
      this.status = "saved";
      this.emit();
    };
    this.running = run();
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }
}
