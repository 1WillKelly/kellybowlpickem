/**
 * Per-season settings that aren't available from CollegeFootballData.
 * Update these each season.
 */

// Shown on picks pages before the championship matchup exists in CFBD.
// PLACEHOLDER: confirm the real date/time once announced.
export const CHAMPIONSHIP_DISPLAY_DATE = "Mon, Jan 25 - 4:30 PM";

/**
 * Every pick (bowls and the whole playoff bracket) locks at one deadline: the
 * first kickoff of the season. It's pinned here per season year so a schedule
 * sync can't silently move it. Admins can override it on the Bracket page
 * (Season.bracketLocksAt). With no entry here it falls back to the earliest
 * synced game.
 *
 * 2026: Tue Dec 15, 2:30 PM PT (first eligible kickoff per the organizers).
 */
export const PICKS_DEADLINE_UTC: Record<number, string> = {
  2026: "2026-12-15T22:30:00Z",
};

/**
 * Default playoff seeds, used until an admin enters this season's seeds on
 * the Bracket page (saving there replaces them). Keyed by season year;
 * apiId is the CollegeFootballData / ESPN team id.
 *
 * 2026: PLACEHOLDER, last season's (2025-26) bracket so the bracket can be
 * tested. Replace with the real 2026-27 seeds before the deadline.
 */
type DefaultSeed = { seed: number; apiId: string; name: string };

// The 2026-27 field, announced Sunday Dec 6 2026. apiId = CFBD/ESPN team id.
export const DEFAULT_PLAYOFF_SEEDS: Record<number, DefaultSeed[]> = {
  2026: [
    { seed: 1, apiId: "61", name: "Georgia" },
    { seed: 2, apiId: "254", name: "Utah" },
    { seed: 3, apiId: "87", name: "Notre Dame" },
    { seed: 4, apiId: "154", name: "Wake Forest" },
    { seed: 5, apiId: "251", name: "Texas" },
    { seed: 6, apiId: "2633", name: "Tennessee" },
    { seed: 7, apiId: "2390", name: "Miami" },
    { seed: 8, apiId: "252", name: "BYU" },
    { seed: 9, apiId: "84", name: "Indiana" },
    { seed: 10, apiId: "2641", name: "Texas Tech" },
    { seed: 11, apiId: "2294", name: "Iowa" },
    { seed: 12, apiId: "68", name: "Boise State" },
  ],
};

// Stand-in seeds that went live before the real field was entered (last
// season's bracket). A season still on these gets the real seeds above.
export const PLACEHOLDER_PLAYOFF_SEEDS: Record<number, DefaultSeed[]> = {
  2026: [
    { seed: 1, apiId: "84", name: "Indiana" },
    { seed: 2, apiId: "194", name: "Ohio State" },
    { seed: 3, apiId: "61", name: "Georgia" },
    { seed: 4, apiId: "2641", name: "Texas Tech" },
    { seed: 5, apiId: "2483", name: "Oregon" },
    { seed: 6, apiId: "145", name: "Ole Miss" },
    { seed: 7, apiId: "245", name: "Texas A&M" },
    { seed: 8, apiId: "201", name: "Oklahoma" },
    { seed: 9, apiId: "333", name: "Alabama" },
    { seed: 10, apiId: "2390", name: "Miami" },
    { seed: 11, apiId: "2655", name: "Tulane" },
    { seed: 12, apiId: "256", name: "James Madison" },
  ],
};
