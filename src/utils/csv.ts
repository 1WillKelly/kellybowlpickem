/** Quote a CSV cell when needed (commas, quotes, newlines). */
export const csvCell = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (
  rows: readonly (readonly (string | number | null | undefined)[])[]
): string => rows.map((row) => row.map(csvCell).join(",")).join("\n");

/** Trigger a browser download of `content` as `filename`. */
export const downloadCsv = (filename: string, content: string) => {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

/** Personal link that drops a participant straight into their picks. */
export const inviteLink = (origin: string, email: string): string =>
  `${origin}/play?email=${encodeURIComponent(email)}`;
