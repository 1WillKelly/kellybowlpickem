const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "3 min ago", "in 2 hr", "yesterday", "in 5 days", ... */
export const relativeTime = (date: Date, now: Date = new Date()): string => {
  const diff = date.getTime() - now.getTime();
  const abs = Math.abs(diff);
  const future = diff > 0;
  const wrap = (s: string) => (future ? `in ${s}` : `${s} ago`);
  if (abs < MINUTE) return future ? "in under a minute" : "just now";
  if (abs < HOUR) return wrap(`${Math.round(abs / MINUTE)} min`);
  if (abs < DAY) return wrap(`${Math.round(abs / HOUR)} hr`);
  const days = Math.round(abs / DAY);
  if (days === 1) return future ? "tomorrow" : "yesterday";
  if (days < 45) return wrap(`${days} days`);
  return wrap(`${Math.round(days / 30)} months`);
};

/** Countdown like "2d 4h", "3h 12m", "8m". */
export const countdown = (date: Date, now: Date = new Date()): string => {
  const diff = Math.max(0, date.getTime() - now.getTime());
  const days = Math.floor(diff / DAY);
  const hours = Math.floor((diff % DAY) / HOUR);
  const minutes = Math.floor((diff % HOUR) / MINUTE);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

/** "Sat, Dec 20, 3:30 PM" in the viewer's time zone. */
export const formatDateTime = (date: Date): string =>
  date.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export const formatDate = (date: Date): string =>
  date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
