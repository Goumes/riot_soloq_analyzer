import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { defaultContext, normalizeMatch } from "../lib/domain/importer";
import { appHash } from "../lib/domain/navigation";
import { DEFAULT_PROFILE_ID, PROFILE_HEADER } from "../lib/domain/profiles";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer";
import type { MatchDetail, Player } from "../lib/domain/types";

test.afterEach(async ({ request }) => {
  await expect(
    await request.post("/api/profiles/selection", {
      data: { id: DEFAULT_PROFILE_ID },
    }),
  ).toBeOK();
});

test("la ficha y el Coach excluyen candidatos de una cronología v3 no reconciliada", async ({
  page,
  request,
}) => {
  const fixture = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/riot-parity.json", import.meta.url),
      "utf8",
    ),
  );
  const player: Player = {
    riot_id: "Revision#TEST",
    puuid: randomUUID(),
    platform: "euw1",
    regional_routing: "europe",
  };
  const participant = fixture.raw_match.info.participants.find(
    (entry: { puuid: string }) => entry.puuid === fixture.puuid,
  );
  participant.puuid = player.puuid;

  const scenarios = [
    { matchId: "EUW1_9900881", mismatch: null },
    { matchId: "EUW1_9900882", mismatch: "deaths" },
    { matchId: "EUW1_9900883", mismatch: "kills" },
  ] as const;
  const matches = [];
  for (const { matchId, mismatch } of scenarios) {
    fixture.raw_match.metadata.matchId = fixture.raw_timeline.metadata.matchId =
      matchId;
    const match = normalizeMatch(
      await normalizeRiotMatch(fixture.raw_match, fixture.raw_timeline, player),
      player,
    );
    if (mismatch === "deaths") {
      const ownDeath = match.timeline?.events.find(
        (event) =>
          event.type === "CHAMPION_KILL" &&
          event.victim_participant_id === match.participant_id,
      );
      expect(ownDeath).toBeDefined();
      ownDeath!.victim_participant_id = 2;
    }
    if (mismatch === "kills") match.kills++;
    matches.push(match);
  }

  const created = await request.post("/api/profiles", {
    data: {
      label: "Elegibilidad de revisión",
      role: "BOTTOM",
      document: {
        schema_version: 3,
        player,
        coaching_context: defaultContext(player, "BOTTOM"),
        matches,
      },
    },
  });
  await expect(created).toBeOK();
  const { id } = await created.json();
  await expect(
    await request.post("/api/profiles/selection", { data: { id } }),
  ).toBeOK();

  for (const [index, { mismatch }] of scenarios.entries()) {
    const original = matches[index];
    const isReliable = mismatch === null;
    const kills = mismatch === "kills" ? 3 : 2;
    const headers = { [PROFILE_HEADER]: id };
    const response = await request.get(`/api/matches/${original.match_id}`, {
      headers,
    });
    await expect(response).toBeOK();
    const detail: MatchDetail = await response.json();
    expect(detail.timeline?.data_quality.valid_for_event_metrics).toBe(
      isReliable,
    );
    expect(detail.timeline?.review_sequences).toHaveLength(2);
    expect(detail.timeline?.player_deaths).toHaveLength(3);
    expect([detail.kills, detail.deaths, detail.assists]).toEqual([
      kills,
      3,
      0,
    ]);

    await page.goto(
      `/${appHash("matches", detail.match_id, { tab: "review" })}`,
    );
    const matchDialog = page.getByRole("dialog", {
      name: "Detalle de partida",
    });
    await matchDialog
      .getByRole("button", { name: "Cronología", exact: true })
      .click();
    await matchDialog
      .getByText("Muertes y secuencias tras una ventaja")
      .click();
    await expect(
      matchDialog.getByRole("heading", { name: "Momentos para observar" }),
    ).toBeVisible();
    await expect(matchDialog.locator(".detail-kda strong")).toHaveText(
      `${kills} / 3 / 0`,
    );
    await expect(matchDialog.locator(".review-moment")).toHaveCount(
      isReliable ? 5 : 0,
    );
    if (!isReliable) {
      expect(
        detail.timeline?.data_quality.imported_player_deaths_reconciled,
      ).toBe(mismatch !== "deaths");
      await expect(
        matchDialog.getByText(
          "Los eventos de la cronología no coinciden con el marcador.",
          { exact: false },
        ),
      ).toBeVisible();
      await expect(
        matchDialog.locator(".timeline-event").first(),
      ).toBeVisible();
    }

    const packetResponse = await request.post("/api/coach/packet", {
      headers,
      data: { match_ids: [detail.match_id], goal_ids: [] },
    });
    await expect(packetResponse).toBeOK();
    const packet = await packetResponse.json();
    expect(packet.timeline_quality).toHaveLength(1);
    expect(packet.timeline_quality[0].status).toBe(
      isReliable
        ? "valid_for_event_metrics"
        : "unreconciled_or_incomplete_timeline",
    );
    expect(packet.review_sequences).toHaveLength(isReliable ? 1 : 0);
    expect(packet.death_review_candidates).toHaveLength(isReliable ? 2 : 0);
  }
});
