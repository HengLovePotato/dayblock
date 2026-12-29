import { useEffect } from 'react';
import { usePlanning } from '../api/hooks';
import { ErrorNotice, Modal, Spinner } from './ui';

/** Previews "Running late" (reflow from now) and applies it on confirmation. */
export function ReflowDialog({ date, onClose }: { date: string; onClose: () => void }) {
  const { reflow } = usePlanning(date);
  const { mutate } = reflow;
  const preview = reflow.data && !reflow.data.applied ? reflow.data : null;

  useEffect(() => {
    mutate({ apply: false });
  }, [mutate]);

  const nothing = preview && preview.moves.length === 0 && preview.bumped.length === 0;

  return (
    <Modal
      title="Running late"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            {nothing ? 'Close' : 'Cancel'}
          </button>
          {!nothing && (
            <button
              type="button"
              className="btn-primary"
              disabled={!preview || reflow.isPending}
              onClick={() =>
                reflow.mutate({ apply: true, from: preview?.from }, { onSuccess: () => onClose() })
              }
            >
              Move blocks
            </button>
          )}
        </>
      }
    >
      <ErrorNotice error={reflow.error} />
      {!preview && reflow.isPending && <Spinner label="Working out the rest of your day…" />}
      {preview && (
        <div className="space-y-4 text-sm">
          <p className="text-slate-600">
            Unfinished work moves to start from{' '}
            <strong className="tabular-nums">{preview.from}</strong>, keeping its order. Events and
            pinned blocks stay put.
          </p>
          {nothing && (
            <p className="rounded-xl bg-emerald-50 px-3 py-3 text-emerald-800">
              You’re on track: nothing needs to move.
            </p>
          )}
          {preview.moves.length > 0 && (
            <ul
              className="divide-y divide-slate-100 rounded-xl border border-slate-200"
              aria-label="Moves"
            >
              {preview.moves.map((m) => (
                <li key={m.blockId} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="min-w-0 truncate font-medium text-slate-800">{m.title}</span>
                  <span className="shrink-0 text-slate-500 tabular-nums">
                    <s>{m.from.start}</s> →{' '}
                    <strong className="text-slate-900">
                      {m.to.start}–{m.to.end}
                    </strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {preview.bumped.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <h3 className="font-semibold text-amber-900">No longer fits today</h3>
              <p className="mt-0.5 text-amber-800">
                These are skipped; their tasks will show up again when you plan tomorrow.
              </p>
              <ul className="mt-2 list-disc pl-5 text-amber-900">
                {preview.bumped.map((b) => (
                  <li key={b.blockId}>
                    {b.title}{' '}
                    <span className="tabular-nums">
                      ({b.start}–{b.end})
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
