import { useCalibration, useMe, useWeek } from '../api/hooks';
import type { CalibrationRow } from '../api/types';
import { AreaChip, EmptyState, ErrorNotice, PageHeader, Spinner } from '../components/ui';
import { WeekChart } from '../components/WeekChart';
import { describeFactor } from '../lib/text';
import { formatDuration, todayInZone } from '../lib/time';

function FactorBar({ factor }: { factor: number }) {
  // 0.5× … 3× on a log-ish scale centred on 1×.
  const pct = Math.min(
    100,
    Math.max(0, ((Math.log(factor) - Math.log(0.5)) / (Math.log(3) - Math.log(0.5))) * 100),
  );
  const one = ((0 - Math.log(0.5)) / (Math.log(3) - Math.log(0.5))) * 100;
  return (
    <div className="relative h-2 rounded-full bg-slate-100" aria-hidden="true">
      <div
        className="absolute top-1/2 h-4 w-px -translate-y-1/2 bg-slate-400"
        style={{ left: `${one}%` }}
      />
      <div
        className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${factor > 1.15 ? 'bg-amber-500' : factor < 0.85 ? 'bg-sky-500' : 'bg-emerald-500'}`}
        style={{ left: `${pct}%` }}
      />
    </div>
  );
}

function Recent({ row }: { row: CalibrationRow }) {
  if (row.recent.length === 0) return null;
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-slate-500 hover:text-slate-700">
        {row.recent.length} recent task{row.recent.length === 1 ? '' : 's'}
      </summary>
      <ul className="mt-2 space-y-1">
        {row.recent.map((s) => (
          <li key={s.taskId} className="flex justify-between gap-3 text-slate-600">
            <span className="truncate">{s.title}</span>
            <span className="shrink-0 tabular-nums">
              {formatDuration(s.estimateMinutes)} → {formatDuration(s.actualMinutes)} (×
              {s.ratio.toFixed(2)})
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function InsightsPage() {
  const { data: me } = useMe();
  const today = todayInZone(me?.timezone ?? 'UTC');
  const calibration = useCalibration();
  const week = useWeek(today);

  if (calibration.isLoading) return <Spinner />;
  if (calibration.error || !calibration.data) return <ErrorNotice error={calibration.error} />;
  const c = calibration.data;

  return (
    <div>
      <PageHeader
        title="Insights"
        subtitle="How long your work really takes, learned from every finished task."
      />
      {c.overall.samples === 0 ? (
        <EmptyState title="Nothing learned yet">
          Finish a few tasks with logged time and Dayblock will start scaling your estimates. It
          needs {c.minimumSamples} finished tasks before it trusts a factor.
        </EmptyState>
      ) : (
        <section className="card p-5" aria-labelledby="overall">
          <h2 id="overall" className="text-sm font-medium tracking-wide text-slate-500 uppercase">
            Overall
          </h2>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {c.overall.confident
              ? `Your work ${describeFactor(c.overall.factor)}`
              : `Learning… ${c.overall.samples} of ${c.minimumSamples} tasks`}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Median of your last {c.overall.samples} finished tasks.
          </p>
          <div className="mt-4 max-w-md">
            <FactorBar factor={c.overall.factor} />
            <div className="mt-1 flex justify-between text-xs text-slate-400">
              <span>0.5×</span>
              <span>1×</span>
              <span>3×</span>
            </div>
          </div>
          <Recent row={c.overall} />
        </section>
      )}

      {c.areas.length > 0 && (
        <section className="mt-6" aria-labelledby="areas">
          <h2 id="areas" className="mb-3 font-semibold text-slate-900">
            By area
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {c.areas.map((a) => (
              <li key={a.area.id} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <AreaChip area={a.area} />
                  <span className="text-xl font-bold text-slate-900 tabular-nums">
                    ×{a.effectiveFactor.toFixed(2)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">
                  {a.source === 'AREA'
                    ? `${a.area.name} ${describeFactor(a.factor)}.`
                    : a.source === 'OVERALL'
                      ? `${a.samples} of ${c.minimumSamples} tasks so far: using your overall factor.`
                      : 'Not enough finished tasks yet: estimates are used as they are.'}
                </p>
                <div className="mt-3">
                  <FactorBar factor={a.effectiveFactor} />
                </div>
                <Recent row={a} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {week.data && (
        <section className="card mt-6 p-5" aria-labelledby="week-chart">
          <h2 id="week-chart" className="font-semibold text-slate-900">
            Focus this week
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {formatDuration(week.data.totals.doneFocusMinutes)} logged of{' '}
            {formatDuration(week.data.totals.plannedFocusMinutes)} planned
          </p>
          <div className="mt-4">
            <WeekChart week={week.data} today={today} />
          </div>
        </section>
      )}
    </div>
  );
}
