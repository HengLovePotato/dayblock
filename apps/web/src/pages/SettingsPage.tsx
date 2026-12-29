import { type FormEvent, useMemo, useState } from 'react';
import { ApiError } from '../api/client';
import { useAreaMutations, useAreas, useMe, useUpdateSettings } from '../api/hooks';
import type { Area, AreaColor, User } from '../api/types';
import { ConfirmButton, ErrorNotice, Field, PageHeader, Spinner } from '../components/ui';
import { AREA_COLORS, AREA_STYLES } from '../lib/colors';
import { formatDuration, timezones, toMinutes } from '../lib/time';

function ColorPicker({
  value,
  onChange,
  name,
}: {
  value: AreaColor;
  onChange: (c: AreaColor) => void;
  name: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`${name} colour`}>
      {AREA_COLORS.map((c) => (
        <label key={c} className="cursor-pointer" title={AREA_STYLES[c].label}>
          <input
            type="radio"
            name={`${name}-colour`}
            className="peer sr-only"
            value={c}
            checked={value === c}
            onChange={() => onChange(c)}
            aria-label={AREA_STYLES[c].label}
          />
          <span
            className={`block size-6 rounded-full ring-offset-2 peer-checked:ring-2 peer-checked:ring-slate-800 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 ${AREA_STYLES[c].dot}`}
          />
        </label>
      ))}
    </div>
  );
}

