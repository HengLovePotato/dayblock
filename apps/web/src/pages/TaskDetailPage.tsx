import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAreas, useMe, useTask, useTaskMutations } from '../api/hooks';
import { TaskForm } from '../components/TaskForm';
import {
  AreaChip,
  ConfirmButton,
  ErrorNotice,
  PageHeader,
  PriorityBadge,
  Spinner,
  Stat,
} from '../components/ui';
import { dueLabel, formatDuration, formatShortDate, todayInZone } from '../lib/time';

const SOURCE_TEXT = {
  AREA: 'learned for this area',
  OVERALL: 'learned across all your work',
  DEFAULT: 'not enough finished tasks yet',
};

export function TaskDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const task = useTask(id);
  const areas = useAreas(true);
  const { update, remove, transition } = useTaskMutations();
  const [editing, setEditing] = useState(false);

  if (task.isLoading) return <Spinner />;
  if (task.error || !task.data) return <ErrorNotice error={task.error} />;
  const t = task.data;
  const today = todayInZone(me?.timezone ?? 'UTC');
  const due = t.dueDate ? dueLabel(t.dueDate, today) : null;

  return (
    <div className="max-w-3xl">
      <Link to="/tasks" className="text-sm font-medium text-brand-700 hover:underline">
        ← Tasks
      </Link>
      <PageHeader
        title={t.title}
        subtitle={
          <span className="mt-1 flex flex-wrap items-center gap-2">
            <AreaChip area={t.area} />
            <PriorityBadge priority={t.priority} />
            {due && t.status === 'OPEN' && <span>{due.text}</span>}
            {t.status !== 'OPEN' && (
              <span className="font-semibold text-slate-700">
                {t.status === 'DONE' ? 'Done' : 'Dropped'}
              </span>
            )}
          </span>
        }
        actions={
          t.status === 'OPEN' ? (
            <>
              <button
                type="button"
                className="btn-primary"
                disabled={transition.isPending}
                onClick={() => transition.mutate({ id: t.id, action: 'complete' })}
              >
                Mark done
              </button>
              <button type="button" className="btn-secondary" onClick={() => setEditing((e) => !e)}>
                {editing ? 'Close editor' : 'Edit'}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              disabled={transition.isPending}
              onClick={() => transition.mutate({ id: t.id, action: 'reopen' })}
            >
              Reopen
            </button>
          )
        }
      />
      <ErrorNotice error={transition.error ?? remove.error} className="mb-4" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Your estimate" value={formatDuration(t.estimateMinutes)} />
        <Stat
          label="Expect"
          value={formatDuration(t.forecastMinutes)}
          hint={`×${t.factor.factor.toFixed(2)}, ${SOURCE_TEXT[t.factor.source]}`}
        />
        <Stat label="Logged" value={formatDuration(t.loggedMinutes)} />
        <Stat
          label={t.status === 'OPEN' ? 'Still to plan' : 'Planned ahead'}
          value={formatDuration(t.status === 'OPEN' ? t.neededMinutes : t.scheduledMinutes)}
          hint={
            t.scheduledMinutes > 0
              ? `${formatDuration(t.scheduledMinutes)} on your plan`
              : undefined
          }
        />
      </div>

      {editing && (
        <section className="card mt-6 p-5" aria-label="Edit task">
          <TaskForm
            task={t}
            areas={areas.data ?? []}
            pending={update.isPending}
            error={update.error}
            onCancel={() => setEditing(false)}
            onSubmit={(input) =>
              update.mutate({ id: t.id, ...input }, { onSuccess: () => setEditing(false) })
            }
          />
        </section>
      )}

      {t.notes && !editing && (
        <section className="card mt-6 p-5">
          <h2 className="text-sm font-semibold text-slate-800">Notes</h2>
          <p className="mt-2 text-sm whitespace-pre-wrap text-slate-700">{t.notes}</p>
        </section>
      )}

      <section className="card mt-6 overflow-hidden" aria-labelledby="task-blocks">
        <h2
          id="task-blocks"
          className="border-b border-slate-100 px-5 py-3 font-semibold text-slate-900"
        >
          Time blocks
        </h2>
        {t.blocks.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-500">
            No blocks yet. Use <strong>Plan my day</strong> or add one from the day view.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {t.blocks.map((b) => (
              <li key={b.id}>
                <Link
                  to={b.date === today ? '/' : `/day/${b.date}`}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-slate-50"
                >
                  <span className="tabular-nums">
                    {formatShortDate(b.date)} · {b.start}–{b.end}
                  </span>
                  <span className="text-slate-500">
                    {b.status === 'DONE' && b.actualMinutes !== null
                      ? `logged ${formatDuration(b.actualMinutes)}`
                      : b.status.toLowerCase()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        {t.status === 'OPEN' && (
          <button
            type="button"
            className="btn-ghost"
            disabled={transition.isPending}
            onClick={() => transition.mutate({ id: t.id, action: 'drop' })}
          >
            Drop task
          </button>
        )}
        {t.loggedMinutes === 0 && (
          <ConfirmButton
            label="Delete task"
            prompt="Delete this task and its planned blocks?"
            confirmLabel="Delete"
            pending={remove.isPending}
            onConfirm={() => remove.mutate(t.id, { onSuccess: () => navigate('/tasks') })}
          />
        )}
      </div>
    </div>
  );
}
