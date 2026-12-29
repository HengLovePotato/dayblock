import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PlanResult } from '../api/types';
import { deep } from '../test/fixtures';
import { mockFetch, renderWithProviders } from '../test/utils';
import { PlanDialog } from './PlanDialog';
import { ReflowDialog } from './ReflowDialog';

const result = (applied: boolean): PlanResult => ({
  date: '2027-03-10',
  applied,
  window: { start: '09:00', end: '17:00', minutes: 480 },
  proposals: [
    { taskId: 't1', title: 'Write report', area: deep, start: '10:30', end: '12:00', minutes: 90 },
    { taskId: 't2', title: 'Email', area: null, start: '12:05', end: '12:35', minutes: 30 },
  ],
  unplaced: [
    {
      taskId: 't3',
      title: 'Big thing',
      neededMinutes: 240,
      placedMinutes: 60,
      reason: 'PARTLY_PLACED',
    },
  ],
  freeMinutesBefore: 390,
  freeMinutesAfter: 0,
  blocks: [],
});

describe('PlanDialog', () => {
  it('previews the plan and applies it', async () => {
    const calls = mockFetch((_url, init) => {
      const body = JSON.parse(String(init.body)) as { apply: boolean };
      return { body: result(body.apply) };
    });
    const onClose = vi.fn();
    renderWithProviders(<PlanDialog date="2027-03-10" dayLabel="Today" onClose={onClose} />);
    expect(await screen.findByText('Write report')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Plan my day' })).toBeInTheDocument();
    expect(screen.getByText('Only part fits · 1h of 4h')).toBeInTheDocument();
    expect(calls[0]).toMatchObject({
      url: '/api/days/2027-03-10/plan',
      body: { apply: false, allowSplit: true },
    });

    await userEvent.click(screen.getByLabelText('Split long tasks across gaps'));
    await waitFor(() =>
      expect(calls.at(-1)?.body).toMatchObject({ apply: false, allowSplit: false }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Add 2 blocks' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls.at(-1)?.body).toMatchObject({ apply: true, allowSplit: false });
  });

  it('says so when there is nothing to plan', async () => {
    mockFetch(() => ({ body: { ...result(false), proposals: [], unplaced: [] } }));
    renderWithProviders(<PlanDialog date="2027-03-11" dayLabel="Tomorrow" onClose={() => {}} />);
    expect(
      await screen.findByText('Every open task already has enough time planned.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nothing to add' })).toBeDisabled();
  });
});

describe('ReflowDialog', () => {
  it('shows moves and bumped blocks, then applies from the previewed time', async () => {
    const calls = mockFetch((_url, init) => {
      const body = JSON.parse(String(init.body)) as { apply: boolean };
      return {
        body: {
          date: '2027-03-10',
          from: '10:15',
          applied: body.apply,
          moves: [
            {
              blockId: 'b1',
              title: 'Write report',
              from: { start: '09:00', end: '10:00', minutes: 60 },
              to: { start: '10:15', end: '11:15', minutes: 60 },
            },
          ],
          bumped: [{ blockId: 'b2', title: 'Late task', start: '16:00', end: '17:00' }],
          unchanged: 0,
          blocks: [],
        },
      };
    });
    const onClose = vi.fn();
    renderWithProviders(<ReflowDialog date="2027-03-10" onClose={onClose} />);
    expect(await screen.findByText('Write report')).toBeInTheDocument();
    expect(screen.getByText('10:15–11:15')).toBeInTheDocument();
    expect(screen.getByText('No longer fits today')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Move blocks' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls.at(-1)?.body).toEqual({ apply: true, from: '10:15' });
  });

  it('reports when the day is on track', async () => {
    mockFetch(() => ({
      body: {
        date: '2027-03-10',
        from: '08:00',
        applied: false,
        moves: [],
        bumped: [],
        unchanged: 3,
        blocks: [],
      },
    }));
    renderWithProviders(<ReflowDialog date="2027-03-10" onClose={() => {}} />);
    expect(await screen.findByText('You’re on track: nothing needs to move.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move blocks' })).not.toBeInTheDocument();
  });
});