function SettingsForm({ user }: { user: User }) {
  const save = useUpdateSettings();
  const zones = useMemo(() => timezones(), []);
  const [form, setForm] = useState({
    displayName: user.displayName,
    timezone: user.timezone,
    dayStart: user.dayStart,
    dayEnd: user.dayEnd,
    bufferMinutes: String(user.bufferMinutes),
    minChunkMinutes: String(user.minChunkMinutes),
    maxBlockMinutes: String(user.maxBlockMinutes),
  });
  const [saved, setSaved] = useState(false);
  const server = save.error instanceof ApiError ? save.error.fieldErrors : {};
  const set = (key: keyof typeof form, value: string) => {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const span = toMinutes(form.dayEnd) - toMinutes(form.dayStart);
  const local: Record<string, string> = {};
  if (span < 60) local.dayEnd = 'End at least an hour after the start.';
  if (Number(form.maxBlockMinutes) < Number(form.minChunkMinutes)) {
    local.maxBlockMinutes = 'Use at least the shortest block length.';
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (Object.keys(local).length) return;
    save.mutate(
      {
        displayName: form.displayName.trim(),
        timezone: form.timezone,
        dayStart: form.dayStart,
        dayEnd: form.dayEnd,
        bufferMinutes: Number(form.bufferMinutes),
        minChunkMinutes: Number(form.minChunkMinutes),
        maxBlockMinutes: Number(form.maxBlockMinutes),
      },
      { onSuccess: () => setSaved(true) },
    );
  }

  const zoneList = zones.includes(form.timezone) ? zones : [form.timezone, ...zones];

  return (
    <form onSubmit={submit} className="card space-y-5 p-5" aria-label="Planner settings">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" error={server.displayName}>
          <input
            id="name"
            className="input"
            maxLength={60}
            required
            value={form.displayName}
            onChange={(e) => set('displayName', e.target.value)}
          />
        </Field>
        <Field
          label="Time zone"
          htmlFor="tz"
          error={server.timezone}
          hint="Decides what “today” and “now” mean."
        >
          <select
            id="tz"
            className="input"
            value={form.timezone}
            onChange={(e) => set('timezone', e.target.value)}
          >
            {zoneList.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-slate-900">Working day</legend>
        <p className="mb-3 text-xs text-slate-500">
          “Plan my day” only places work inside these hours.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Starts" htmlFor="day-start" error={server.dayStart}>
            <input
              id="day-start"
              type="time"
              step={900}
              className="input"
              value={form.dayStart}
              onChange={(e) => set('dayStart', e.target.value)}
            />
          </Field>
          <Field
            label="Ends"
            htmlFor="day-end"
            error={local.dayEnd ?? server.dayEnd}
            hint={span >= 60 ? formatDuration(span) : undefined}
          >
            <input
              id="day-end"
              type="time"
              step={900}
              className="input"
              value={form.dayEnd}
              onChange={(e) => set('dayEnd', e.target.value)}
            />
          </Field>
          <Field
            label="Buffer between blocks"
            htmlFor="buffer"
            error={server.bufferMinutes}
            hint="0–30 minutes"
          >
            <input
              id="buffer"
              type="number"
              min={0}
              max={30}
              step={5}
              className="input"
              value={form.bufferMinutes}
              onChange={(e) => set('bufferMinutes', e.target.value)}
            />
          </Field>
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold text-slate-900">Block lengths</legend>
        <p className="mb-3 text-xs text-slate-500">
          Long tasks are split into blocks no longer than the maximum.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Shortest task block"
            htmlFor="min-chunk"
            error={server.minChunkMinutes}
            hint="10–120 minutes"
          >
            <input
              id="min-chunk"
              type="number"
              min={10}
              max={120}
              step={5}
              className="input"
              value={form.minChunkMinutes}
              onChange={(e) => set('minChunkMinutes', e.target.value)}
            />
          </Field>
          <Field
            label="Longest task block"
            htmlFor="max-block"
            error={local.maxBlockMinutes ?? server.maxBlockMinutes}
            hint="30–240 minutes"
          >
            <input
              id="max-block"
              type="number"
              min={30}
              max={240}
              step={5}
              className="input"
              value={form.maxBlockMinutes}
              onChange={(e) => set('maxBlockMinutes', e.target.value)}
            />
          </Field>
        </div>
      </fieldset>
      {!(save.error instanceof ApiError && Object.keys(server).length) && (
        <ErrorNotice error={save.error} />
      )}
      <div className="flex items-center justify-end gap-3">
        {saved && (
          <span role="status" className="text-sm text-emerald-700">
            Saved
          </span>
        )}
        <button type="submit" className="btn-primary" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </form>
  );
}

function AreaRow({ area }: { area: Area }) {
  const { update, remove } = useAreaMutations();
  const [name, setName] = useState(area.name);
  const dirty = name.trim() !== area.name;
  return (
    <li
      className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center ${area.archived ? 'bg-slate-50' : ''}`}
    >
      <form
        className="flex min-w-0 flex-1 items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty && name.trim()) update.mutate({ id: area.id, name: name.trim() });
        }}
      >
        <label className="sr-only" htmlFor={`area-${area.id}`}>
          Area name
        </label>
        <input
          id={`area-${area.id}`}
          className="input"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {dirty && (
          <button type="submit" className="btn-secondary shrink-0" disabled={update.isPending}>
            Rename
          </button>
        )}
      </form>
      <ColorPicker
        name={area.name}
        value={area.color}
        onChange={(color) => update.mutate({ id: area.id, color })}
      />
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-xs text-slate-500">{area.openTasks} open</span>
        <button
          type="button"
          className="btn-ghost px-2 py-1 text-xs"
          onClick={() => update.mutate({ id: area.id, archived: !area.archived })}
        >
          {area.archived ? 'Unarchive' : 'Archive'}
        </button>
        <ConfirmButton
          label="Delete"
          className="btn-ghost px-2 py-1 text-xs text-red-700"
          prompt="Its tasks stay, without an area."
          confirmLabel="Delete"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(area.id)}
        />
      </div>
      <ErrorNotice error={update.error ?? remove.error} />
    </li>
  );
}

function Areas() {
  const areas = useAreas(true);
  const { create } = useAreaMutations();
  const [name, setName] = useState('');
  const [color, setColor] = useState<AreaColor>('teal');

  return (
    <section className="card overflow-hidden" aria-labelledby="areas-heading">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 id="areas-heading" className="font-semibold text-slate-900">
          Areas
        </h2>
        <p className="text-sm text-slate-500">
          Colour your day and learn estimates separately, e.g. Deep work, Admin, Learning.
        </p>
      </div>
      {areas.isLoading ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-slate-100">
          {(areas.data ?? []).map((a) => (
            <AreaRow key={a.id} area={a} />
          ))}
        </ul>
      )}
      <form
        className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          create.mutate({ name: name.trim(), color }, { onSuccess: () => setName('') });
        }}
      >
        <label className="sr-only" htmlFor="new-area">
          New area name
        </label>
        <input
          id="new-area"
          className="input sm:flex-1"
          maxLength={40}
          placeholder="New area"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <ColorPicker name="new area" value={color} onChange={setColor} />
        <button type="submit" className="btn-primary" disabled={create.isPending || !name.trim()}>
          Add area
        </button>
      </form>
      <ErrorNotice error={create.error} className="mx-5 mb-4" />
    </section>
  );
}

export function SettingsPage() {
  const { data: user } = useMe();
  if (!user) return <Spinner />;
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" subtitle={user.email} />
      <SettingsForm user={user} />
      <Areas />
    </div>
  );
}
