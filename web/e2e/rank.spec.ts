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

function snapshot(
  observed_at: string,
  rank: string,
  soloLp: number,
  wins: number,
  flexLp?: number,
) {
  const entries = [
    {
      queueType: "RANKED_SOLO_5x5",
      tier: "GOLD",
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
  match.info.participants.find(
    (entry: { puuid: string }) => entry.puuid === fixture.puuid,
  ).puuid = player.puuid;
  match.info.queueId = queue;
  match.info.gameCreation = match.info.gameStartTimestamp = starts;
  match.info.gameEndTimestamp = starts + match.info.gameDuration * 1000;
  return normalizeRiotMatch(match, null, player);
}

async function createProfile(request: APIRequestContext, populated: boolean) {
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
          snapshot("2026-05-04T12:00:00Z", "IV", 19, 5),
          snapshot("2026-11-15T12:00:00Z", "III", 58, 6, 20),
          snapshot("2026-11-17T12:00:00Z", "III", 88, 7, 34),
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
  await expect(rank.getByRole("heading", { name: "Rango y LP" })).toBeVisible();
  await expect(rank.locator(".rank-chart")).toBeVisible();
  await expect(stats).toContainText("Oro II · 14 LP");
  await expect(stats).toContainText(
    `Más de ${RANK_GAP_DAYS} días entre observaciones`,
  );

  await season.selectOption("2026-3");
  await expect(stats).toContainText("Oro III → Oro II");
  await expect(observations.locator("option")).toHaveCount(3);
  const lp = rank.getByRole("button", { name: "LP observados", exact: true });
  await lp.press("Enter");
  await expect(lp).toHaveAttribute("aria-pressed", "true");
  await observations.press("ArrowDown");
  await expect(selected).toContainText("Oro III · 88 LP");
  await observations.press("ArrowUp");
  await expect(selected).toContainText("Oro II · 14 LP");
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
