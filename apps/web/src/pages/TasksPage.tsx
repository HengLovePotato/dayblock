import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAreas, useMe, useTaskMutations, useTasks } from '../api/hooks';
import type { Task, TaskStatus } from '../api/types';
import { PlusIcon } from '../components/icons';
import { TaskForm } from '../components/TaskForm';
import {
  AreaChip,
  EmptyState,
  ErrorNotice,
  Modal,
  PageHeader,
  PriorityBadge,
  Spinner,
} from '../components/ui';
import { dueLabel, formatDuration, todayInZone } from '../lib/time';

const TABS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'DONE', label: 'Done' },
  { value: 'DROPPED', label: 'Dropped' },
];

const DUE_TONE = {
  late: 'text-red-700 font-semibold',
  soon: 'text-amber-700 font-medium',
  later: 'text-slate-500',
};

function TaskRow({ task, today }: { task: Task; today: string }) {
  const due = task.dueDate ? dueLabel(task.dueDate, today) : null;
  const scaled = task.forecastMinutes !== task.estimateMinutes;
  return (
    <li>
      <Link
        to={`/tasks/${task.id}`}
        className="flex flex-col gap-2 px-4 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-slate-900">{task.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <AreaChip area={task.area} />
            {task.priority !== 'NORMAL' && <PriorityBadge priority={task.priority} />}
            {due && task.status === 'OPEN' && (
              <span className={DUE_TONE[due.tone]}>{due.text}</span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 text-sm text-slate-600 tabular-nums">
          <span title="Your estimate → what Dayblock expects">
            {formatDuration(task.estimateMinutes)}
            {scaled && (
              <span className="text-slate-400"> → {formatDuration(task.forecastMinutes)}</span>
            )}
          </span>
          {task.status === 'OPEN' ? (
            task.neededMinutes > 0 ? (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                needs {formatDuration(task.neededMinutes)}
              </span>
            ) : (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                planned
              </span>
            )
          ) : (
            <span className="text-xs text-slate-500">
              logged {formatDuration(task.loggedMinutes)}
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}

export function TasksPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const status = (params.get('status') as TaskStatus | null) ?? 'OPEN';
  const areaId = params.get('area') ?? '';
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(params.get('welcome') === '1');
  const areas = useAreas();
  const tasks = useTasks({ status, areaId: areaId || undefined, q: q.trim() || undefined });
  const { create } = useTaskMutations();
  const today = todayInZone(me?.timezone ?? 'UTC');

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('welcome');
    setParams(next, { replace: true });
  };

  const needed = (tasks.data ?? []).reduce((sum, t) => sum + t.neededMinutes, 0);

  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle={
          status === 'OPEN' && tasks.data
            ? `${tasks.data.length} open · ${formatDuration(needed)} still to plan`
            : 'Everything you want to give time to.'
        }
        actions={
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            <PlusIcon size={18} /> New task
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Status">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={status === t.value}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${status === t.value ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
              onClick={() => setFilter('status', t.value === 'OPEN' ? '' : t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="area-filter">
          Area
        </label>
        <select
          id="area-filter"
          className="input w-auto"
          value={areaId}
          onChange={(e) => setFilter('area', e.target.value)}
        >
          <option value="">All areas</option>
          {(areas.data ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="task-search">
          Search
        </label>
        <input
          id="task-search"
          type="search"
          className="input w-full sm:w-56"
          placeholder="Search titles"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {tasks.isLoading ? (
        <Spinner />
      ) : tasks.error ? (
        <ErrorNotice error={tasks.error} />
      ) : tasks.data && tasks.data.length > 0 ? (
        <ul className="card divide-y divide-slate-100 overflow-hidden" aria-label="Tasks">
          {tasks.data.map((t) => (
            <TaskRow key={t.id} task={t} today={today} />
          ))}
        </ul>
      ) : (
        <EmptyState
          title={status === 'OPEN' ? 'No open tasks' : `No ${status.toLowerCase()} tasks`}
          action={
            status === 'OPEN' && (
              <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
                Add your first task
              </button>
            )
          }
        >
          {status === 'OPEN'
            ? 'Add what you want to work on with a rough estimate, then plan your day.'
            : 'Closed tasks show up here.'}
        </EmptyState>
      )}

      {creating && (
        <Modal title="New task" onClose={() => setCreating(false)} wide>
          <TaskForm
            areas={areas.data ?? []}
            pending={create.isPending}
            error={create.error}
            submitLabel="Add task"
            onCancel={() => setCreating(false)}
            onSubmit={(input) =>
              create.mutate(input, {
                onSuccess: (task) => {
                  setCreating(false);
                  navigate(`/tasks/${task.id}`);
                },
              })
            }
          />
        </Modal>
      )}
    </div>
  );
}
