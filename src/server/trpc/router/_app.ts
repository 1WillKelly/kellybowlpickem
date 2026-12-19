import { router } from "../trpc";
import { adminRouter } from "./admin";
import { adminParticipantsRouter } from "./admin-participants";
import { adminPicksRouter } from "./admin-picks";
import { adminTeamsRouter } from "./admin-teams";
import { authRouter } from "./auth";
import { gamesRouter } from "./games";
import { picksRouter } from "./picks";
import { teamsRouter } from "./teams";
import { participantsRouter } from "./participants";
import { entryRouter } from "./entry";
import { adminDashboardRouter } from "./admin-dashboard";
import { adminAdminsRouter } from "./admin-admins";
import { adminBracketRouter } from "./admin-bracket";
import { adminGroupsRouter } from "./admin-groups";
import { groupsRouter } from "./groups";
import { extrasRouter } from "./extras";

export const appRouter = router({
  games: gamesRouter,
  participants: participantsRouter,
  auth: authRouter,
  admin: adminRouter,
  picks: picksRouter,
  teams: teamsRouter,
  adminTeams: adminTeamsRouter,
  adminParticipants: adminParticipantsRouter,
  adminPicks: adminPicksRouter,
  entry: entryRouter,
  adminDashboard: adminDashboardRouter,
  adminAdmins: adminAdminsRouter,
  adminBracket: adminBracketRouter,
  adminGroups: adminGroupsRouter,
  groups: groupsRouter,
  extras: extrasRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;
