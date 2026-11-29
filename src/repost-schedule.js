// Keep the backend, extension and daily reports on the same operational day.
export const REPOST_TIME_ZONE = 'America/New_York';
export const WEEKEND_REPOST_MESSAGE = 'Reposting is paused on weekends (New York time). It resumes on Monday.';
const weekday = new Intl.DateTimeFormat('en-US', { timeZone: REPOST_TIME_ZONE, weekday: 'short' });

export function isRepostWeekend(date = new Date()) {
  return ['Sat', 'Sun'].includes(weekday.format(date));
}

// A report label is an ET calendar date, not a UTC midnight instant.
export function isWeekendReportDay(day) {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
    && isRepostWeekend(new Date(day + 'T12:00:00Z'));
}
