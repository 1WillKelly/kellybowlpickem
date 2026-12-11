import {
  attentionItems,
  BRACKET_PICKS_TOTAL,
  bracketPickResult,
  bracketSlotWinners,
  entryProgress,
  gameLocksAt,
  pickDistribution,
  splitGames,
  statusCounts,
  type StatsGame,
} from "server/admin/stats";
import { parseAdminAllowList, devAllowsAnyAdmin } from "server/admin/access";
import { csvCell, inviteLink, toCsv } from "utils/csv";
import { countdown, relativeTime } from "utils/relative-time";
import { shortTeamName } from "utils/team-name";
import { NON_FINAL_SLOTS } from "utils/bracket";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-12-12T12:00:00Z");
const at = (hours: number) => new Date(now.getTime() + hours * HOUR);

const game = (id: string, over: Partial<StatsGame> = {}): StatsGame => ({
  id,
  apiId: id,
  name: `${id} Bowl`,
  startDate: at(24),
  homeTeamId: `${id}-home`,
  awayTeamId: `${id}-away`,
  homePointValue: 10,
  awayPointValue: 12,
  completed: false,
  homeScore: null,
  awayScore: null,
  isChampionship: false,
  ...over,
});

const allSlots = new Set<string>(NON_FINAL_SLOTS);

describe("splitGames", () => {
  test("separates playoff games from bowl games and sorts by kickoff", () => {
    const { bowlGames, playoffGames } = splitGames([
      game("b", { startDate: at(5) }),
      game("qf", {
        name: "College Football Playoff Quarterfinal at the Rose Bowl",
      }),
      game("a", { startDate: at(1) }),
      game("title", { name: "x", isChampionship: true }),
    ]);
    expect(bowlGames.map((g) => g.id)).toEqual(["a", "b"]);
    expect(playoffGames.map((g) => g.id).sort()).toEqual(["qf", "title"]);
  });
});

describe("gameLocksAt", () => {
  test("is the deadline when it's before kickoff, else the kickoff", () => {
    expect(gameLocksAt(game("a", { startDate: at(10) }), at(2))).toEqual(at(2));
    expect(gameLocksAt(game("a", { startDate: at(1) }), at(2))).toEqual(at(1));
    expect(gameLocksAt(game("a", { startDate: at(1) }), null)).toEqual(at(1));
  });
});

describe("entryProgress", () => {
  const bowlGames = [game("a"), game("b"), game("c")];
  const ctx = {
    bowlGames,
    picksDeadline: at(72),
    bracketAvailable: true,
    now,
  };

  test("not started with no picks of any kind", () => {
    const p = entryProgress(
      {
        pickedMatchupIds: new Set(),
        bracketSlots: new Set(),
        hasChampion: false,
      },
      ctx
    );
    expect(p.status).toBe("not-started");
    expect(p.missing).toBe(3 + BRACKET_PICKS_TOTAL);
  });

  test("complete needs every open bowl plus the full bracket and champion", () => {
    const partial = entryProgress(
      {
        pickedMatchupIds: new Set(["a", "b", "c"]),
        bracketSlots: allSlots,
        hasChampion: false,
      },
      ctx
    );
    expect(partial.status).toBe("in-progress");
    expect(partial.bracketPicked).toBe(10);
    expect(partial.missing).toBe(1);

    const full = entryProgress(
      {
        pickedMatchupIds: new Set(["a", "b", "c"]),
        bracketSlots: allSlots,
        hasChampion: true,
      },
      ctx
    );
    expect(full.status).toBe("complete");
    expect(full.bracketPicked).toBe(11);
    expect(full.bowlPicked).toBe(3);
  });

  test("bracket isn't required until seeds are set", () => {
    const p = entryProgress(
      {
        pickedMatchupIds: new Set(["a", "b", "c"]),
        bracketSlots: new Set(),
        hasChampion: false,
      },
      { ...ctx, bracketAvailable: false }
    );
    expect(p.status).toBe("complete");
    expect(p.bracketOpen).toBe(false);
  });

  test("locked games don't count as missing, and nothing is missing after the deadline", () => {
    const past = entryProgress(
      {
        pickedMatchupIds: new Set(["a"]),
        bracketSlots: new Set(),
        hasChampion: false,
      },
      { ...ctx, bowlGames: [game("a"), game("old", { startDate: at(-2) })] }
    );
    expect(past.openGames).toBe(1);
    expect(past.missing).toBe(BRACKET_PICKS_TOTAL);

    const afterDeadline = entryProgress(
      {
        pickedMatchupIds: new Set(["a"]),
        bracketSlots: new Set(),
        hasChampion: false,
      },
      { ...ctx, picksDeadline: at(-1) }
    );
    expect(afterDeadline.missing).toBe(0);
    expect(afterDeadline.status).toBe("complete");
  });

  test("missingSoon counts picks locking within 48 hours", () => {
    const soon = entryProgress(
      {
        pickedMatchupIds: new Set(),
        bracketSlots: new Set(),
        hasChampion: false,
      },
      { ...ctx, picksDeadline: at(10) }
    );
    expect(soon.missingSoon).toBe(soon.missing);
    expect(soon.nextMissingLocksAt).toEqual(at(10));

    const later = entryProgress(
      {
        pickedMatchupIds: new Set(),
        bracketSlots: new Set(),
        hasChampion: false,
      },
      {
        ...ctx,
        picksDeadline: at(100),
        bowlGames: [game("a", { startDate: at(200) })],
      }
    );
    expect(later.missingSoon).toBe(0);
  });

  test("statusCounts tallies each bucket", () => {
    expect(
      statusCounts([
        { status: "complete" },
        { status: "in-progress" },
        { status: "in-progress" },
        { status: "not-started" },
      ])
    ).toEqual({ total: 4, complete: 1, inProgress: 2, notStarted: 1 });
  });
});

