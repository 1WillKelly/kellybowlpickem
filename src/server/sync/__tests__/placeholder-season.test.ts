import { prisma } from "server/db/client";
import { upsertTestParticipant } from "test/test-helpers";
import {
  clearPlaceholderSeason,
  loadPlaceholderSeason,
  PLACEHOLDER_PREFIX,
} from "../placeholder-season";
import { getSeason } from "../season";

describe("placeholder season", () => {
  test("loads idempotently and clears games, teams and picks", async () => {
    const season = await getSeason();
    const first = await loadPlaceholderSeason();
    const second = await loadPlaceholderSeason();
    expect(first.created).toBe(first.total);
    expect(second.created).toBe(0);

    const games = await prisma.footballMatchup.findMany({
      where: { seasonId: season.id, apiId: { startsWith: PLACEHOLDER_PREFIX } },
    });
    expect(games).toHaveLength(first.total);
    expect(games.filter((g) => g.isChampionship)).toHaveLength(1);
    expect(games.every((g) => g.homePointValue && g.awayPointValue)).toBe(true);

    const participant = await upsertTestParticipant("placeholder");
    const game = games[0];
    if (!game) throw new Error("no games");
    await prisma.participantPick.create({
      data: {
        participantId: participant.id,
        matchupId: game.id,
        teamId: game.homeTeamId,
        seasonId: season.id,
      },
    });

    const cleared = await clearPlaceholderSeason();
    expect(cleared.deletedMatchups).toBe(first.total);
    expect(cleared.deletedTeams).toBe(first.total * 2);
    // Other suites running in parallel may also pick placeholder games
    expect(cleared.deletedPicks).toBeGreaterThanOrEqual(1);
    expect(
      await prisma.footballTeam.count({
        where: { apiId: { startsWith: PLACEHOLDER_PREFIX } },
      })
    ).toBe(0);
  });
});
