import React from "react";
import LiveDot from "components/LiveDot";

/** A red pulsing "Live · Q3 7:42" marker for a game in progress. */
const LiveBadge: React.FC<{ detail: string | null }> = ({ detail }) => (
  <span className="inline-flex items-center gap-1 font-semibold text-incorrect">
    <LiveDot />
    Live{detail && <span className="font-normal"> · {detail}</span>}
  </span>
);

export default LiveBadge;
