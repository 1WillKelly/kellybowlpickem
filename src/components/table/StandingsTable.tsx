import React, { useEffect, useLayoutEffect, useRef } from "react";
import Skeleton from "components/Skeleton";
import { useMountedLate, usePrefersReducedMotion } from "utils/hydrated";
import styles from "./index.module.scss";

interface StandingsTableProps<TData> {
  columnNames: () => React.ReactNode[];
  items?: readonly TData[];
  renderItem: (item: TData) => React.ReactNode[];
  /** Stable id per row, so a reordered row slides instead of redrawing. */
  getKey?: (item: TData) => string;
  loading?: boolean;
  /** Placeholder columns after the name while loading. */
  skeletonColumns?: number;
  individualStandings?: boolean;
  /** Show 1, 2, 3... (off when the list isn't a ranking). */
  showRank?: boolean;
  /** Each row's place, when it isn't just its position in this list. */
  getRank?: (item: TData) => React.ReactNode;
}

const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

// Varied name widths read as names, not a barcode.
const NAME_WIDTHS = [72, 58, 84, 64, 50, 78, 60, 88, 54, 70, 66, 80];

const SkeletonRows: React.FC<{ columns: number; rank: boolean }> = ({
  columns,
  rank,
}) => (
  <>
    {NAME_WIDTHS.map((w, row) => (
      <tr key={row} aria-hidden>
        <td
          className={`${styles["sticky-col"]} ${styles["first-col"]} ${styles["rank"]}`}
        >
          {rank && <Skeleton className="mx-auto h-3 w-3" />}
        </td>
        <td
          className={`${styles["sticky-col"]} ${styles["second-col"]} ${styles["name"]}`}
        >
          <div className="flex h-5 items-center">
            <Skeleton className="h-3" style={{ width: `${w}%` }} />
          </div>
        </td>
        {Array.from({ length: columns }, (_, col) => (
          <td key={col}>
            <div className="flex h-5 items-center gap-2">
              {col < 2 ? (
                <Skeleton className="h-3 w-8" />
              ) : (
                <>
                  <Skeleton className="h-5 w-5" />
                  <Skeleton
                    className="h-3"
                    style={{ width: 64 + ((row * 7 + col * 13) % 40) }}
                  />
                </>
              )}
            </div>
          </td>
        ))}
      </tr>
    ))}
  </>
);

/** Rows that arrive after the page loaded fade up, a few at a time. */
const Row: React.FC<{
  index: number;
  rowRef: (el: HTMLTableRowElement | null) => void;
  children: React.ReactNode;
}> = ({ index, rowRef, children }) => {
  const late = useMountedLate();
  return (
    <tr
      ref={rowRef}
      className={late ? "motion-safe:animate-fade-up" : undefined}
      style={
        late ? { animationDelay: `${Math.min(index, 14) * 25}ms` } : undefined
      }
    >
      {children}
    </tr>
  );
};

const StandingsTable = <TData,>(props: StandingsTableProps<TData>) => {
  const reduced = usePrefersReducedMotion();
  const rowEls = useRef(new Map<string, HTMLTableRowElement>());
  const lastTops = useRef(new Map<string, number>());

  // FLIP: when the order changes (scores update, "If scores hold"), each row
  // starts where it was and glides to its new place.
  useIsoLayoutEffect(() => {
    const tops = new Map<string, number>();
    rowEls.current.forEach((el, key) => tops.set(key, el.offsetTop));
    if (!reduced && props.getKey) {
      rowEls.current.forEach((el, key) => {
        const before = lastTops.current.get(key);
        const now = tops.get(key);
        if (before === undefined || now === undefined || before === now) return;
        el.style.transition = "none";
        el.style.transform = `translateY(${before - now}px)`;
        requestAnimationFrame(() => {
          el.style.transition =
            "transform 450ms cubic-bezier(0.22, 1, 0.36, 1)";
          el.style.transform = "";
        });
      });
    }
    lastTops.current = tops;
  });

  return (
    <div
      className={`${styles.view} ${
        props.individualStandings
          ? styles["individual-standings"]
          : styles["team-standings"]
      }`}
    >
      <div className={styles["table-wrapper"]}>
        <table
          className={styles["standings-table"]}
          aria-busy={props.loading || undefined}
        >
          <thead>
            <tr>
              {/** Standings place -- invisible header */}
              <th
                className={`${styles["sticky-col"]} ${styles["first-col"]}`}
              ></th>
              {props.columnNames().map((header, idx) => (
                <th
                  key={idx}
                  className={
                    idx === 0
                      ? `${styles["sticky-col"]} ${styles["second-col"]}`
                      : undefined
                  }
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white">
            {props.loading ? (
              <SkeletonRows
                columns={props.skeletonColumns ?? 5}
                rank={props.showRank !== false}
              />
            ) : (
              props.items?.map((item, idx) => {
                const key = props.getKey ? props.getKey(item) : String(idx);
                return (
                  <Row
                    key={key}
                    index={idx}
                    rowRef={(el) => {
                      if (el) rowEls.current.set(key, el);
                      else rowEls.current.delete(key);
                    }}
                  >
                    <td
                      className={[
                        styles["sticky-col"],
                        styles["first-col"],
                        styles["rank"],
                      ].join(" ")}
                    >
                      {props.showRank === false
                        ? ""
                        : props.getRank
                        ? props.getRank(item)
                        : idx + 1}
                    </td>
                    {props.renderItem(item).map((cell, cellIdx) => (
                      <td
                        key={cellIdx}
                        title={
                          cellIdx === 0 && typeof cell === "string"
                            ? cell
                            : undefined
                        }
                        className={
                          cellIdx === 0
                            ? [
                                styles["sticky-col"],
                                styles["second-col"],
                                styles["name"],
                              ].join(" ")
                            : undefined
                        }
                      >
                        {cell}
                      </td>
                    ))}
                  </Row>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StandingsTable;
