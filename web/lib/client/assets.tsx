"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export function riotAssetUrl(path: string) {
  const local = typeof document === "undefined" ? null : document.querySelector<HTMLMetaElement>('meta[name="soloq-riot-assets"]');
  return `${local?.content ?? "https://ddragon.leagueoflegends.com"}${path}`;
}
const Context = createContext({
  list: [] as string[],
  patch: undefined as string | undefined,
});
let versions: Promise<string[]> | undefined;
export function AssetProvider({
  patch,
  children,
}: {
  patch?: string;
  children: ReactNode;
}) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    versions ??= fetch(
      riotAssetUrl("/api/versions.json"),
      { signal: AbortSignal.timeout(5000) },
    )
      .then((response) => {
        if (!response.ok) throw new Error("Catálogo no disponible");
        return response.json();
      })
      .then((value) => {
        if (!Array.isArray(value)) throw new Error("Catálogo inválido");
        return value.filter(
          (version): version is string =>
            typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version),
        );
      })
      .catch(() => {
        versions = undefined;
        return [];
      });
    void versions.then((entries) => {
      if (active) setList(entries);
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <Context.Provider value={{ list, patch }}>{children}</Context.Provider>
  );
}
export function useAssetVersion(matchPatch?: string) {
  const { list, patch } = useContext(Context);
  const prefix = matchPatch || patch;
  return (
    list.find(
      (value) => prefix && (value === prefix || value.startsWith(`${prefix}.`)),
    ) ??
    list[0] ??
    null
  );
}

type Catalog = "item" | "summoner" | "runesReforged";
type Asset = { name: string; url: string | null };
type CatalogRow = {
  id?: number;
  key?: string;
  name?: string;
  icon?: string;
  image?: { full: string };
};
const catalogs = new Map<string, Promise<Map<number, Asset>>>();

function catalog(version: string, kind: Catalog) {
  const cacheKey = `${version}/${kind}`;
  const cached = catalogs.get(cacheKey);
  if (cached) return cached;
  const request = fetch(riotAssetUrl(`/cdn/${version}/data/es_ES/${kind}.json`), {
    signal: AbortSignal.timeout(7000),
  })
    .then((response) => {
      if (!response.ok) throw new Error("Catálogo no disponible");
      return response.json();
    })
    .then((payload) => {
      const entries: [string, CatalogRow][] =
        kind === "runesReforged"
          ? (payload as { slots: { runes: CatalogRow[] }[] }[]).flatMap(
              ({ slots }) =>
                (slots[0]?.runes ?? []).map((row): [string, CatalogRow] => [
                  String(row.id),
                  row,
                ]),
            )
          : Object.entries(
              (payload as { data: Record<string, CatalogRow> }).data,
            );
      const data = new Map<number, Asset>();
      for (const [key, row] of entries) {
        const id = Number(kind === "summoner" ? (row.key ?? key) : key);
        if (!Number.isSafeInteger(id) || typeof row.name !== "string") continue;
        const path = kind === "runesReforged" ? row.icon : row.image?.full;
        const safe = path && /^(?:[\w-]+\/)*[\w-]+\.png$/i.test(path);
        const url = safe
          ? kind === "runesReforged"
            ? riotAssetUrl(`/cdn/img/${path}`)
            : riotAssetUrl(`/cdn/${version}/img/${kind === "summoner" ? "spell" : "item"}/${path}`)
          : null;
        data.set(id, { name: row.name, url });
      }
      return data;
    })
    .catch(() => {
      if (catalogs.get(cacheKey) === request) catalogs.delete(cacheKey);
      return new Map<number, Asset>();
    });
  if (catalogs.size >= 30) catalogs.delete(catalogs.keys().next().value!);
  catalogs.set(cacheKey, request);
  return request;
}

export function useAssetCatalog(
  kind: Catalog,
  version: string | null,
  enabled: boolean,
) {
  const [state, setState] = useState<{
    version: string;
    entries: Map<number, Asset>;
  } | null>(null);
  useEffect(() => {
    if (!version || !enabled) return;
    let active = true;
    void catalog(version, kind).then((entries) => {
      if (active) setState({ version, entries });
    });
    return () => {
      active = false;
    };
  }, [enabled, kind, version]);
  return enabled && state?.version === version ? state.entries : null;
}

export function AssetImage({
  url,
  label,
  fallback,
}: {
  url: string | null;
  label: string;
  fallback: ReactNode;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return url && failed !== url ? (
    <img
      src={url}
      title={label}
      alt={label}
      loading="lazy"
      onError={() => setFailed(url)}
    />
  ) : (
    <span className="item-fallback" role="img" aria-label={label} title={label}>
      {fallback}
    </span>
  );
}

export function itemUrl(version: string | null, id: number) {
  return version ? riotAssetUrl(`/cdn/${version}/img/item/${id}.png`) : null;
}

export function profileIconUrl(version: string | null, id: number | undefined) {
  return version && id ? riotAssetUrl(`/cdn/${version}/img/profileicon/${id}.png`) : null;
}
