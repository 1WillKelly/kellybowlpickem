import { prisma } from "server/db/client";
import { createMatchup, upsertTestParticipant } from "test/test-helpers";
import { syncLiveScores } from "../live-scores";
import { getSeason } from "../season";
import { livePickPoints, livePickStatus } from "utils/live";

const realFetch = global.fetch;

/** Makes ESPN's feed return one game. Home and away are ESPN's sides. */
const mockEspn = (game: {
  id: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  state: "pre" | "in" | "post";
  spread?: number;
  homeRecord?: string;
}) => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      events: [
        {
          id: game.id,
          date: new Date().toISOString(),
          competitions: [
            {
              status: {
                period: 3,
                displayClock: "7:42",
                type: {
                  state: game.state,
                  completed: game.state === "post",
                  shortDetail: game.state === "post" ? "Final" : "7:42 - 3rd",
                },
              },
              competitors: [
                {
                  homeAway: "home",
                  team: { id: game.home },
                  score: String(game.homeScore),
                  records: game.homeRecord
                    ? [{ type: "total", summary: game.homeRecord }]
                    : [],
                },
                {
                  homeAway: "away",
                  team: { id: game.away },
                  score: String(game.awayScore),
                },
              ],
              odds: game.spread === undefined ? [] : [{ spread: game.spread }],
            },
          ],
        },
      ],
    }),
  }) as unknown as typeof fetch;
};

describe("live scores from ESPN", () => {
  afterEach(() => {
    global.fetch = realFetch;
  });

  test("tracks a game live, then settles picks the moment it's final", async () => {
    const season = await getSeason();
    const id = `live-${Date.now()}`;
    const matchup = await createMatchup(season, id);
    const participant = await upsertTestParticipant(`live-${Date.now()}`);
    const pick = await prisma.participantPick.create({
      data: {
        participantId: participant.id,
        matchupId: matchup.id,
        seasonId: season.id,
        teamId: matchup.homeTeamId,
      },
    });

    // ESPN lists the teams the other way round (a neutral site), under a
    // different game id: matched by team, scores flipped onto our sides.
    mockEspn({
      id: "999",
      home: `away-${id}`,
      away: `home-${id}`,
      homeScore: 7,
      awayScore: 21,
      state: "in",
      spread: 3.5,
      homeRecord: "8-4",
    });
    expect(await syncLiveScores(season)).toMatchObject({
      updated: 1,
      finished: 0,
    });
    const live = await prisma.footballMatchup.findUniqueOrThrow({
      where: { id: matchup.id },
    });
    expect(live).toMatchObject({
      homeScore: 21,
      awayScore: 7,
      completed: false,
      liveState: "in",
      liveDetail: "Q3 7:42",
      homeSpread: -3.5,
      // ESPN's home team is our away team
      awayRecord: "8-4",
    });
    expect(livePickStatus(matchup.homeTeamId, live)).toBe("winning");
    expect(livePickPoints(matchup.homeTeamId, live)).toBe(32);
    expect(livePickPoints(matchup.awayTeamId, live)).toBe(0);

    // Nothing new: nothing written
    expect(await syncLiveScores(season)).toMatchObject({ updated: 0 });

    mockEspn({
      id: "999",
      home: `away-${id}`,
      away: `home-${id}`,
      homeScore: 24,
      awayScore: 28,
      state: "post",
      homeRecord: "8-5",
    });
    expect(await syncLiveScores(season)).toMatchObject({
      updated: 1,
      finished: 1,
    });
    const final = await prisma.footballMatchup.findUniqueOrThrow({
      where: { id: matchup.id },
    });
    expect(final).toMatchObject({
      completed: true,
      homeScore: 28,
      awayScore: 24,
      liveState: "post",
      // The last line is kept after the book pulls it
      homeSpread: -3.5,
      // The record going in, not including this game
      awayRecord: "8-4",
    });
    expect(
      await prisma.participantPick.findUniqueOrThrow({ where: { id: pick.id } })
    ).toMatchObject({ settled: true, correct: true, settledPoints: 32 });

    await prisma.footballMatchup.delete({ where: { id: matchup.id } });
  });

  test("a failed request throws, so callers can fall back", async () => {
    const season = await getSeason();
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 503 }) as unknown as typeof fetch;
    await expect(syncLiveScores(season)).rejects.toThrow("HTTP 503");
  });
});
