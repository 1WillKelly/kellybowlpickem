/** Short team name for dense grids, e.g. "Mississippi State" -> "Miss. St". */
export const shortTeamName = (name: string): string => {
  if (name.length <= 11) return name;
  return name
    .replace(/\bUniversity\b/g, "")
    .replace(/\bState\b/g, "St")
    .replace(/\bMississippi\b/g, "Miss.")
    .replace(/\bCarolina\b/g, "Car.")
    .replace(/\bNorthern\b/g, "N.")
    .replace(/\bSouthern\b/g, "So.")
    .replace(/\bWestern\b/g, "W.")
    .replace(/\bEastern\b/g, "E.")
    .replace(/\bCentral\b/g, "C.")
    .replace(/\bNorth\b/g, "N.")
    .replace(/\bSouth\b/g, "S.")
    .replace(/\bInternational\b/g, "Intl")
    .replace(/\s+/g, " ")
    .trim();
};
