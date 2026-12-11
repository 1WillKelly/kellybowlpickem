export interface LogoTeam {
  name: string;
  logo?: string | null;
  apiId?: string | null;
}

/**
 * Best available logo URL for a team.
 *
 * CFBD's `/teams/fbs` gives logos for FBS teams. CFBD team ids are ESPN team
 * ids, so for teams it has no logo for (e.g. FCS teams in the Celebration
 * Bowl) we fall back to ESPN's logo CDN by id. Placeholder teams get none.
 */
export const teamLogoUrl = (team: LogoTeam): string | null => {
  if (team.logo) {
    // CFBD gives http:// URLs; the page is https.
    return team.logo.replace(/^http:\/\//, "https://");
  }
  if (team.apiId && /^\d+$/.test(team.apiId)) {
    return `https://a.espncdn.com/i/teamlogos/ncaa/500/${team.apiId}.png`;
  }
  return null;
};
