import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { readFileSync } from "node:fs";
import { PROFILE_HEADER } from "../lib/domain/profiles";
import { RANK_GAP_DAYS, RANK_SOURCE } from "../lib/domain/rank";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer";
import type { Player } from "../lib/domain/types";

const player: Player = {
  riot_id: "Ranked#TEST",
  puuid: "ranked-profile-puuid",
  platform: "euw1",
  regional_routing: "europe",
};
const freshPlayer = {
  ...player,
  riot_id: "Unranked#TEST",
  puuid: "unranked-profile-puuid",
};
const populatedLabel = "Trayectoria de prueba";
const emptyLabel = "Cuenta de prueba sin observaciones";
const soloId = "EUW1_9100261";
const flexId = "EUW1_9100262";
const fixture = JSON.parse(
  readFileSync(
    new URL("../tests/fixtures/riot-parity.json", import.meta.url),
    "utf8",
  ),
);

test.use({ timezoneId: "UTC" });

function snapshot(
  observed_at: string,
  rank: string,
  soloLp: number,
  wins: number,
  flexLp?: number,
  tier = "GOLD",
) {
  const entries = [
    {
      queueType: "RANKED_SOLO_5x5",
      tier,
      rank,
      leaguePoints: soloLp,
      wins,
      losses: 5,
    },
  ];
  if (flexLp !== undefined)
    entries.push({
      queueType: "RANKED_FLEX_SR",
      tier: "PLATINUM",
      rank: "IV",
      leaguePoints: flexLp,
      wins,
      losses: 3,
    });
  return { observed_at, source: RANK_SOURCE, entries };
}

async function rankedMatch(id: string, queue: number, hour: number) {
  const match = structuredClone(fixture.raw_match);
  const starts = Date.UTC(2026, 10, 18, hour);
  match.metadata.matchId = id;
  const participant = match.info.participants.find(
    (entry: { puuid: string }) => entry.puuid === fixture.puuid,
  );
  Object.assign(participant, {
    puuid: player.puuid,
    profileIcon: 29,
    item0: 3031,
    summoner1Id: 4,
    perks: {
      styles: [{ description: "primaryStyle", selections: [{ perk: 8005 }] }],
    },
  });
  match.info.queueId = queue;
  match.info.gameCreation = match.info.gameStartTimestamp = starts;
  match.info.gameEndTimestamp = starts + match.info.gameDuration * 1000;
  return normalizeRiotMatch(match, null, player);
}

