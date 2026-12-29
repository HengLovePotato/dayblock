import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { CalibrationReport, DayReview, Week } from '../api/types';
import { day, deep, task, user } from '../test/fixtures';
import { mockFetch, renderWithProviders } from '../test/utils';
import { DayPage } from './DayPage';
import { InsightsPage } from './InsightsPage';
import { LoginPage } from './LoginPage';
import { ReviewPage } from './ReviewPage';
import { TasksPage } from './TasksPage';

const week: Week = {
  start: '2027-03-08',
  end: '2027-03-14',
  days: Array.from({ length: 7 }, (_, i) => ({
    date: `2027-03-${String(8 + i).padStart(2, '0')}`,
    plannedFocusMinutes: i < 3 ? 120 : 0,
    doneFocusMinutes: i < 2 ? 90 : 0,
    byArea: i < 2 ? [{ areaId: deep.id, minutes: 90 }] : [],
  })),
  areas: [deep],
  totals: { plannedFocusMinutes: 360, doneFocusMinutes: 180, tasksCompleted: 2 },
  previousWeek: { doneFocusMinutes: 240 },
};

describe('DayPage', () => {
  it('shows the day, its totals and tasks that still need time', async () => {
    mockFetch((url) => {
      if (url === '/api/auth/session') return { body: { user } };
      if (url.startsWith('/api/days/2027-03-10')) return { body: day() };
      if (url.startsWith('/api/tasks'))
        return { body: [task(), task({ id: 't2', title: 'Planned already', neededMinutes: 0 })] };
      return undefined;
    });
    renderWithProviders(<DayPage />, { route: '/day/2027-03-10', path: '/day/:date' });
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByText(/now 09:30/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Plan my day/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Running late/ })).toBeInTheDocument();
    expect(screen.getByText('6h 30m')).toBeInTheDocument(); // free
    expect(await screen.findByText('needs 1h 25m')).toBeInTheDocument();
    expect(screen.queryByText('Planned already')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Write report, 09:00/ }));
    expect(screen.getByRole('region', { name: 'Selected block' })).toHaveTextContent(
      'Write report',
    );
  });

  it('hides planning on past days', async () => {
    mockFetch((url) => {
      if (url === '/api/auth/session') return { body: { user } };
      if (url.startsWith('/api/days/'))
        return {
          body: day({ date: '2027-03-01', isToday: false, isPast: true, now: null, freeGaps: [] }),
        };
      if (url.startsWith('/api/tasks')) return { body: [] };
      return undefined;
    });
    renderWithProviders(<DayPage />, { route: '/day/2027-03-01', path: '/day/:date' });
    expect(await screen.findByText(/past day/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Plan/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Running late/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review this day' })).toHaveAttribute(
      'href',
      '/review/2027-03-01',
    );
  });
});

describe('TasksPage', () => {
  it('lists tasks with forecasts and filters by status', async () => {
    const calls = mockFetch((url) => {
      if (url === '/api/auth/session') return { body: { user } };
      if (url.startsWith('/api/areas'))
        return { body: [{ ...deep, archived: false, openTasks: 1, createdAt: '' }] };
      if (url.startsWith('/api/tasks'))
        return { body: [task({ dueDate: '2000-01-01', priority: 'HIGH' })] };
      return undefined;
    });
    renderWithProviders(<TasksPage />, { route: '/tasks', path: '/tasks' });
    expect(await screen.findByText('Write report')).toBeInTheDocument();
    expect(screen.getByText(/days overdue/)).toBeInTheDocument();
    expect(screen.getByText('High')).toBeInTheDocument();
    expect(screen.getByText('→ 1h 25m')).toBeInTheDocument();
    expect(screen.getByText('1 open · 1h 25m still to plan')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Done' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/tasks?status=DONE')).toBe(true));
  });
});

describe('InsightsPage', () => {
  it('explains calibration overall and per area', async () => {
    const report: CalibrationReport = {
      overall: { factor: 1.2, samples: 8, confident: true, recent: [] },
      areas: [
        {
          area: deep,
          factor: 1.4,
          samples: 5,
          confident: true,
          recent: [],
          effectiveFactor: 1.4,
          source: 'AREA',
        },
        {
          area: { id: 'a2', name: 'Home', color: 'amber' },
          factor: 1,
          samples: 1,
          confident: false,
          recent: [],
          effectiveFactor: 1.2,
          source: 'OVERALL',
        },
      ],
      minimumSamples: 3,
    };
    mockFetch((url) => {
      if (url === '/api/auth/session') return { body: { user } };
      if (url === '/api/insights/calibration') return { body: report };
      if (url.startsWith('/api/insights/week')) return { body: week };
      return undefined;
    });
    renderWithProviders(<InsightsPage />);
    expect(await screen.findByText('Your work takes 1.20× your estimate')).toBeInTheDocument();
    expect(screen.getByText('Deep work takes 1.40× your estimate.')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 tasks so far: using your overall factor.')).toBeInTheDocument();
    expect(await screen.findByText('3h logged of 6h planned')).toBeInTheDocument();
  });
});

describe('ReviewPage', () => {
  it('summarises a day and plans the carry-over for tomorrow', async () => {
    const review: DayReview = {
      date: '2026-03-09',
      plannedFocusMinutes: 240,
      doneFocusMinutes: 150,
      blocks: { total: 4, done: 2, skipped: 1, missed: 1, open: 0 },
      followThroughPercent: 50,
      byArea: [{ area: deep, minutes: 150 }],
      estimates: [
        {
          taskId: 't1',
          title: 'Write report',
          area: deep,
          estimateMinutes: 60,
          actualMinutes: 95,
          ratio: 1.58,
          verdict: 'OVER',
        },
      ],
      carryOver: [{ taskId: 't2', title: 'Slides', neededMinutes: 60 }],
    };
    const calls = mockFetch((url) => {
      if (url === '/api/auth/session') return { body: { user } };
      if (url.endsWith('/review')) return { body: review };
      if (url.startsWith('/api/insights/week')) return { body: week };
      if (url.endsWith('/plan'))
        return { body: { applied: true, proposals: [], unplaced: [], blocks: [] } };
      return undefined;
    });
    renderWithProviders(<ReviewPage />, { route: '/review/2026-03-09', path: '/review/:date' });
    expect(await screen.findByText('50%')).toBeInTheDocument();
    expect(screen.getByText('2 of 4 task blocks done')).toBeInTheDocument();
    expect(screen.getByText('took longer')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Plan these tomorrow' }));
    await waitFor(() =>
      expect(calls.find((c) => c.url.endsWith('/plan'))?.body).toEqual({
        apply: true,
        taskIds: ['t2'],
      }),
    );
  });
});

describe('LoginPage', () => {
  it('signs in and shows API errors', async () => {
    const calls = mockFetch((url) => {
      if (url === '/api/auth/login') {
        return {
          status: 401,
          body: {
            error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
          },
        };
      }
      return undefined;
    });
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), 'maya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'nope-nope');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(calls[0]).toMatchObject({
      method: 'POST',
      body: { email: 'maya@example.com', password: 'nope-nope' },
    });
  });
});
