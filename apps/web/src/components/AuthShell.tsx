import type { ReactNode } from 'react';
import { CheckIcon } from './icons';
import { Logo } from './Logo';

const POINTS = [
  '“Plan my day” fits your tasks around meetings and breaks',
  'Running late? Reflow pushes the rest of the day, never your meetings',
  'Learns how long your work really takes, area by area',
];

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-brand-800 p-12 text-white lg:flex">
        <span className="text-xl">
          <Logo />
        </span>
        <div>
          <h2 className="max-w-md text-4xl leading-tight font-bold">
            Give every task a time, and an honest one.
          </h2>
          <ul className="mt-8 space-y-3 text-brand-100">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3">
                <CheckIcon className="mt-0.5 shrink-0 text-amber-300" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-brand-200">
          Time-blocking for people whose days don’t go to plan.
        </p>
      </aside>
      <main className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <span className="mb-8 block text-xl lg:hidden">
            <Logo />
          </span>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
