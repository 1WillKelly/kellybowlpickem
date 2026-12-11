import { prisma } from "server/db/client";
import { getSeason } from "./season";

/**
 * Placeholder bowl slate so the app is usable (and testable) before the real
 * matchups are synced from CollegeFootballData. Every row is keyed with a
 * `placeholder-` apiId so it never collides with CFBD data, and can be removed
 * with `clearPlaceholderSeason`.
 */
export const PLACEHOLDER_PREFIX = "placeholder-";

interface PlaceholderGame {
  name: string;
  // Days after Dec 13 of the season year, plus a local-ish kickoff hour (UTC)
  dayOffset: number;
  hourUtc: number;
  tv: string;
  homePoints: number;
  awayPoints: number;
  isChampionship?: boolean;
}

const PLACEHOLDER_GAMES: PlaceholderGame[] = [
  {
    name: "Cricket Celebration Bowl",
    dayOffset: 0,
    hourUtc: 17,
    tv: "ABC",
    homePoints: 10,
    awayPoints: 12,
  },
  {
    name: "LA Bowl",
    dayOffset: 4,
    hourUtc: 1,
    tv: "ESPN",
    homePoints: 11,
    awayPoints: 13,
  },
  {
    name: "Frisco Bowl",
    dayOffset: 5,
    hourUtc: 1,
    tv: "ESPN",
    homePoints: 12,
    awayPoints: 12,
  },
  {
    name: "Boca Raton Bowl",
    dayOffset: 6,
    hourUtc: 0,
    tv: "ESPN",
    homePoints: 9,
    awayPoints: 14,
  },
  {
    name: "Gasparilla Bowl",
    dayOffset: 7,
    hourUtc: 23,
    tv: "ESPN",
    homePoints: 13,
    awayPoints: 11,
  },
  {
    name: "Hawaii Bowl",
    dayOffset: 11,
    hourUtc: 1,
    tv: "ESPN",
    homePoints: 12,
    awayPoints: 14,
  },
  {
    name: "Military Bowl",
    dayOffset: 14,
    hourUtc: 16,
    tv: "ESPN",
    homePoints: 14,
    awayPoints: 12,
  },
  {
    name: "Pinstripe Bowl",
    dayOffset: 14,
    hourUtc: 17,
    tv: "ABC",
    homePoints: 15,
    awayPoints: 15,
  },
  {
    name: "Holiday Bowl",
    dayOffset: 14,
    hourUtc: 1,
    tv: "FOX",
    homePoints: 16,
    awayPoints: 14,
  },
  {
    name: "Texas Bowl",
    dayOffset: 15,
    hourUtc: 2,
    tv: "ESPN",
    homePoints: 15,
    awayPoints: 17,
  },
  {
    name: "Music City Bowl",
    dayOffset: 17,
    hourUtc: 21,
    tv: "ESPN",
    homePoints: 16,
    awayPoints: 16,
  },
  {
    name: "Alamo Bowl",
    dayOffset: 17,
    hourUtc: 1,
    tv: "ESPN",
    homePoints: 18,
    awayPoints: 16,
  },
  {
    name: "Gator Bowl",
    dayOffset: 18,
    hourUtc: 0,
    tv: "ESPN",
    homePoints: 17,
    awayPoints: 19,
  },
  {
    name: "Citrus Bowl",
    dayOffset: 19,
    hourUtc: 18,
    tv: "ABC",
    homePoints: 20,
    awayPoints: 18,
  },
  {
    name: "CFP First Round - Game 1",
    dayOffset: 6,
    hourUtc: 1,
    tv: "TNT",
    homePoints: 18,
    awayPoints: 20,
  },
  {
    name: "CFP First Round - Game 2",
    dayOffset: 6,
    hourUtc: 17,
    tv: "ESPN",
    homePoints: 19,
    awayPoints: 19,
  },
  {
    name: "CFP First Round - Game 3",
    dayOffset: 7,
    hourUtc: 21,
    tv: "ABC",
    homePoints: 17,
    awayPoints: 21,
  },
  {
    name: "CFP First Round - Game 4",
    dayOffset: 7,
    hourUtc: 1,
    tv: "TNT",
    homePoints: 20,
    awayPoints: 18,
  },
  {
    name: "CFP Quarterfinal - Peach Bowl",
    dayOffset: 18,
    hourUtc: 1,
    tv: "ESPN",
    homePoints: 22,
    awayPoints: 24,
  },
  {
    name: "CFP Quarterfinal - Rose Bowl",
    dayOffset: 19,
    hourUtc: 21,
    tv: "ESPN",
    homePoints: 24,
    awayPoints: 22,
  },
  {
    name: "CFP Quarterfinal - Sugar Bowl",
    dayOffset: 20,
    hourUtc: 1,
    tv: "ESPN",
    homePoints: 23,
    awayPoints: 23,
  },
  {
    name: "CFP Quarterfinal - Orange Bowl",
    dayOffset: 19,
    hourUtc: 17,
    tv: "ESPN",
    homePoints: 25,
    awayPoints: 21,
  },
  {
    name: "CFP Semifinal - Cotton Bowl",
    dayOffset: 26,
    hourUtc: 0,
    tv: "ESPN",
    homePoints: 28,
    awayPoints: 26,
  },
  {
    name: "CFP Semifinal - Fiesta Bowl",
    dayOffset: 27,
    hourUtc: 0,
    tv: "ESPN",
    homePoints: 26,
    awayPoints: 28,
  },
  {
    name: "CFP National Championship",
    dayOffset: 43,
    hourUtc: 0,
    tv: "ESPN",
    homePoints: 45,
    awayPoints: 45,
    isChampionship: true,
  },
];

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export const loadPlaceholderSeason = async () => {
  const season = await getSeason();
  const base = Date.UTC(season.year, 11, 13); // Dec 13 of the season year
  let created = 0;

  for (const game of PLACEHOLDER_GAMES) {
    const key = `${PLACEHOLDER_PREFIX}${season.year}-${slug(game.name)}`;
    const shortName = game.name.replace(/^CFP [\w ]+ - /, "");
    const [homeTeam, awayTeam] = await Promise.all(
      (["home", "away"] as const).map((side) =>
        prisma.footballTeam.upsert({
          where: { apiId: `${key}-${side}` },
          create: {
            apiId: `${key}-${side}`,
            name: `TBD (${shortName} ${side === "home" ? "A" : "B"})`,
            conference: "TBD",
          },
          update: {},
        })
      )
    );
    if (!homeTeam || !awayTeam) {
      throw new Error("Failed to create placeholder teams");
    }

    const startDate = new Date(
      base +
        game.dayOffset * 24 * 60 * 60 * 1000 +
        game.hourUtc * 60 * 60 * 1000
    );

    const existing = await prisma.footballMatchup.findUnique({
      where: { apiId: key },
    });
    if (existing) {
      continue;
    }
    await prisma.footballMatchup.create({
      data: {
        apiId: key,
        name: game.name,
        startDate,
        week: 1,
        seasonType: "postseason",
        seasonId: season.id,
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        completed: false,
        tvChannel: game.tv,
        homePointValue: game.homePoints,
        awayPointValue: game.awayPoints,
        isChampionship: game.isChampionship ?? false,
      },
    });
    created++;
  }

  return { created, total: PLACEHOLDER_GAMES.length };
};

