/** Human-readable playtime and last-played labels used across the dashboard. */

/** Formats seconds as "UNPLAYED", "< 1 MIN PLAYED", "42 MIN PLAYED", or "12.5 HRS PLAYED". */
export function formatPlaytime(seconds: number): string {
  if (!seconds || seconds <= 0) return "UNPLAYED";
  if (seconds < 60) return "< 1 MIN PLAYED";
  const hours = seconds / 3600;
  if (hours < 1) {
    const mins = Math.max(1, Math.round(seconds / 60));
    return `${mins} MIN PLAYED`;
  }
  const roundedHours = hours >= 10 ? Math.round(hours) : Math.round(hours * 10) / 10;
  return `${roundedHours} ${roundedHours === 1 ? "HR" : "HRS"} PLAYED`;
}

/** Relative last-played label ("Just now", "3h ago", "Yesterday", or a date). */
export function formatLastPlayed(iso: string | null): string {
  if (!iso) return "Never played";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Never played";

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
