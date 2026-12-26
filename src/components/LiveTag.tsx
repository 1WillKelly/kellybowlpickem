import React from "react";

/**
 * The small "Live" tag. The projected-standings bar and the scores it
 * changes both carry it, so the bar reads as the key to the tags.
 */
const LiveTag: React.FC<{ className?: string; title?: string }> = ({
  className = "",
  title,
}) => (
  <span
    title={title}
    className={`inline-block shrink-0 rounded bg-[#eceef1] px-1 text-[11px] font-semibold leading-4 text-ink ${className}`}
  >
    Live
  </span>
);

export default LiveTag;
