"use client";

import { Backpack, Sparkles } from "lucide-react";
import {
  AssetImage,
  itemUrl,
  useAssetCatalog,
  useAssetVersion,
} from "@/lib/client/assets";
import type { MatchSummary } from "@/lib/domain/types";

const validId = (id: unknown): id is number =>
  typeof id === "number" && Number.isSafeInteger(id) && id > 0;

export function MatchLoadout({ match }: { match: MatchSummary }) {
  const version = useAssetVersion(match.patch);
  const items = (match.items ?? []).filter(validId);
  const rawSpells = match.summoner_spells;
  const spells = (
    Array.isArray(rawSpells)
      ? rawSpells
      : [rawSpells?.spell1, rawSpells?.spell2]
  ).filter(validId);
  const keystone = validId(match.keystone_id) ? match.keystone_id : null;
  const itemCatalog = useAssetCatalog("item", version, items.length > 0);
  const spellCatalog = useAssetCatalog("summoner", version, spells.length > 0);
  const runeCatalog = useAssetCatalog(
    "runesReforged",
    version,
    keystone !== null,
  );
  const rune = keystone === null ? null : runeCatalog?.get(keystone);

  if (!items.length && !spells.length && keystone === null)
    return (
      <p className="muted">
        No se guardaron los objetos, hechizos ni runas de esta partida.
      </p>
    );

  return (
    <div className="match-loadout">
      {items.length > 0 && (
        <div>
          <h3>
            <Backpack size={15} aria-hidden="true" /> Objetos finales
          </h3>
          <ul className="item-build loadout-icons">
            {items.map((id, index) => {
              const item = itemCatalog?.get(id);
              return (
                <li key={`${id}-${index}`}>
                  <AssetImage
                    url={item?.url ?? itemUrl(version, id)}
                    label={item?.name ?? `Objeto ${id}`}
                    fallback={id}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {(spells.length > 0 || keystone !== null) && (
        <div>
          <h3>
            <Sparkles size={15} aria-hidden="true" /> Hechizos y runa clave
          </h3>
          <ul className="loadout-perks">
            {spells.map((id, index) => {
              const spell = spellCatalog?.get(id);
              const label = spell?.name ?? `Hechizo ${id}`;
              return (
                <li key={`${id}-${index}`}>
                  <AssetImage
                    url={spell?.url ?? null}
                    label={label}
                    fallback={id}
                  />
                  <span aria-hidden="true">{label}</span>
                </li>
              );
            })}
            {keystone !== null && (
              <li className="loadout-rune">
                <AssetImage
                  url={rune?.url ?? null}
                  label={rune?.name ?? `Runa ${keystone}`}
                  fallback={keystone}
                />
                <span aria-hidden="true">
                  {rune?.name ?? `Runa ${keystone}`}
                </span>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
