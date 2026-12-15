import { type Session } from "next-auth";
import { prisma } from "server/db/client";
import { verifyEntryToken } from "server/entry-token";
import { getSeason } from "server/sync/season";
import { createMatchup, upsertTestParticipant } from "test/test-helpers";
import { appRouter } from "../_app";

const sessionFor = (email: string): Session =>
  ({
    user: { id: `user-${email}`, email, name: email },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as Session);

const callerFor = (email: string | null) =>
  appRouter.createCaller({
    session: email ? sessionFor(email) : null,
    prisma,
  });

const unique = (seed: string) => `admin+${seed}-${Date.now()}@example.tld`;

describe("admin access", () => {
  test("signed out is UNAUTHORIZED, signed-in non-admin is FORBIDDEN", async () => {
    await expect(callerFor(null).admin.isAdmin()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      callerFor(unique("nobody")).admin.isAdmin()
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("admins in the AdminUser table get in, case-insensitively", async () => {
    const email = unique("db");
    await prisma.adminUser.create({ data: { email } });
    await expect(
      callerFor(email.toUpperCase()).admin.isAdmin()
    ).resolves.toEqual({ ok: true });
  });

  test("add, list and remove admins", async () => {
    const me = unique("me");
    await prisma.adminUser.create({ data: { email: me } });
    const caller = callerFor(me);

    const newEmail = unique("new");
    const added = await caller.adminAdmins.add({
      email: `  ${newEmail.toUpperCase()} `,
    });
    expect(added.email).toBe(newEmail.toLowerCase());
    expect(added.addedBy).toBe(me);

    await expect(
      caller.adminAdmins.add({ email: newEmail })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      caller.adminAdmins.add({ email: "not-an-email" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    // The new admin can now use admin procedures.
    await expect(callerFor(newEmail).admin.isAdmin()).resolves.toEqual({
      ok: true,
    });

    const { admins } = await caller.adminAdmins.list();
    const mine = admins.find((a) => a.email === me);
    expect(mine?.isYou).toBe(true);
    expect(mine?.removable).toBe(false);
    const theirs = admins.find((a) => a.email === newEmail.toLowerCase());
    expect(theirs?.removable).toBe(true);

    // Can't remove yourself
    await expect(
      caller.adminAdmins.remove({ id: mine?.id ?? "" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await caller.adminAdmins.remove({ id: theirs?.id ?? "" });
    await expect(callerFor(newEmail).admin.isAdmin()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

describe("admin dashboard", () => {
  const adminEmail = unique("dash");
  const caller = callerFor(adminEmail);

  beforeAll(async () => {
    await prisma.adminUser.create({ data: { email: adminEmail } });
    // Picks still open, whatever today's date is.
    const season = await getSeason();
    await prisma.season.update({
      where: { id: season.id },
      data: { bracketLocksAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    });
  });
  afterAll(async () => {
    const season = await getSeason();
    await prisma.season.update({
      where: { id: season.id },
      data: { bracketLocksAt: null },
    });
  });

  test("entries report progress, overview counts them, grid shows picks", async () => {
    const season = await getSeason();
    const matchup = await createMatchup(season, `dash-${Date.now()}`);
    await prisma.footballMatchup.update({
      where: { id: matchup.id },
      // Before the season deadline so it's still open.
      data: { startDate: new Date(Date.now() + 60 * 60 * 1000) },
    });
    const picker = await upsertTestParticipant("dash-picker");
    const idle = await upsertTestParticipant("dash-idle");
    await prisma.participantPick.create({
      data: {
        participantId: picker.id,
        matchupId: matchup.id,
        seasonId: season.id,
        teamId: matchup.homeTeamId,
      },
    });

    const { entries } = await caller.adminDashboard.entries();
    const pickerEntry = entries.find((e) => e.id === picker.id);
    const idleEntry = entries.find((e) => e.id === idle.id);
    expect(pickerEntry?.progress.bowlPicked).toBe(1);
    expect(pickerEntry?.progress.status).not.toBe("not-started");
    expect(pickerEntry?.lastActivity).toBeInstanceOf(Date);
    expect(idleEntry?.progress.status).toBe("not-started");
    expect(idleEntry?.progress.missingSoon).toBeGreaterThan(0);

    const overview = await caller.adminDashboard.overview();
    expect(overview.counts.total).toBe(entries.length);
    expect(overview.counts.notStarted).toBeGreaterThanOrEqual(1);
    expect(overview.recentActivity[0]?.participantId).toBe(picker.id);
    expect(overview.attention.map((a) => a.id)).toContain("seeds");
    expect(overview.attention.map((a) => a.id)).toContain("incomplete-soon");

    const grid = await caller.adminDashboard.picksGrid();
    const row = grid.rows.find((r) => r.id === picker.id);
    expect(row?.cells[`g:${matchup.id}`]?.teamId).toBe(matchup.homeTeamId);
    expect(grid.leaders[`g:${matchup.id}`]).toMatchObject({
      teamId: matchup.homeTeamId,
      pct: 100,
    });
    expect(grid.columns.map((c) => c.key)).toContain("b:F");

    const detail = await caller.adminDashboard.participant({
      participantId: picker.id,
    });
    const bowl = detail.bowlPicks.find((b) => b.game.id === matchup.id);
    expect(bowl?.status).toBe("open");
    expect(bowl?.pick?.pointValue).toBe(matchup.homePointValue);
    expect(detail.bracketRounds).toHaveLength(4);
  });

  test("participant detail 404s for unknown ids", async () => {
    await expect(
      caller.adminDashboard.participant({ participantId: "nope" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  test("entryToken returns a token for that participant", async () => {
    const p = await upsertTestParticipant("dash-token");
    const { token } = await caller.adminDashboard.entryToken({
      participantId: p.id,
    });
    expect(verifyEntryToken(token)).toBe(p.id);
  });

  test("non-admins can't read the dashboard", async () => {
    await expect(
      callerFor(unique("outsider")).adminDashboard.entries()
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("editing an entry rejects an email someone else uses", async () => {
    const a = await upsertTestParticipant("dash-a");
    const b = await upsertTestParticipant("dash-b");
    await expect(
      caller.adminParticipants.upsertParticipant({
        participantId: b.id,
        name: "B",
        email: a.email.toUpperCase(),
      })
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
