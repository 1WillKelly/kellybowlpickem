import { prisma } from "server/db/client";
import { getSeason } from "server/sync/season";
import { createMatchup } from "test/test-helpers";
import { appRouter } from "../_app";

const caller = appRouter.createCaller({ session: null, prisma });

const uniqueEmail = (seed: string) => `Entry+${seed}-${Date.now()}@Example.tld`;

const futureMatchup = async (seed: string) => {
  const season = await getSeason();
  const matchup = await createMatchup(season, `entry-${seed}-${Date.now()}`);
  return prisma.footballMatchup.update({
    where: { id: matchup.id },
    data: { startDate: new Date(Date.now() + 24 * 60 * 60 * 1000) },
  });
};

// These tests are about the deadline itself, so there's no late entry
// window (lateEntryHours 0) until afterAll puts the default back.
const setDeadline = async (deadline: Date | null, lateEntryHours = 0) => {
  const season = await getSeason();
  await prisma.season.update({
    where: { id: season.id },
    data: { bracketLocksAt: deadline, lateEntryHours },
  });
};
const DAY = 24 * 60 * 60 * 1000;

// Every test here runs with an explicit deadline so results don't depend on
// today's date.
beforeAll(async () => {
  await setDeadline(new Date(Date.now() + 7 * DAY));
});
afterAll(async () => {
  await setDeadline(null, 24);
});

