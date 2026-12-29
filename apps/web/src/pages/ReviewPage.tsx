import { Link, useNavigate, useParams } from 'react-router';
import { useMe, usePlanning, useReview, useWeek } from '../api/hooks';
import { ChevronLeft, ChevronRight } from '../components/icons';
import { AreaChip, ErrorNotice, PageHeader, Spinner, Stat } from '../components/ui';
import { WeekChart } from '../components/WeekChart';
import { addDays, formatDuration, formatLongDate, relativeDay, todayInZone } from '../lib/time';

const VERDICT = {
  OVER: { label: 'took longer', className: 'text-amber-700' },
  ON: { label: 'on target', className: 'text-emerald-700' },
  UNDER: { label: 'quicker', className: 'text-sky-700' },
};

export function ReviewPage() {
  const params = useParams();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const today = todayInZone(me?.timezone ?? 'UTC');
  const date = params.date ?? today;
  const review = useReview(date);
  const week = useWeek(date);
  const tomorrow = addDays(today, 1);
  const { plan } = usePlanning(tomorrow);

  const r = review.data;
  const carryIds = r?.carryOver.map((c) => c.taskId) ?? [];

  return (
    <div>
      <PageHeader
        title={`Review: ${relativeDay(date, today)}`}
        subtitle={formatLongDate(date, true)}
        actions={
          <div className="flex items-center gap-1" role="group" aria-label="Change day">
            <button
              type="button"
              className="btn-secondary px-2.5"
              aria-label="Previous day"
              onClick={() => navigate(`/review/${addDays(date, -1)}`)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="btn-secondary px-2.5"
              aria-label="Next day"
              disabled={date >= today}
              onClick={() => navigate(`/review/${addDays(date, 1)}`)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        }
      />
      {review.isLoading && <Spinner />}
      <ErrorNotice error={review.error} />
      {r && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Planned focus" value={formatDuration(r.plannedFocusMinutes)} />
            <Stat label="Logged" value={formatDuration(r.doneFocusMinutes)} />
            <Stat
              label="Follow-through"
              value={r.followThroughPercent === null ? '–' : `${r.followThroughPercent}%`}
              hint={`${r.blocks.done} of ${r.blocks.total} task blocks done`}
            />
            <Stat
              label="Skipped · missed"
              value={`${r.blocks.skipped} · ${r.blocks.missed}`}
              hint={r.blocks.open > 0 ? `${r.blocks.open} still to come` : undefined}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="card p-5" aria-labelledby="by-area">
              <h2 id="by-area" className="font-semibold text-slate-900">
                Where the time went
              </h2>
              {r.byArea.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No time logged on this day.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {r.byArea.map((a) => (
                    <li
                      key={a.area?.id ?? 'none'}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <AreaChip area={a.area} />
                      <span className="tabular-nums text-slate-700">
                        {formatDuration(a.minutes)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card p-5" aria-labelledby="estimates">
              <h2 id="estimates" className="font-semibold text-slate-900">
                Estimates of tasks finished
              </h2>
              {r.estimates.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No tasks finished on this day.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {r.estimates.map((e) => (
                    <li key={e.taskId} className="flex items-center justify-between gap-3">
                      <Link
                        to={`/tasks/${e.taskId}`}
                        className="min-w-0 truncate text-slate-800 hover:underline"
                      >
                        {e.title}
                      </Link>
                      <span className="shrink-0 tabular-nums text-slate-600">
                        {formatDuration(e.estimateMinutes)} → {formatDuration(e.actualMinutes)}{' '}
                        <span className={`font-semibold ${VERDICT[e.verdict].className}`}>
                          {VERDICT[e.verdict].label}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="card mt-6 p-5" aria-labelledby="carry-over">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="carry-over" className="font-semibold text-slate-900">
                Carry over
              </h2>
              {carryIds.length > 0 && date <= today && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={plan.isPending}
                  onClick={() =>
                    plan.mutate(
                      { apply: true, taskIds: carryIds },
                      { onSuccess: () => navigate(`/day/${tomorrow}`) },
                    )
                  }
                >
                  Plan these tomorrow
                </button>
              )}
            </div>
            {r.carryOver.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Nothing left over from this day.</p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-sm">
                {r.carryOver.map((c) => (
                  <li key={c.taskId} className="flex justify-between gap-3">
                    <Link
                      to={`/tasks/${c.taskId}`}
                      className="truncate text-slate-800 hover:underline"
                    >
                      {c.title}
                    </Link>
                    <span className="shrink-0 text-slate-500">
                      needs {formatDuration(c.neededMinutes)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <ErrorNotice error={plan.error} className="mt-3" />
          </section>
        </>
      )}

      {week.data && (
        <section className="card mt-6 p-5" aria-labelledby="week">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="week" className="font-semibold text-slate-900">
              This week
            </h2>
            <p className="text-sm text-slate-600">
              {formatDuration(week.data.totals.doneFocusMinutes)} logged ·{' '}
              {week.data.totals.tasksCompleted} tasks done · last week{' '}
              {formatDuration(week.data.previousWeek.doneFocusMinutes)}
            </p>
          </div>
          <div className="mt-4">
            <WeekChart week={week.data} today={today} />
          </div>
        </section>
      )}
    </div>
  );
}
