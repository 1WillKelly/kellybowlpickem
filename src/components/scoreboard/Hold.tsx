import React from "react";
import LiveTag from "components/LiveTag";

export interface HoldProps {
  on: boolean;
  onChange: (on: boolean) => void;
}

/** "If scores hold" switch, for the schedule drawer. */
export const HoldSwitch: React.FC<HoldProps> = ({ on, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    onClick={() => onChange(!on)}
    className="flex min-h-[44px] w-full items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-left"
  >
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-medium text-ink">If scores hold</span>
      <span className="block text-xs text-muted">
        Rank everyone as if live games ended now
      </span>
    </span>
    <span
      aria-hidden
      className={`relative inline-block h-6 w-10 shrink-0 rounded-full transition-colors ${
        on ? "bg-primary" : "bg-[#c9d0d4]"
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          on ? "translate-x-4" : ""
        }`}
      />
    </span>
  </button>
);

/**
 * Status bar between the scoreboard and the table while the switch is on:
 * these aren't the real standings, and the X brings those back. Its tag is
 * the one on every score that includes live points.
 */
export const HoldNotice: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div
    role="status"
    className="mx-3 flex items-center gap-2.5 rounded-2xl border border-line bg-white pl-4 text-[13px] leading-snug text-muted min-[601px]:mx-0"
  >
    <LiveTag />
    <p className="min-w-0 flex-1 py-2.5">
      <span className="font-semibold text-ink">Projected standings</span> if
      these scores hold
    </p>
    <button
      type="button"
      onClick={onClose}
      aria-label="Close and show the real standings"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4">
        <path
          d="M5 5l10 10M15 5L5 15"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </button>
  </div>
);
