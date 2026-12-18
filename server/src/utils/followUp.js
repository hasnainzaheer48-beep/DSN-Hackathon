/**
 * Parses a follow-up timeframe string (e.g. "In 7 days", "2 weeks", "1 month")
 * into a positive integer number of days. Defaults to 14 days when unspecified.
 */
export function parseFollowUpDays(followUp) {
  const raw = String(followUp?.date_or_timeframe || '').toLowerCase().trim();
  if (!raw) return 14;

  const weekMatch = raw.match(/(\d+)\s*week/);
  if (weekMatch) {
    const days = Number(weekMatch[1]) * 7;
    if (days > 0) return days;
  }

  const monthMatch = raw.match(/(\d+)\s*month/);
  if (monthMatch) {
    const days = Number(monthMatch[1]) * 30;
    if (days > 0) return days;
  }

  const dayMatch = raw.match(/(\d+)\s*day/);
  if (dayMatch) {
    const days = Number(dayMatch[1]);
    if (days > 0) return days;
  }

  return 14;
}
