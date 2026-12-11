import { prisma } from "server/db/client";
import { getSeason } from "server/sync/season";
import { createMatchup } from "test/test-helpers";
import { appRouter } from "../_app";
import { championOptions } from "../entry";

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

describe("self-service entry", () => {
  beforeAll(async () => {
    await getSeason();
  });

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

  test("rejects forged tokens", async () => {
    const participant = await prisma.participant.create({
      data: { email: uniqueEmail("forged"), name: "Victim" },
    });
    await expect(
      caller.entry.myEntry({ token: `${participant.id}.not-a-signature` })
    ).rejects.toThrow(/expired/);
  });
});

describe("championOptions", () => {
  const team = (id: string) => ({
    id,
    apiId: id,
    name: `Team ${id}`,
    conference: null,
    logo: null,
  });
  const game = (name: string, home: string, away: string, extra = {}) => ({
    id: `${home}-${away}`,
    apiId: `${home}-${away}`,
    name,
    startDate: new Date(),
    week: 1,
    seasonType: "postseason",
    seasonId: "s",
    homeTeamId: home,
    awayTeamId: away,
    homeTeam: team(home),
    awayTeam: team(away),
    isChampionship: false,
    completed: false,
    homeScore: null,
    awayScore: null,
    tvChannel: null,
    homePointValue: 10,
    awayPointValue: 10,
    ...extra,
  });

  test("lists playoff teams first, keeps others until the field is full", () => {
    const options = championOptions([
      game("Some Bowl", "b1", "b2"),
      game("CFP First Round", "p1", "p2", {
        completed: true,
        homeScore: 10,
        awayScore: 20,
      }),
    ]);
    expect(options.map((t) => t.id)).toEqual(["p1", "p2", "b1", "b2"]);
    expect(options.find((t) => t.id === "p1")?.eliminated).toBe(true);
    expect(options.find((t) => t.id === "p2")?.eliminated).toBe(false);
  });

  test("only playoff teams once all 12 are known", () => {
    const games = [game("Some Bowl", "b1", "b2")];
    for (let i = 0; i < 6; i++) {
      games.push(game("CFP Quarterfinal", `p${i}a`, `p${i}b`));
    }
    const options = championOptions(games);
    expect(options).toHaveLength(12);
    expect(options.every((t) => t.inPlayoff)).toBe(true);
  });
});
