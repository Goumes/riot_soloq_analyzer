"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const CDN = "https://ddragon.leagueoflegends.com/cdn";
const Context = createContext<string | null>(null);
let versions: Promise<string[]> | undefined;
export function AssetProvider({
  patch,
  children,
}: {
  patch?: string;
  children: ReactNode;
}) {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    versions ??= fetch(
      "https://ddragon.leagueoflegends.com/api/versions.json",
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
    void versions.then((list) => {
      if (active)
        setVersion(
          list.find((value) => patch && value.startsWith(`${patch}.`)) ||
            list[0] ||
            null,
        );
    });
    return () => {
      active = false;
    };
  }, [patch]);
  return <Context.Provider value={version}>{children}</Context.Provider>;
}
export function useAssetVersion() {
  return useContext(Context);
}
export function championArtwork(champion: unknown) {
  return typeof champion === "string" && /^[A-Za-z0-9]+$/.test(champion)
    ? `${CDN}/img/champion/splash/${champion}_0.jpg`
    : null;
}
export function ItemIcon({ id }: { id: number }) {
  const version = useAssetVersion();
  const [failed, setFailed] = useState<string | null>(null);
  const url = version ? `${CDN}/${version}/img/item/${id}.png` : null;
  return url && failed !== url ? (
    // eslint-disable-next-line @next/next/no-img-element -- Riot serves these small icons directly.
    <img
      src={url}
      title={`Objeto ${id}`}
      alt={`Objeto ${id}`}
      loading="lazy"
      onError={() => setFailed(url)}
    />
  ) : (
    <span className="item-fallback" title={`Objeto ${id}`}>
      {id}
    </span>
  );
}