/**
 * Removes placeholder games and teams, and any picks made on them.
 */
export const clearPlaceholderSeason = async () => {
  const placeholderTeams = await prisma.footballTeam.findMany({
    where: { apiId: { startsWith: PLACEHOLDER_PREFIX } },
    select: { id: true },
  });
  const teamIds = placeholderTeams.map((t) => t.id);
  const matchups = await prisma.footballMatchup.findMany({
    where: { apiId: { startsWith: PLACEHOLDER_PREFIX } },
    select: { id: true },
  });
  const matchupIds = matchups.map((m) => m.id);

  // relationMode = "prisma" emulates cascades, but be explicit so this works
  // regardless of how referential actions are configured.
  const [picks, championshipPicks, deletedMatchups, deletedTeams] =
    await prisma.$transaction([
      prisma.participantPick.deleteMany({
        where: {
          OR: [{ matchupId: { in: matchupIds } }, { teamId: { in: teamIds } }],
        },
      }),
      prisma.participantChampionshipPick.deleteMany({
        where: { teamId: { in: teamIds } },
      }),
      prisma.footballMatchup.deleteMany({ where: { id: { in: matchupIds } } }),
      prisma.footballTeam.deleteMany({ where: { id: { in: teamIds } } }),
    ]);

  return {
    deletedPicks: picks.count + championshipPicks.count,
    deletedMatchups: deletedMatchups.count,
    deletedTeams: deletedTeams.count,
  };
};
