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
