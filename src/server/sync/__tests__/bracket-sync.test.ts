import { prisma } from "server/db/client";
import { upsertTestParticipant } from "test/test-helpers";
import { syncPlayoffPicks } from "../bracket";
import { syncChampionship } from "../championship";
import { getSeason } from "../season";

const DAY = 24 * 60 * 60 * 1000;

describe("copying brackets onto playoff games", () => {
  const created: string[] = [];

  // These tests are about the deadline itself: no late entry window.
  beforeAll(async () => {
    const season = await getSeason();
    await prisma.season.update({
      where: { id: season.id },
      data: { lateEntryHours: 0 },
    });
  });

  afterAll(async () => {
    const season = await getSeason();
    await prisma.footballMatchup.deleteMany({ where: { id: { in: created } } });
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
    await prisma.season.update({
      where: { id: season.id },
      data: { bracketLocksAt: null, lateEntryHours: 24 },
    });
  });

  test("waits for the deadline, then copies every slot including the title game", async () => {
    const season = await getSeason();
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
    const stamp = Date.now();
    const team: string[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const t = await prisma.footballTeam.create({
        data: { apiId: `sync-${stamp}-${seed}`, name: `Seed ${seed}` },
      });
      await prisma.playoffSeed.create({
        data: { seasonId: season.id, seed, teamId: t.id },
      });
      team[seed] = t.id;
    }
    const game = async (name: string, home: number, away: number) => {
      const m = await prisma.footballMatchup.create({
        data: {
          apiId: `sync-game-${stamp}-${name}`,
          name,
          startDate: new Date(Date.now() + DAY),
          week: 1,
          seasonType: "postseason",
          seasonId: season.id,
          homeTeamId: team[home] as string,
          awayTeamId: team[away] as string,
          completed: false,
        },
      });
      created.push(m.id);
      return m;
    };
    const firstRound = await game(
      "College Football Playoff First Round Game",
      8,
      9
    );
    // Not flagged isChampionship: found by name, like a freshly synced game
    const title = await game("CFP National Championship", 1, 2);

    const person = await upsertTestParticipant("bracket-sync");
    await prisma.participantBracketPick.create({
      data: {
        participantId: person.id,
        seasonId: season.id,
        slot: "FR1",
        teamId: team[9] as string,
      },
    });
    await prisma.participantChampionshipPick.create({
      data: {
        participantId: person.id,
        seasonId: season.id,
        teamId: team[1] as string,
      },
    });

    await prisma.season.update({
      where: { id: season.id },
      data: { bracketLocksAt: new Date(Date.now() + DAY) },
    });
    expect(await syncPlayoffPicks()).toMatchObject({
      skipped: "bracket not locked",
    });

    await prisma.season.update({
      where: { id: season.id },
      data: { bracketLocksAt: new Date(Date.now() - 1000) },
    });
    const result = await syncPlayoffPicks();
    expect(result.created).toBeGreaterThanOrEqual(1);
    expect(result.championshipCreated).toBeGreaterThanOrEqual(1);

    const picks = await prisma.participantPick.findMany({
      where: { participantId: person.id },
    });
    expect(picks.find((p) => p.matchupId === firstRound.id)?.teamId).toBe(
      team[9]
    );
    expect(picks.find((p) => p.matchupId === title.id)?.teamId).toBe(team[1]);

    // Running again doesn't duplicate anything
    const again = await syncPlayoffPicks();
    expect(again).toMatchObject({ created: 0, championshipCreated: 0 });
  });

  test("the old championship sync no longer errors before the title game exists", async () => {
    const season = await getSeason();
    await prisma.footballMatchup.updateMany({
      where: { seasonId: season.id, isChampionship: true },
      data: { isChampionship: false },
    });
    await expect(syncChampionship()).resolves.toMatchObject({
      createdPicks: { count: 0 },
    });
  });
});
