/**
 * A short team label for tight spaces: ESPN's abbreviation ("TENN") when we
 * have it, else one made from the name ("Texas Tech" -> "TT", "Iowa" -> "IOWA").
 */
export const teamAbbr = (team: {
  name: string;
  abbreviation?: string | null;
}): string => {
  if (team.abbreviation) return team.abbreviation;
  const words = team.name
    .replace(/\(.*\)/, "")
    .split(/\s+/)
    .filter((w) => w && !/^(of|the|and)$/i.test(w));
  if (words.length === 1) return (words[0] ?? "").slice(0, 4).toUpperCase();
  return words
    .map((w) => w[0])
    .join("")
    .slice(0, 4)
    .toUpperCase();
};
