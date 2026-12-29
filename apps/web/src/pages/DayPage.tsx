import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useBlockMutations, useDay, useMe, useTasks } from '../api/hooks';
import type { Span } from '../api/types';
import { ActiveBanner } from '../components/ActiveBanner';
import type { BlockDraft } from '../components/block-draft';
import { BlockForm } from '../components/BlockForm';
import { BlockPanel } from '../components/BlockPanel';
import { ChevronLeft, ChevronRight, ClockIcon, PlusIcon, SparkIcon } from '../components/icons';
import { PlanDialog } from '../components/PlanDialog';
import { ReflowDialog } from '../components/ReflowDialog';
import { Timeline } from '../components/Timeline';
import { AreaChip, ErrorNotice, Modal, PageHeader, Spinner } from '../components/ui';
import {
  addDays,
  formatDuration,
  formatLongDate,
  relativeDay,
  toHhmm,
  toMinutes,
  todayInZone,
} from '../lib/time';

type Dialog =
  | { kind: 'plan'; taskIds?: string[] }
  | { kind: 'reflow' }
  | { kind: 'add'; initial: Partial<BlockDraft> }
  | null;

export function DayPage() {
  const params = useParams();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const date = params.date ?? todayInZone(me?.timezone ?? 'UTC');
  const day = useDay(date);
  const tasks = useTasks({ status: 'OPEN' });
  const { create } = useBlockMutations();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  if (day.isLoading) return <Spinner />;
  if (day.error || !day.data) return <ErrorNotice error={day.error} />;

  const d = day.data;
  const label = relativeDay(d.date, d.today);
  const selected = d.blocks.find((b) => b.id === selectedId) ?? null;
  const active = d.blocks.find((b) => b.status === 'ACTIVE') ?? null;
  const skipped = d.blocks.filter((b) => b.status === 'SKIPPED');
  const needy = (tasks.data ?? []).filter((t) => t.neededMinutes > 0);
  const go = (target: string) => navigate(target === d.today ? '/' : `/day/${target}`);

  const addInGap = (gap: Span) => {
    const start = toMinutes(gap.start);
    setDialog({
      kind: 'add',
      initial: { start: gap.start, end: toHhmm(Math.min(toMinutes(gap.end), start + 60)) },
    });
  };

  return (
    <div>
      <PageHeader
        title={label}
        subtitle={
          <>
            {formatLongDate(d.date, true)}
            {d.now && <> · now {d.now}</>}
            {d.isPast && <> · past day</>}
          </>
        }
        actions={
          <div className="flex items-center gap-1" role="group" aria-label="Change day">
            <button
              type="button"
              className="btn-secondary px-2.5"
              aria-label="Previous day"
              onClick={() => go(addDays(d.date, -1))}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={d.isToday}
              onClick={() => go(d.today)}
            >
              Today
            </button>
            <button
              type="button"
              className="btn-secondary px-2.5"
              aria-label="Next day"
              onClick={() => go(addDays(d.date, 1))}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        }
      />

      {active && active.date === d.date && (
        <ActiveBanner block={active} onOpen={() => setSelectedId(active.id)} />
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {!d.isPast && (
          <button type="button" className="btn-primary" onClick={() => setDialog({ kind: 'plan' })}>
            <SparkIcon size={18} /> Plan {d.isToday ? 'my day' : label.toLowerCase()}
          </button>
        )}
        {d.isToday && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setDialog({ kind: 'reflow' })}
          >
            <ClockIcon size={18} /> Running late
          </button>
        )}
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setDialog({ kind: 'add', initial: {} })}
        >
          <PlusIcon size={18} /> Add block
        </button>
        {(d.isPast || d.isToday) && (
          <Link to={`/review/${d.date}`} className="btn-ghost">
            Review {d.isToday ? 'today' : 'this day'}
          </Link>
        )}
      </div>

      <dl className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Day totals">
        {[
          ['Focus planned', formatDuration(d.summary.plannedFocusMinutes)],
          ['Logged', formatDuration(d.summary.doneFocusMinutes)],
          ['Events & breaks', formatDuration(d.summary.otherMinutes)],
          [d.isToday ? 'Free from now' : 'Free', formatDuration(d.summary.freeMinutes)],
        ].map(([term, value]) => (
          <div key={term} className="card px-4 py-3">
            <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{term}</dt>
            <dd className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="card p-3 sm:p-4">
          {d.blocks.length === 0 && (
            <p className="mb-3 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
              Nothing planned yet. Add your meetings, then let <strong>Plan my day</strong> fill the
              gaps with your open tasks.
            </p>
          )}
          <Timeline
            day={d}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onAddInGap={d.isPast ? undefined : addInGap}
          />
        </div>

        <aside className="space-y-5">
          {selected ? (
            <BlockPanel key={selected.id} block={selected} onClose={() => setSelectedId(null)} />
          ) : (
            <p className="card p-4 text-sm text-slate-500">
              Select a block to start it, log it, move it or skip it.
            </p>
          )}

          {!d.isPast && (
            <section className="card p-4" aria-labelledby="needs-time">
              <div className="flex items-center justify-between gap-2">
                <h2 id="needs-time" className="font-semibold text-slate-900">
                  Needs time
                </h2>
                <Link to="/tasks" className="text-sm font-medium text-brand-700 hover:underline">
                  All tasks
                </Link>
              </div>
              {needy.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">
                  Every open task has enough time planned.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {needy.slice(0, 6).map((t) => (
                    <li key={t.id} className="flex items-center gap-2 text-sm">
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/tasks/${t.id}`}
                          className="block truncate font-medium text-slate-800 hover:underline"
                        >
                          {t.title}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2">
                          <AreaChip area={t.area} />
                          <span className="text-xs text-slate-500">
                            needs {formatDuration(t.neededMinutes)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-ghost shrink-0 px-2 py-1 text-xs"
                        onClick={() => setDialog({ kind: 'plan', taskIds: [t.id] })}
                        aria-label={`Plan ${t.title}`}
                      >
                        Plan
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {skipped.length > 0 && (
            <section className="card p-4" aria-labelledby="skipped">
              <h2 id="skipped" className="font-semibold text-slate-900">
                Skipped
              </h2>
              <ul className="mt-2 space-y-1.5 text-sm">
                {skipped.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      className="flex w-full justify-between gap-2 text-left text-slate-600 hover:text-slate-900"
                      onClick={() => setSelectedId(b.id)}
                    >
                      <span className="truncate line-through">{b.title}</span>
                      <span className="shrink-0 tabular-nums">
                        {b.start}–{b.end}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {dialog?.kind === 'plan' && (
        <PlanDialog
          date={d.date}
          dayLabel={label}
          taskIds={dialog.taskIds}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'reflow' && <ReflowDialog date={d.date} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'add' && (
        <Modal title="Add a block" onClose={() => setDialog(null)}>
          <BlockForm
            date={d.date}
            initial={dialog.initial}
            tasks={tasks.data ?? []}
            pending={create.isPending}
            error={create.error}
            onCancel={() => {
              create.reset();
              setDialog(null);
            }}
            onSubmit={(input) =>
              create.mutate(input, {
                onSuccess: (block) => {
                  setDialog(null);
                  setSelectedId(block.id);
                },
              })
            }
          />
        </Modal>
      )}
    </div>
  );
}
