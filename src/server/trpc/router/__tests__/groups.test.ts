import { type Session } from "next-auth";
import { prisma } from "server/db/client";
import { upsertTestParticipant } from "test/test-helpers";
import { appRouter } from "../_app";

const callerFor = (email: string | null) =>
  appRouter.createCaller({
    session: email
      ? ({
          user: { id: `user-${email}`, email, name: email },
          expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        } as Session)
      : null,
    prisma,
  });

describe("standings groups", () => {
  test("the migration creates the Dawgfathers group", async () => {
    const group = await callerFor(null).groups.bySlug({ slug: "dawgfathers" });
    expect(group.name).toBe("Dawgfathers");
  });

  test("admins add and remove members; the public page follows", async () => {
    const admin = `groups-admin-${Date.now()}@example.tld`;
    await prisma.adminUser.create({ data: { email: admin } });
    const caller = callerFor(admin);
    const friend = await upsertTestParticipant("dawg");

    const { groups } = await caller.adminGroups.list();
    const dawgs = groups.find((g) => g.slug === "dawgfathers");
    if (!dawgs) throw new Error("no group");

    await caller.adminGroups.addMember({
      groupId: dawgs.id,
      participantId: friend.id,
    });
    // Adding twice is harmless
    await caller.adminGroups.addMember({
      groupId: dawgs.id,
      participantId: friend.id,
    });
    let pub = await callerFor(null).groups.bySlug({ slug: "dawgfathers" });
    expect(pub.participantIds.filter((id) => id === friend.id)).toHaveLength(1);

    await caller.adminGroups.removeMember({
      groupId: dawgs.id,
      participantId: friend.id,
    });
    pub = await callerFor(null).groups.bySlug({ slug: "dawgfathers" });
    expect(pub.participantIds).not.toContain(friend.id);
  });

  test("only admins can change groups", async () => {
    const friend = await upsertTestParticipant("dawg-nope");
    await expect(
      callerFor(`random-${Date.now()}@example.tld`).adminGroups.addMember({
        groupId: "grp_dawgfathers",
        participantId: friend.id,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(callerFor(null).adminGroups.list()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});
