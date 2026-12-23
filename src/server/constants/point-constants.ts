export const CHAMPIONSHIP_POINT_VALUE = 45;

// Later playoff rounds, until an admin changes them on the Bracket page. The
// first round is set per game; the champion is above.
//
// Quarterfinals are worth more for the underdog side: the bye team (seeds
// 1-4) gets 28.5 + its seed and the first-round winner gets 38.5 - that seed,
// so each game totals 67 (1 seed: 29.5 vs 37.5 ... 4 seed: 32.5 vs 34.5).
export const quarterfinalDefaults = (byeSeed: number) => ({
  bye: 28.5 + byeSeed,
  challenger: 38.5 - byeSeed,
});
export const DEFAULT_SEMIFINAL_POINTS = 33.5;
