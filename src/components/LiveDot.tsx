import React from "react";

/**
 * The red "live" dot: solid, with a subtle ring pulsing out around it. The
 * ring is a box-shadow, so it takes no layout space and can't overflow.
 */
const LiveDot: React.FC<{ className?: string }> = ({ className }) => (
  <span
    aria-hidden
    className={`inline-block shrink-0 rounded-full bg-incorrect motion-safe:animate-live-ring ${
      className ?? "h-1.5 w-1.5"
    }`}
  />
);

export default LiveDot;
