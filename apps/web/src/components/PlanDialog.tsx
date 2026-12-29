import { useEffect, useState } from 'react';
import { usePlanning } from '../api/hooks';
import { formatDuration } from '../lib/time';
import { AreaChip, ErrorNotice, Modal, Spinner } from './ui';

const REASONS = {
  NO_ROOM: 'No free slot long enough',
  PARTLY_PLACED: 'Only part fits',
} as const;

/** Previews "Plan my day" and applies it on confirmation. */
export function PlanDialog({
  date,
  dayLabel,
  taskIds,
  onClose,
}: {
  date: string;
  dayLabel: string;
  taskIds?: string[];
  onClose: () => void;
}) {
  const { plan } = usePlanning(date);
  const [allowSplit, setAllowSplit] = useState(true);
  const preview = plan.data && !plan.data.applied ? plan.data : null;
  const { mutate } = plan;

  useEffect(() => {
    mutate({ apply: false, allowSplit, taskIds });
  }, [mutate, allowSplit, taskIds]);

  const apply = () =>
    plan.mutate({ apply: true, allowSplit, taskIds }, { onSuccess: () => onClose() });

  return (
    <Modal
      title={`Plan ${dayLabel.toLowerCase() === 'today' ? 'my day' : dayLabel}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!preview || preview.proposals.length === 0 || plan.isPending}
            onClick={apply}
          >
            {preview && preview.proposals.length > 0
              ? `Add ${preview.proposals.length} block${preview.proposals.length === 1 ? '' : 's'}`
              : 'Nothing to add'}
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        Open tasks go into your free time: due soon first, then by priority. Estimates are scaled by
        what Dayblock has learned about how long your work takes.
      </p>
      <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="size-4 rounded border-slate-300"
          checked={allowSplit}
          onChange={(e) => setAllowSplit(e.target.checked)}
        />
        Split long tasks across gaps
      </label>
      <ErrorNotice error={plan.error} className="mt-3" />
      {!preview && plan.isPending && <Spinner label="Finding time…" />}
      {preview && (
        <div className="mt-4 space-y-5">
          <p className="text-sm text-slate-500">
            {formatDuration(preview.freeMinutesBefore)} free ·{' '}
            {formatDuration(preview.freeMinutesAfter)} left after this plan
          </p>
          {preview.proposals.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-600">
              {preview.unplaced.length === 0
                ? 'Every open task already has enough time planned.'
                : 'None of your open tasks fit the free time left.'}
            </p>
          ) : (
            <ol
              className="divide-y divide-slate-100 rounded-xl border border-slate-200"
              aria-label="Proposed blocks"
            >
              {preview.proposals.map((p) => (
                <li
                  key={`${p.taskId}-${p.start}`}
                  className="flex items-center gap-3 px-3 py-2.5 text-sm"
                >
                  <span className="w-24 shrink-0 font-medium text-slate-900 tabular-nums">
                    {p.start}–{p.end}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{p.title}</span>
                  <AreaChip area={p.area} />
                  <span className="w-14 shrink-0 text-right text-slate-500 tabular-nums">
                    {formatDuration(p.minutes)}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {preview.unplaced.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Doesn’t fit</h3>
              <ul className="mt-2 space-y-1.5 text-sm" aria-label="Tasks that do not fit">
                {preview.unplaced.map((u) => (
                  <li key={u.taskId} className="flex justify-between gap-3 text-slate-600">
                    <span className="truncate">{u.title}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {REASONS[u.reason]}
                      {u.placedMinutes > 0 &&
                        ` · ${formatDuration(u.placedMinutes)} of ${formatDuration(u.neededMinutes)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
