import React, { useEffect, useRef, useState } from "react";

/**
 * Smoothly opens (height + fade) when `show` turns on, and closes when it
 * turns off, so content we can't know about up front (live games) doesn't
 * shove the page around. Already showing on first render: no animation.
 */
const Reveal: React.FC<{
  show: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ show, children, className }) => {
  const [mounted, setMounted] = useState(show);
  const [open, setOpen] = useState(show);
  // Clip only while moving, so shadows and focus rings aren't cut off.
  const [settled, setSettled] = useState(show);
  const last = useRef(children);
  if (show) last.current = children;

  useEffect(() => {
    if (show) {
      setMounted(true);
      setSettled(false);
      // Two frames: paint closed first, then transition to open.
      let b = 0;
      const a = requestAnimationFrame(() => {
        b = requestAnimationFrame(() => setOpen(true));
      });
      return () => {
        cancelAnimationFrame(a);
        cancelAnimationFrame(b);
      };
    }
    setSettled(false);
    setOpen(false);
    const t = setTimeout(() => setMounted(false), 400);
    return () => clearTimeout(t);
  }, [show]);

  if (!mounted) return null;
  return (
    <div
      className={`grid transition-[grid-template-rows,opacity,transform] duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        open
          ? "translate-y-0 grid-rows-[1fr] opacity-100"
          : "-translate-y-1 grid-rows-[0fr] opacity-0"
      }`}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && open) setSettled(true);
      }}
    >
      {/* min-w-0: once it stops clipping, long names must still truncate
          instead of stretching the content past the edge. */}
      <div className={`min-h-0 min-w-0 ${settled ? "" : "overflow-hidden"}`}>
        <div className={className}>{show ? children : last.current}</div>
      </div>
    </div>
  );
};

export default Reveal;
