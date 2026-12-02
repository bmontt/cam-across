// Pure calendar arithmetic on YYYY-MM-DD strings. Never reads the clock.

export function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new Error(`bad date: ${s}`);
  return { y: +m[1], m: +m[2], d: +m[3] };
}

/** Days since 1970-01-01 (civil calendar, no timezone). */
export function dayNumber(s) {
  const { y, m, d } = parseDate(s);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

export function fromDayNumber(n) {
  return new Date(n * 86400000).toISOString().slice(0, 10);
}

export function addDays(s, k) {
  return fromDayNumber(dayNumber(s) + k);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(s) {
  return (((dayNumber(s) + 4) % 7) + 7) % 7;
}

export function dateRange(start, days) {
  const out = [];
  for (let i = 0; i < days; i++) out.push(addDays(start, i));
  return out;
}