describe("pickDistribution", () => {
  test("counts, percentages and ordering, ignoring missing picks", () => {
    expect(
      pickDistribution(["uga", "bama", "uga", null, undefined, "uga"])
    ).toEqual([
      { teamId: "uga", count: 3, pct: 75 },
      { teamId: "bama", count: 1, pct: 25 },
    ]);
    expect(pickDistribution([])).toEqual([]);
  });
});

describe("bracket results", () => {
  const seeds: Record<number, string> = {};
  for (let s = 1; s <= 12; s++) seeds[s] = `seed${s}`;

  test("maps completed playoff games to slots and grades picks", () => {
    const winners = bracketSlotWinners(
      [
        game("fr1", {
          name: "College Football Playoff First Round",
          homeTeamId: "seed8",
          awayTeamId: "seed9",
          completed: true,
          homeScore: 10,
          awayScore: 24,
        }),
        game("fr2", {
          name: "College Football Playoff First Round",
          homeTeamId: "seed5",
          awayTeamId: "seed12",
        }),
      ],
      seeds
    );
    expect(winners).toEqual({ FR1: "seed9" });
    expect(bracketPickResult("FR1", "seed9", winners)).toBe("correct");
    expect(bracketPickResult("FR1", "seed8", winners)).toBe("incorrect");
    expect(bracketPickResult("FR2", "seed5", winners)).toBeNull();
    expect(bracketPickResult("FR1", null, winners)).toBeNull();
  });
});

describe("attentionItems", () => {
  const base = {
    gamesTotal: 30,
    gamesMissingPoints: 0,
    placeholderGames: 0,
    seedCount: 12,
    picksDeadline: at(72),
    entriesMissingSoon: 0,
    notStarted: 0,
    now,
  };

  test("all clear when everything is set up", () => {
    expect(attentionItems(base)).toEqual([]);
  });

  test("flags each problem with a link", () => {
    const items = attentionItems({
      ...base,
      gamesMissingPoints: 2,
      placeholderGames: 40,
      seedCount: 8,
      picksDeadline: null,
      entriesMissingSoon: 3,
      notStarted: 1,
    });
    const ids = items.map((i) => i.id);
    expect(ids).toEqual([
      "incomplete-soon",
      "missing-points",
      "seeds",
      "deadline",
      "placeholders",
      "not-started",
    ]);
    expect(items.find((i) => i.id === "seeds")?.title).toBe(
      "Only 8 of 12 playoff seeds are set"
    );
    expect(items.find((i) => i.id === "incomplete-soon")?.href).toBe(
      "/admin/participants?filter=incomplete"
    );
    expect(items.every((i) => i.href.startsWith("/admin"))).toBe(true);
  });

  test("tells you when no games are loaded", () => {
    expect(attentionItems({ ...base, gamesTotal: 0 })[0]?.id).toBe("no-games");
  });
});

describe("admin allow list", () => {
  test("parses, trims and lowercases", () => {
    expect(parseAdminAllowList(" A@X.com, b@y.com ,,")).toEqual([
      "a@x.com",
      "b@y.com",
    ]);
    expect(parseAdminAllowList(undefined)).toEqual([]);
  });

  test("dev shortcut only applies in development with an empty list", () => {
    expect(devAllowsAnyAdmin([], "development")).toBe(true);
    expect(devAllowsAnyAdmin(["a@x.com"], "development")).toBe(false);
    expect(devAllowsAnyAdmin([], "production")).toBe(false);
    expect(devAllowsAnyAdmin([], "test")).toBe(false);
  });
});

describe("helpers", () => {
  test("csv quoting", () => {
    expect(csvCell('Smith, "Bo"')).toBe('"Smith, ""Bo"""');
    expect(csvCell(null)).toBe("");
    expect(
      toCsv([
        ["a", 1],
        ["b,c", null],
      ])
    ).toBe('a,1\n"b,c",');
  });

  test("invite link encodes the email", () => {
    expect(inviteLink("https://x.test", "a+b@c.com")).toBe(
      "https://x.test/play?email=a%2Bb%40c.com"
    );
  });

  test("relative times and countdowns", () => {
    expect(relativeTime(at(-0.001), now)).toBe("just now");
    expect(relativeTime(at(-3), now)).toBe("3 hr ago");
    expect(relativeTime(at(26), now)).toBe("tomorrow");
    expect(countdown(at(52.5), now)).toBe("2d 4h");
    expect(countdown(at(-1), now)).toBe("0m");
  });

  test("short team names", () => {
    expect(shortTeamName("Georgia")).toBe("Georgia");
    expect(shortTeamName("Mississippi State")).toBe("Miss. St");
    expect(shortTeamName("North Carolina")).toBe("N. Car.");
  });
});
