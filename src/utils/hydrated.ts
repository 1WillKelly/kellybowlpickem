import { useEffect, useState } from "react";

/**
 * Whether the app finished its first render in the browser. Things that
 * appear after that (data that just arrived, a game that just went live)
 * animate in; things already on the page when it loads don't, so a page
 * never "plays" its own content on load.
 */
let hydrated = false;

export const markHydrated = () => {
  hydrated = true;
};

export const isHydrated = () => hydrated;

/** True for a component first mounted after the page loaded. */
export const useMountedLate = () => useState(isHydrated)[0];

export const usePrefersReducedMotion = () => {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(q.matches);
    const on = () => setReduced(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return reduced;
};
