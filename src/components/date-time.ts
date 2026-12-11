export const formatTime = (date: Date): string => {
  return (
    date
      .toLocaleTimeString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      })
      .replace(":00 ", " ")
      // Desktop
      .replace(/([0-9]), /, "$1 - ")
      // Mobile Safari
      .replace(" at ", " - ")
  );
};

/**
 * The picks deadline in Pacific time, e.g. "Tue, Dec 15 at 2:30 PM PT".
 * Always PT (the organizers' time zone) so everyone sees the same thing.
 */
export const formatDeadlinePT = (date: Date): string =>
  `${date.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "short",
    day: "numeric",
  })} at ${date.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
  })} PT`;
