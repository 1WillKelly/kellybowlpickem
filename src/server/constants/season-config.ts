/**
 * Per-season settings that aren't available from CollegeFootballData.
 * Update these each season.
 */

// Shown on picks pages before the championship matchup exists in CFBD.
// PLACEHOLDER: confirm the real date/time once announced.
export const CHAMPIONSHIP_DISPLAY_DATE = "Mon, Jan 25 - 4:30 PM";

/**
 * How self-service picks lock:
 * - "per-game": each pick locks when that game kicks off
 * - "first-kickoff": every pick locks when the first bowl kicks off
 */
export const PICK_LOCK_MODE: "per-game" | "first-kickoff" = "per-game";
