export const DAYS = 90;
const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 5.5 * 3_600_000; // India has no daylight saving.

/** "YYYY-MM-DD", or null if blank. vite.config.ts calls this too, so a mistyped date stops the build. */
export function parseStartDate(value: string | undefined): string | null {
  const date = (value ?? '').trim();
  if (!date) return null;
  const time = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) {
    throw new Error(`VITE_CHALLENGE_START_DATE is "${date}". Use a real date like 2027-01-04, or leave it blank.`);
  }
  return date;
}

/** Where the challenge is today, by the calendar in India. The start date is day 1. Null if no date is set. */
export function challengeDay(start: string | null, now = Date.now()): string | null {
  if (!start) return null;
  const first = Date.parse(`${start}T00:00:00Z`);
  const day = Math.floor((now + IST_OFFSET_MS - first) / DAY_MS) + 1;
  if (day < 1) return `Starts ${new Date(first).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
  return day > DAYS ? `The ${DAYS} days are over` : `Day ${day} of ${DAYS}`;
}
