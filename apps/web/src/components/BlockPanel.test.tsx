import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { block } from '../test/fixtures';
import { mockFetch, renderWithProviders } from '../test/utils';
import { BlockPanel } from './BlockPanel';

describe('BlockPanel', () => {
  it('offers the actions the API allows and starts a block', async () => {
    const calls = mockFetch((url) =>
      url.endsWith('/start')
        ? { body: block({ status: 'ACTIVE', displayStatus: 'ACTIVE' }) }
        : undefined,
    );
    renderWithProviders(<BlockPanel block={block()} onClose={() => {}} />);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log as done' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reopen' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() =>
      expect(calls.some((c) => c.url === '/api/blocks/b1/start' && c.method === 'POST')).toBe(true),
    );
  });

  it('finishes with logged minutes and can finish the task', async () => {
    const calls = mockFetch((url) => (url.endsWith('/finish') ? { body: block() } : undefined));
    renderWithProviders(
      <BlockPanel
        block={block({
          status: 'ACTIVE',
          displayStatus: 'ACTIVE',
          actions: ['finish', 'stop'],
          startedAt: new Date(Date.now() - 42 * 60_000).toISOString(),
        })}
        onClose={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const input = screen.getByLabelText('Minutes worked');
    expect(input).toHaveValue(42);
    await userEvent.clear(input);
    await userEvent.type(input, '0');
    expect(screen.getByText('Enter 1–1440 minutes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Log/ })).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, '50');
    await userEvent.click(screen.getByLabelText('The task is finished'));
    await userEvent.click(screen.getByRole('button', { name: 'Log 50m' }));
    await waitFor(() =>
      expect(calls.find((c) => c.url === '/api/blocks/b1/finish')?.body).toEqual({
        actualMinutes: 50,
        taskDone: true,
      }),
    );
  });

  it('shows API errors', async () => {
    mockFetch(() => ({
      status: 409,
      body: { error: { code: 'ALREADY_ACTIVE', message: '"Other" is still running.' } },
    }));
    renderWithProviders(<BlockPanel block={block()} onClose={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('"Other" is still running.');
  });

  it('only lets events be skipped, and edits times of planned blocks', async () => {
    const calls = mockFetch((_url, init) =>
      init.method === 'PATCH' ? { body: block() } : undefined,
    );
    const { unmount } = renderWithProviders(
      <BlockPanel
        block={block({
          kind: 'EVENT',
          title: 'Call',
          task: null,
          area: null,
          pinned: true,
          actions: ['skip'],
        })}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pin' })).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<BlockPanel block={block()} onClose={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit times' }));
    const [start, end] = screen.getAllByDisplayValue(/:/) as HTMLInputElement[];
    await userEvent.clear(start!);
    await userEvent.type(start!, '13:00');
    await userEvent.clear(end!);
    await userEvent.type(end!, '14:30');
    await userEvent.click(screen.getByRole('button', { name: 'Save times' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
        start: '13:00',
        end: '14:30',
      }),
    );
  });
});
