import React from "react";

/** The switch graphic; the control around it carries the semantics. */
export const SwitchTrack: React.FC<{ on: boolean; small?: boolean }> = ({
  on,
  small,
}) => (
  <span
    aria-hidden
    className={`relative inline-block shrink-0 rounded-full transition-colors ${
      small ? "h-3.5 w-6" : "h-6 w-10"
    } ${on ? "bg-primary" : "bg-[#c9d0d4]"}`}
  >
    <span
      className={`absolute left-0.5 top-0.5 rounded-full bg-white shadow transition-transform ${
        small ? "h-2.5 w-2.5" : "h-5 w-5"
      } ${on ? (small ? "translate-x-2.5" : "translate-x-4") : ""}`}
    />
  </span>
);

/** Full row with an explanation, for the schedule drawer. */
export const HoldRow: React.FC<{
  on: boolean;
  onChange: (on: boolean) => void;
}> = ({ on, onChange }) => (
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
    <SwitchTrack on={on} />
  </button>
);