describe("self-service entry", () => {
  test("asks for a name for new emails, then creates the participant", async () => {
    const email = uniqueEmail("new");
    const first = await caller.entry.identify({ email });
    expect(first.status).toBe("needs-name");

    const second = await caller.entry.identify({ email, name: "New Person" });
    expect(second.status).toBe("ok");

    const participant = await prisma.participant.findFirstOrThrow({
      where: { email: email.toLowerCase() },
    });
    expect(participant.name).toBe("New Person");
  });

  test("matches existing participants case-insensitively", async () => {
    const email = uniqueEmail("existing");
    const created = await prisma.participant.create({
      data: { email, name: "Already Here" },
    });
    const result = await caller.entry.identify({
      email: `  ${email.toUpperCase()} `,
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.participant.id).toBe(created.id);
    }
  });

  test("saves and changes a pick before kickoff", async () => {
    const result = await caller.entry.identify({
      email: uniqueEmail("pick"),
      name: "Picker",
    });
    if (result.status !== "ok") throw new Error("expected ok");
    const matchup = await futureMatchup("pick");

    await caller.entry.savePick({
      token: result.token,
      matchupId: matchup.id,
      teamId: matchup.homeTeamId,
    });
    await caller.entry.savePick({
      token: result.token,
      matchupId: matchup.id,
      teamId: matchup.awayTeamId,
    });

    const picks = await prisma.participantPick.findMany({
      where: { participantId: result.participant.id },
    });
    expect(picks).toHaveLength(1);
    expect(picks[0]?.teamId).toBe(matchup.awayTeamId);

    const entry = await caller.entry.myEntry({ token: result.token });
    expect(entry.picks[matchup.id]).toBe(matchup.awayTeamId);
    expect(entry.games.find((g) => g.id === matchup.id)?.locked).toBe(false);
  });

  test("rejects picks after kickoff and for teams not in the game", async () => {
    const result = await caller.entry.identify({
      email: uniqueEmail("locked"),
      name: "Late",
    });
    if (result.status !== "ok") throw new Error("expected ok");
    const season = await getSeason();
    // createMatchup starts "now", so it has already kicked off
    const started = await createMatchup(season, `entry-started-${Date.now()}`);
    await expect(
      caller.entry.savePick({
        token: result.token,
        matchupId: started.id,
        teamId: started.homeTeamId,
      })
    ).rejects.toThrow(/kicked off/);

    const future = await futureMatchup("wrong-team");
    await expect(
      caller.entry.savePick({
        token: result.token,
        matchupId: future.id,
        teamId: started.homeTeamId,
      })
    ).rejects.toThrow(/isn't playing/);
  });

  test("rejects every pick once the deadline passes", async () => {
    const result = await caller.entry.identify({
      email: uniqueEmail("deadline"),
      name: "Too Late",
    });
    if (result.status !== "ok") throw new Error("expected ok");
    const matchup = await futureMatchup("deadline");
    await setDeadline(new Date(Date.now() - 1000));
    try {
      await expect(
        caller.entry.savePick({
          token: result.token,
          matchupId: matchup.id,
          teamId: matchup.homeTeamId,
        })
      ).rejects.toThrow(/deadline has passed/);
      const entry = await caller.entry.myEntry({ token: result.token });
      expect(entry.deadline.locked).toBe(true);
      expect(entry.games.find((g) => g.id === matchup.id)?.locked).toBe(true);
    } finally {
      await setDeadline(new Date(Date.now() + 7 * DAY));
    }
  });

  test("rejects forged tokens", async () => {
    const participant = await prisma.participant.create({
      data: { email: uniqueEmail("forged"), name: "Victim" },
    });
    await expect(
      caller.entry.myEntry({ token: `${participant.id}.not-a-signature` })
    ).rejects.toThrow(/expired/);
  });
});

describe("bracket", () => {
  let seedTeamIds: string[] = [];
  let token = "";

  beforeAll(async () => {
    const season = await getSeason();
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
    const stamp = Date.now();
    seedTeamIds = [];
    for (let seed = 1; seed <= 12; seed++) {
      const team = await prisma.footballTeam.create({
        data: { apiId: `bracket-${stamp}-${seed}`, name: `Seed ${seed}` },
      });
      await prisma.playoffSeed.create({
        data: { seasonId: season.id, seed, teamId: team.id },
      });
      seedTeamIds.push(team.id);
    }
    const result = await caller.entry.identify({
      email: uniqueEmail("bracket"),
      name: "Bracketeer",
    });
    if (result.status !== "ok") throw new Error("expected ok");
    token = result.token;
  });

  afterAll(async () => {
    const season = await getSeason();
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
  });

  const team = (seed: number) => seedTeamIds[seed - 1] as string;

  test("picks every round up front and clears picks that no longer fit", async () => {
    await caller.entry.saveBracketPick({ token, slot: "FR1", teamId: team(9) });
    await caller.entry.saveBracketPick({ token, slot: "QF1", teamId: team(9) });
    await caller.entry.saveBracketPick({ token, slot: "FR2", teamId: team(5) });
    await caller.entry.saveBracketPick({ token, slot: "QF2", teamId: team(4) });
    await caller.entry.saveBracketPick({ token, slot: "SF1", teamId: team(9) });
    const final = await caller.entry.saveBracketPick({
      token,
      slot: "F",
      teamId: team(9),
    });
    expect(final.picks.F).toBe(team(9));

    // #8 now wins the first round, so everything riding on #9 is cleared.
    const changed = await caller.entry.saveBracketPick({
      token,
      slot: "FR1",
      teamId: team(8),
    });
    expect(changed.removed).toEqual(["QF1", "SF1", "F"]);
    expect(changed.picks).toEqual({
      FR1: team(8),
      FR2: team(5),
      QF2: team(4),
    });

    const entry = await caller.entry.myEntry({ token });
    expect(entry.bracket.ready).toBe(true);
    expect(entry.bracket.picks).toEqual(changed.picks);
  });

  test("rejects teams that can't be in that slot", async () => {
    await expect(
      caller.entry.saveBracketPick({ token, slot: "FR3", teamId: team(1) })
    ).rejects.toThrow(/earlier rounds/);
    await expect(
      caller.entry.saveBracketPick({ token, slot: "SF2", teamId: team(2) })
    ).rejects.toThrow(/earlier rounds/);
  });

  test("locks at the deadline", async () => {
    await setDeadline(new Date(Date.now() - 1000));
    try {
      await expect(
        caller.entry.saveBracketPick({ token, slot: "FR3", teamId: team(7) })
      ).rejects.toThrow(/deadline has passed/);
    } finally {
      await setDeadline(new Date(Date.now() + 7 * DAY));
    }
  });

  test("first-round points set on the real game show on the bracket", async () => {
    const season = await getSeason();
    const game = await prisma.footballMatchup.create({
      data: {
        apiId: `cfp-points-${Date.now()}`,
        name: "College Football Playoff First Round Game",
        startDate: new Date(Date.now() + DAY),
        week: 1,
        seasonType: "postseason",
        seasonId: season.id,
        homeTeamId: team(8),
        awayTeamId: team(9),
        homePointValue: 9.5,
        awayPointValue: 12,
        completed: false,
      },
    });
    try {
      const entry = await caller.entry.myEntry({ token });
      expect(entry.bracket.points.FR1).toEqual({
        [team(8)]: 9.5,
        [team(9)]: 12,
      });
      expect(entry.bracket.points.QF1).toBeUndefined();
    } finally {
      await prisma.footballMatchup.delete({ where: { id: game.id } });
    }
  });

  test("playoff games can't be picked one by one", async () => {
    const season = await getSeason();
    const game = await prisma.footballMatchup.create({
      data: {
        apiId: `cfp-${Date.now()}`,
        name: "CFP First Round - Game 9",
        startDate: new Date(Date.now() + DAY),
        week: 1,
        seasonType: "postseason",
        seasonId: season.id,
        homeTeamId: team(8),
        awayTeamId: team(9),
        completed: false,
      },
    });
    try {
      await expect(
        caller.entry.savePick({
          token,
          matchupId: game.id,
          teamId: team(8),
        })
      ).rejects.toThrow(/bracket/);
    } finally {
      await prisma.footballMatchup.delete({ where: { id: game.id } });
    }
  });
});

describe("privacy before the deadline", () => {
  test("public endpoints don't return anyone's picks until the deadline", async () => {
    const result = await caller.entry.identify({
      email: uniqueEmail("private"),
      name: "Secret Picker",
    });
    if (result.status !== "ok") throw new Error("expected ok");
    const matchup = await futureMatchup("private");
    await caller.entry.savePick({
      token: result.token,
      matchupId: matchup.id,
      teamId: matchup.homeTeamId,
    });
    const participantId = result.participant.id;

    // Picks go public at the first kickoff: push any already-started test
    // games into the future while checking they're hidden.
    const season = await getSeason();
    const started = await prisma.footballMatchup.findMany({
      where: { seasonId: season.id, startDate: { lte: new Date() } },
      select: { id: true, startDate: true },
    });
    await prisma.footballMatchup.updateMany({
      where: { id: { in: started.map((g) => g.id) } },
      data: { startDate: new Date(Date.now() + DAY) },
    });
    try {
      await expectHidden(participantId, matchup.homeTeamId);
    } finally {
      for (const g of started) {
        await prisma.footballMatchup.update({
          where: { id: g.id },
          data: { startDate: g.startDate },
        });
      }
    }

    await setDeadline(new Date(Date.now() - 1000));
    try {
      const shown = await caller.picks.participantPicks({ participantId });
      expect(shown.picksHidden).toBe(false);
      expect(shown.picks.map((p) => p.teamId)).toEqual([matchup.homeTeamId]);
    } finally {
      await setDeadline(new Date(Date.now() + 7 * DAY));
    }
  });

  test("an extended deadline doesn't hide picks once games have kicked off", async () => {
    const result = await caller.entry.identify({
      email: uniqueEmail("late"),
      name: "Late Picker",
    });
    if (result.status !== "ok") throw new Error("expected ok");
    const season = await getSeason();
    const started = await createMatchup(season, `entry-late-${Date.now()}`);
    await prisma.footballMatchup.update({
      where: { id: started.id },
      data: { startDate: new Date(Date.now() - 60 * 1000) },
    });
    try {
      const later = await futureMatchup("late");
      await caller.entry.savePick({
        token: result.token,
        matchupId: later.id,
        teamId: later.homeTeamId,
      });
      await expect(
        caller.entry.savePick({
          token: result.token,
          matchupId: started.id,
          teamId: started.homeTeamId,
        })
      ).rejects.toThrow(/kicked off/);
      const shown = await caller.picks.participantPicks({
        participantId: result.participant.id,
      });
      expect(shown.picksHidden).toBe(false);
    } finally {
      await prisma.footballMatchup.delete({ where: { id: started.id } });
    }
  });
});

const expectHidden = async (participantId: string, teamId: string) => {
  {
    const hidden = await caller.picks.participantPicks({ participantId });
    expect(hidden.picksHidden).toBe(true);
    expect(hidden.picks).toEqual([]);
    expect(hidden.championshipPick).toEqual([]);

    const standings = await caller.participants.participantsWithScores({
      participantIds: [participantId],
    });
    expect(standings.picksHidden).toBe(true);
    const me = standings.participants[0];
    expect(me?.picks).toEqual([]);
    expect(me?.upcomingPicks).toEqual([]);
    expect(me?.seasonScores).toEqual([]);
    expect(me?.picksMade).toBe(1);
    expect(JSON.stringify(me)).not.toContain(teamId);
  }
};

describe("picks status", () => {
  test("reports picks open until the deadline, then closed", async () => {
    await expect(caller.entry.status()).resolves.toMatchObject({
      picksOpen: true,
    });
    await setDeadline(new Date(Date.now() - 1000));
    try {
      await expect(caller.entry.status()).resolves.toMatchObject({
        picksOpen: false,
      });
    } finally {
      await setDeadline(new Date(Date.now() + 7 * DAY));
    }
  });
});
