import Image from "next/image";
import React, { useState } from "react";
import { teamLogoUrl, type LogoTeam } from "utils/team-logo";

interface TeamLogoProps {
  team: LogoTeam;
  size?: number;
  className?: string;
}

const initials = (name: string) =>
  /^TBD\b/i.test(name)
    ? "?"
    : name
        .replace(/\(.*\)/, "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join("");

/**
 * Team logo with graceful fallbacks: CFBD logo -> ESPN logo by team id ->
 * initials badge (placeholder/TBD teams, or if the image fails to load).
 */
const TeamLogo: React.FC<TeamLogoProps> = ({ team, size = 20, className }) => {
  const src = teamLogoUrl(team);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span
        aria-hidden
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-header-bg font-semibold text-muted ring-1 ring-line ${
          className ?? ""
        }`}
        style={{ width: size, height: size, fontSize: size * 0.38 }}
      >
        {initials(team.name) || "?"}
      </span>
    );
  }

  return (
    <Image
      alt={team.name}
      width={size}
      height={size}
      src={src}
      // Straight from ESPN's CDN: logos are already small, and Vercel's
      // image optimizer has a monthly cap that, once hit, breaks them.
      unoptimized
      className={`shrink-0 object-contain ${className ?? ""}`}
      onError={() => setFailed(true)}
    />
  );
};

export default TeamLogo;
