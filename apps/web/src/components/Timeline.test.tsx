import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { block, day } from '../test/fixtures';
import { Timeline } from './Timeline';

describe('Timeline', () => {
  it('draws live blocks with their status and hides skipped ones', () => {
    const d = day({
      blocks: [
        block({ displayStatus: 'MISSED' }),
        block({
          id: 'done',
          start: '11:00',
          end: '11:30',
          durationMinutes: 30,
          status: 'DONE',
          displayStatus: 'DONE',
          actualMinutes: 40,
        }),
        block({ id: 'skip', title: 'Skipped thing', status: 'SKIPPED', displayStatus: 'SKIPPED' }),
      ],
    });
    render(<Timeline day={d} selectedId={null} onSelect={() => {}} />);
    const cards = screen.getAllByTestId('timeline-block');
    expect(cards.map((c) => c.dataset.status)).toEqual(['MISSED', 'DONE']);
    expect(
      screen.getByRole('button', { name: /Write report, 09:00 to 10:00, Missed/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Skipped thing')).not.toBeInTheDocument();
  });

  it('places blocks by time and marks now', () => {
    render(<Timeline day={day()} selectedId={null} onSelect={() => {}} />);
    const [first, event] = screen.getAllByTestId('timeline-block');
    expect(first!.style.top).toBe('0px');
    expect(parseFloat(event!.style.top)).toBeCloseTo(60 * 1.15);
    expect(screen.getByTestId('now-line')).toHaveTextContent('09:30');
  });

  it('selects blocks and offers free gaps', async () => {
    const onSelect = vi.fn();
    const onAddInGap = vi.fn();
    render(<Timeline day={day()} selectedId="b1" onSelect={onSelect} onAddInGap={onAddInGap} />);
    expect(screen.getByRole('button', { name: /^Write report/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: /^Stand-up/ }));
    expect(onSelect).toHaveBeenCalledWith('e1');
    await userEvent.click(screen.getByRole('button', { name: /free time 10:30–17:00/ }));
    expect(onAddInGap).toHaveBeenCalledWith({ start: '10:30', end: '17:00', minutes: 390 });
  });

  it('has no gap buttons for past days', () => {
    render(<Timeline day={day({ now: null })} selectedId={null} onSelect={() => {}} />);
    expect(screen.queryByRole('button', { name: /free time/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('now-line')).not.toBeInTheDocument();
  });
});
