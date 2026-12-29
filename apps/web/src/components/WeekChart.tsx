import type { Week } from '../api/types';
import { AREA_STYLES, NO_AREA } from '../lib/colors';
import { formatDuration, formatShortDate } from '../lib/time';

/** Logged focus minutes per day, stacked by area, with the planned total as an outline. */
export function WeekChart({ week, today }: { week: Week; today: string }) {
  const max = Math.max(
    60,
    ...week.days.map((d) => Math.max(d.plannedFocusMinutes, d.doneFocusMinutes)),
  );
  const areas = new Map(week.areas.map((a) => [a.id, a]));
  const HEIGHT = 160;
  return (
    <figure>
      <div
        className="flex items-end gap-2 sm:gap-3"
        style={{ height: HEIGHT + 24 }}
        role="img"
        aria-label={`Focus time logged each day from ${week.start} to ${week.end}`}
      >
        {week.days.map((d) => {
          const plannedH = (d.plannedFocusMinutes / max) * HEIGHT;
          return (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="relative flex w-full max-w-12 flex-col-reverse overflow-hidden rounded-md"
                style={{ height: HEIGHT }}
              >
                {plannedH > 0 && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 rounded-md border-2 border-dashed border-slate-300"
                    style={{ height: plannedH }}
                  />
                )}
                {d.byArea.map((a) => {
                  const area = a.areaId ? areas.get(a.areaId) : undefined;
                  const style = area ? AREA_STYLES[area.color] : NO_AREA;
                  return (
                    <div
                      key={a.areaId ?? 'none'}
                      className={`relative w-full ${style.bar}`}
                      style={{ height: (a.minutes / max) * HEIGHT }}
                      title={`${area?.name ?? 'No area'}: ${formatDuration(a.minutes)}`}
                    />
                  );
                })}
              </div>
              <span
                className={`text-xs tabular-nums ${d.date === today ? 'font-bold text-brand-700' : 'text-slate-500'}`}
              >
                {formatShortDate(d.date)}
              </span>
            </div>
          );
        })}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        {week.areas.map((a) => (
          <span key={a.id} className="inline-flex items-center gap-1.5">
            <span className={`size-2.5 rounded-sm ${AREA_STYLES[a.color].bar}`} /> {a.name}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm border-2 border-dashed border-slate-300" /> planned
        </span>
      </figcaption>
    </figure>
  );
}
