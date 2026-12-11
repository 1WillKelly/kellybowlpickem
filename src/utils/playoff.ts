/**
 * College Football Playoff helpers (12-team format).
 *
 * CFBD doesn't flag playoff games, so rounds are inferred from the game name
 * (CFBD `notes`, e.g. "College Football Playoff Quarterfinal at the Rose
 * Bowl"). Admins can rename a game in /admin/games if detection is off.
 */
export type PlayoffRound =
  | "first-round"
  | "quarterfinal"
  | "semifinal"
  | "championship";

export const PLAYOFF_ROUNDS: {
  round: PlayoffRound;
  label: string;
  games: number;
}[] = [
  { round: "first-round", label: "First Round", games: 4 },
  { round: "quarterfinal", label: "Quarterfinals", games: 4 },
  { round: "semifinal", label: "Semifinals", games: 2 },
  { round: "championship", label: "National Championship", games: 1 },
];

const isPlayoffName = (name: string) =>
  /college football playoff|\bcfp\b|playoff/i.test(name);

export const playoffRound = (game: {
  name: string | null;
  isChampionship?: boolean;
}): PlayoffRound | null => {
  if (game.isChampionship) {
    return "championship";
  }
  const name = game.name ?? "";
  if (/national championship/i.test(name)) {
    return "championship";
  }
  if (!isPlayoffName(name) && !/semifinal|quarterfinal/i.test(name)) {
    return null;
  }
  if (/semi-?final/i.test(name)) return "semifinal";
  if (/quarter-?final/i.test(name)) return "quarterfinal";
  if (/first round|1st round/i.test(name)) return "first-round";
  if (isPlayoffName(name)) return "first-round";
  return null;
};
