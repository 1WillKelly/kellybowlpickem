import { prisma } from "server/db/client";
import { appRouter } from "../_app";

describe("extras", () => {
  test("are admin-only while we try them out", async () => {
    const caller = appRouter.createCaller({ session: null, prisma });
    await expect(caller.extras.odds()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(caller.extras.replay()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});
