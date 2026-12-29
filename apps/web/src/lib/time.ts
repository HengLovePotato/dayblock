/** Date and time helpers. Dates are local calendar dates ("YYYY-MM-DD"), times "HH:MM". */

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function toHhmm(minutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minutes)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

/** 95 → "1h 35m", 60 → "1h", 25 → "25m", 0 → "0m". */
export function formatDuration(minutes: number): string {
  const m = Math.round(Math.abs(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const text = h === 0 ? `${rest}m` : rest === 0 ? `${h}h` : `${h}h ${rest}m`;
  return minutes < 0 ? `-${text}` : text;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Wednesday 30 December" (or with the year when asked). */
export function formatLongDate(date: string, withYear = false): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

/** "Wed 30" */
export function formatShortDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** "Today", "Tomorrow", "Yesterday" or the weekday and date. */
export function relativeDay(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  if (date === addDays(today, -1)) return 'Yesterday';
  return formatLongDate(date);
}

/** "due today", "due in 3 days", "2 days overdue". */
export function dueLabel(
  due: string,
  today: string,
): { text: string; tone: 'late' | 'soon' | 'later' } {
  const days = Math.round(
    (Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  if (days < 0) return { text: `${-days} day${days === -1 ? '' : 's'} overdue`, tone: 'late' };
  if (days === 0) return { text: 'due today', tone: 'soon' };
  if (days === 1) return { text: 'due tomorrow', tone: 'soon' };
  return { text: `due in ${days} days`, tone: days <= 3 ? 'soon' : 'later' };
}

/** Minutes since an ISO instant, for running timers. */
export function minutesSince(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
}

/** The browser's own date, used only until the API tells us "today" in the user's zone. */
export function browserToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** IANA zones the browser knows, with UTC always available. */
export function timezones(): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
    .supportedValuesOf;
  const zones = supported ? supported('timeZone') : ['UTC'];
  return zones.includes('UTC') ? zones : ['UTC', ...zones];
}

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Today's date in an IANA time zone (YYYY-MM-DD). */
export function todayInZone(zone: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return browserToday();
  }
}