async function createProfile(request: APIRequestContext, populated: boolean) {
  const { observed_at, entries } = snapshot(
    "2026-11-17T12:00:00Z",
    "III",
    0,
    7,
    34,
  );
  const document = {
    schema_version: 3,
    player: populated ? player : freshPlayer,
    matches: populated
      ? await Promise.all([
          rankedMatch(soloId, 420, 10),
          rankedMatch(flexId, 440, 14),
        ])
      : [],
    rank_history: populated
      ? [
          snapshot("2026-04-27T12:00:00Z", "I", 123, 4, undefined, "MASTER"),
          snapshot("2026-05-04T12:00:00Z", "IV", 19, 5),
          snapshot("2026-11-15T12:00:00Z", "III", 58, 6, 20),
          { observed_at, entries },
          snapshot("2026-11-19T12:00:00Z", "II", 14, 8, 55),
        ]
      : [],
  };
  const response = await request.post("/api/profiles", {
    data: {
      label: populated ? populatedLabel : emptyLabel,
      role: "BOTTOM",
      document,
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).id as string;
}

async function chooseProfile(page: Page, label: string) {
  const sidebar = page.locator(".sidebar");
  const openMenu = page.getByRole("button", {
    name: "Abrir menú",
    exact: true,
  });
  if (
    (await openMenu.isVisible()) &&
    !(await sidebar.evaluate((element) => element.classList.contains("open")))
  )
    await openMenu.click();
  await page
    .getByRole("button", { name: /Cuenta activa:.*Cambiar cuenta/ })
    .click();
  await page.getByRole("menuitemradio").filter({ hasText: label }).click();
  await expect(
    page.getByRole("button", {
      name: /Cuenta activa:.*Cambiar cuenta/,
      includeHidden: true,
    }),
  ).toContainText(label);
}

test.afterEach(async ({ request }) => {
  await request.post("/api/profiles/selection", { data: { id: "default" } });
});

test("rank trajectory supports division changes, queue and date filters, keyboard and a narrow account switch", async ({
  page,
  request,
}) => {
  const populatedId = await createProfile(request, true);
  const emptyId = await createProfile(request, false);
  const selection = await request.post("/api/profiles/selection", {
    data: { id: populatedId },
  });
  expect(selection.ok()).toBeTruthy();
  await page.clock.setFixedTime(new Date("2026-11-21T12:00:00Z"));
  await page.route(
    "**/ddragon.leagueoflegends.com/api/versions.json",
    (route) => route.fulfill({ json: ["16.22.1", "16.21.1"] }),
  );
  await page.route("**/16.21.1/data/es_ES/item.json", (route) =>
    route.fulfill({ json: { data: { "3031": { name: "Filo infinito" } } } }),
  );
  await page.route("**/16.21.1/data/es_ES/summoner.json", (route) =>
    route.fulfill({
      json: { data: { SummonerFlash: { key: "4", name: "Destello" } } },
    }),
  );
  await page.route("**/16.21.1/data/es_ES/runesReforged.json", (route) =>
    route.fulfill({
      json: [
        {
          slots: [
            {
              runes: [
                {
                  id: 8005,
                  key: "PressTheAttack",
                  name: "Ataque intensificado",
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  await page.route("**/cdn/16.21.1/img/item/3031.png", (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.goto("/#evolution");
  await page
    .getByRole("button", { name: "Visión general", exact: true })
    .click();

  const rank = page.locator(".rank-trajectory");
  const stats = rank.locator(".rank-statistics");
  const queue = rank.getByLabel("Cola de ranked");
  const season = rank.getByLabel("Temporada de ranked");
  const range = rank.getByLabel("Intervalo de rango");
  const observations = rank.getByLabel("Observación que quieres revisar");
  const selected = rank.locator(".rank-selection");
  const coverage = rank.getByText("Tramos sin continuidad (2)", {
    exact: true,
  });
  await expect(rank.getByRole("heading", { name: "Rango y LP" })).toBeVisible();
  await expect(rank.locator(".rank-chart")).toBeVisible();
  await expect(stats).toContainText("Oro II · 14 LP");
  await expect(
    stats.locator('img[src="/riot/ranks/gold.webp"]').first(),
  ).toBeVisible();
  expect(
    await stats
      .locator('img[src="/riot/ranks/gold.webp"]')
      .first()
      .evaluate((image) => (image as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);
  await expect(rank.locator(".recharts-area-area")).toBeVisible();
  await expect(rank.locator(".rank-point-riot")).toHaveCount(4);
  await expect(rank.locator(".rank-point-backup")).toBeVisible();
  const bands = rank.locator(
    ".rank-coverage-band .recharts-reference-area-rect",
  );
  await expect(bands).toHaveCount(2);
  await expect(bands.last()).toBeVisible();
  await expect(stats).toContainText(
    "Intervalo que cruza un reinicio anunciado por Riot",
  );
  await coverage.press("Enter");
  const gap = rank
    .getByRole("listitem")
    .filter({ hasText: `Más de ${RANK_GAP_DAYS} días entre observaciones` });
  await expect(gap).toBeVisible();
  await expect(gap).toContainText("4/5/26");
  await expect(gap).toContainText("15/11/26");
  await expect(
    rank.getByRole("listitem").filter({
      hasText: "Intervalo que cruza un reinicio anunciado por Riot",
    }),
  ).toBeVisible();

  await season.selectOption("2026-3");
  await expect(stats).toContainText("Oro III → Oro II");
  await expect(bands).toHaveCount(0);
  await expect(coverage).toHaveCount(0);
  await expect(observations.locator("option")).toHaveCount(3);
  const lp = rank.getByRole("button", { name: "LP observados", exact: true });
  await lp.press("Enter");
  await expect(lp).toHaveAttribute("aria-pressed", "true");
  await observations.press("ArrowDown");
  await expect(selected).toContainText("Oro III · 0 LP");
  await expect(selected).toContainText("Copia importada");
  await observations.press("ArrowUp");
  await expect(selected).toContainText("Oro II · 14 LP");
  await expect(selected).toContainText("Riot League‑V4");
  await rank
    .getByText("Partidas conocidas entre estas observaciones (1)", {
      exact: true,
    })
    .click();
  await rank
    .locator(".rank-match-list")
    .getByRole("button", { name: /Xayah/ })
    .click();
  await expect(page).toHaveURL(new RegExp(soloId));
  await expect(
    page.getByRole("dialog", { name: "Detalle de partida" }),
  ).toBeVisible();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await expect(detail.getByRole("img", { name: "Filo infinito" })).toHaveText(
    "3031",
  );
  await expect(detail.getByText("Destello", { exact: true })).toBeVisible();
  await expect(
    detail.getByText("Ataque intensificado", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cerrar detalle" }).click();

  await queue.selectOption("RANKED_FLEX_SR");
  await expect(stats).toContainText("Platino IV · 55 LP");
  await season.selectOption("2026-3");
  await expect(stats).toContainText("+35 LP observados");
  await expect(observations.locator("option")).toHaveCount(3);
  await page.setViewportSize({ width: 390, height: 844 });
  await queue.selectOption("RANKED_SOLO_5x5");
  await range.selectOption("30d");
  await expect(observations.locator("option")).toHaveCount(3);
  await season.selectOption("2026-2");
  await expect(
    rank.getByText("No hay observaciones con estos filtros.", { exact: false }),
  ).toBeVisible();
  await range.selectOption("all");
  await expect(observations.locator("option")).toHaveCount(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();

  await chooseProfile(page, emptyLabel);
  await expect(
    rank.getByText("Actualiza el rango para guardar la primera observación", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(rank.locator(".rank-chart")).toHaveCount(0);
  await expect(stats).toContainText("Sin observaciones");
  await expect(rank.getByText("Oro II · 14 LP", { exact: true })).toHaveCount(
    0,
  );
  const emptyExport = await request.get("/api/export", {
    headers: { [PROFILE_HEADER]: emptyId },
  });
  expect(emptyExport.ok()).toBeTruthy();
  expect((await emptyExport.json()).rank_history).toEqual([]);

  await chooseProfile(page, populatedLabel);
  await expect(stats).toContainText("Oro II · 14 LP");
  await expect(rank.locator(".rank-chart")).toBeVisible();
});
