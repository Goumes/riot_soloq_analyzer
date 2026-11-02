"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type SetStateAction,
} from "react";
import { api, registerWorkspaceFlusher } from "./api";
import { WorkspaceStore } from "./workspace-store";
import type { Workspace, WorkspaceKey } from "../domain/workspace";

const Context = createContext<WorkspaceStore | null>(null);
export function WorkspaceProvider({
  profileId,
  initial,
  children,
}: {
  profileId: string;
  initial?: Workspace;
  children: ReactNode;
}) {
  const [store] = useState(
    () =>
      new WorkspaceStore(initial || {}, (key, value) =>
        api(
          "/api/workspace",
          { method: "PATCH", body: JSON.stringify({ key, value }) },
          profileId,
        ),
      ),
  );
  useEffect(() => {
    const unregister = registerWorkspaceFlusher(() => store.flush());
    const persist = () => {
      if (document.visibilityState === "hidden")
        void store.flush().catch(() => {});
    };
    const preventLoss = (event: BeforeUnloadEvent) => {
      if (store.status !== "saved") {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    document.addEventListener("visibilitychange", persist);
    window.addEventListener("beforeunload", preventLoss);
    return () => {
      unregister();
      document.removeEventListener("visibilitychange", persist);
      window.removeEventListener("beforeunload", preventLoss);
      void store.flush().catch(() => {});
    };
  }, [store]);
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
function useStore() {
  const store = useContext(Context);
  if (!store) throw new Error("Falta el espacio de trabajo de la cuenta.");
  return store;
}
export function useWorkspaceHas(key: WorkspaceKey) {
  const store = useStore();
  return useSyncExternalStore(
    store.subscribe,
    () => store.get(key) !== undefined,
    () => false,
  );
}
export function useWorkspaceState<K extends WorkspaceKey>(
  key: K,
  fallback: NonNullable<Workspace[K]>,
) {
  const store = useStore();
  const initial = useRef(fallback);
  const value = useSyncExternalStore(
    store.subscribe,
    () => store.get(key) ?? initial.current,
    () => initial.current,
  ) as NonNullable<Workspace[K]>;
  const set = useCallback(
    (next: SetStateAction<NonNullable<Workspace[K]>>) => {
      const current = store.get(key) ?? initial.current;
      store.set(
        key,
        typeof next === "function"
          ? (next as (old: typeof current) => typeof current)(current)
          : next,
      );
    },
    [store, key],
  );
  return [value, set] as const;
}
export function WorkspaceStatus() {
  const store = useStore();
  const status = useSyncExternalStore(
    store.subscribe,
    () => store.status,
    () => "saved",
  );
  return status === "error" ? (
    <button
      className="text-link red"
      onClick={() => void store.flush().catch(() => {})}
    >
      Reintentar guardado
    </button>
  ) : (
    <span className="sync-status" role="status">
      <span />
      {status === "saving" ? "Guardando cambios…" : "Cambios guardados"}
    </span>
  );
}
