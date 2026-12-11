import Link from "next/link";
import { formatDeadlinePT } from "components/date-time";

/** Shown on public pages while everyone's picks are still private. */
const PicksHiddenNotice: React.FC<{ deadline: Date | null }> = ({
  deadline,
}) => (
  <div className="mx-4 mb-4 flex justify-center">
    <div className="w-full max-w-xl rounded-xl border border-line bg-white p-4 text-center shadow-card">
      <p className="font-semibold text-ink">
        🔒 Picks are private until the deadline
      </p>
      <p className="mt-1 text-sm text-muted">
        {deadline
          ? `Everyone's picks show up here once picks lock ${formatDeadlinePT(
              deadline
            )}.`
          : "Everyone's picks show up here once picks lock at the first kickoff."}{" "}
        <Link href="/play" className="font-medium text-primary">
          Make or edit your picks
        </Link>
      </p>
    </div>
  </div>
);

export default PicksHiddenNotice;
