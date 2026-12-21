import React from "react";

/** A rounded placeholder bar with a soft sheen moving across it. */
const Skeleton: React.FC<{
  className?: string;
  style?: React.CSSProperties;
}> = ({ className, style }) => (
  <span
    aria-hidden
    style={style}
    className={`block rounded-full bg-[linear-gradient(90deg,#edf0f2_25%,#f6f8f9_50%,#edf0f2_75%)] bg-[length:200%_100%] motion-safe:animate-shimmer ${
      className ?? "h-3"
    }`}
  />
);

export default Skeleton;
