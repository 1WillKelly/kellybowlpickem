import React from "react";

/** A red pulsing "Live · Q3 7:42" marker for a game in progress. */
const LiveBadge: React.FC<{ detail: string | null }> = ({ detail }) => (
  <span className="inline-flex items-center gap-1 font-semibold text-incorrect">
    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-incorrect" />
    Live{detail && <span className="font-normal"> · {detail}</span>}
  </span>
);

export default LiveBadge;
