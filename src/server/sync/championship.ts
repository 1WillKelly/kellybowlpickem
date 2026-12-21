import { prisma } from "server/db/client";
import { getSeason } from "./season";

export const syncChampionship = async () => {
  const season = await getSeason();
  const championshipPicks = await prisma.participantChampionshipPick.findMany({
    where: {
      seasonId: season.id,
    },
  });
  const championshipGame = await prisma.footballMatchup.findFirst({
    where: {
      seasonId: season.id,
      isChampionship: true,
    },
  });
  if (!championshipGame) {
    // The title game isn't set until after the semifinals.
    return { createdPicks: { count: 0 }, existingPicks: [] };
  }
  console.log("Championship picks", championshipPicks, championshipGame);

  const existingPicks = await prisma.participantPick.findMany({
    where: {
      seasonId: season.id,
      matchupId: championshipGame.id,
    },
  });

  console.log("Existing picks for championship", existingPicks);

  const picksToCreate = [];
  for (const pick of championshipPicks) {
    if (!existingPicks.find((p) => p.participantId === pick.participantId)) {
      picksToCreate.push({
        participantId: pick.participantId,
        teamId: pick.teamId,
        matchupId: championshipGame.id,
        seasonId: season.id,
      });
    }
  }

  console.log("Picks to create", picksToCreate);

  const createdPicks = await prisma.participantPick.createMany({
    data: picksToCreate,
  });
  console.log("Created picks", createdPicks);

  return { createdPicks, existingPicks };
};
