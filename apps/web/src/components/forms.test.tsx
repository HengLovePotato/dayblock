import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { Area } from '../api/types';
import { task } from '../test/fixtures';
import { BlockForm } from './BlockForm';
import { TaskForm } from './TaskForm';

const areas: Area[] = [
  { id: 'a1', name: 'Deep work', color: 'violet', archived: false, openTasks: 2, createdAt: '' },
  { id: 'a2', name: 'Old', color: 'slate', archived: true, openTasks: 0, createdAt: '' },
];

describe('BlockForm', () => {
  it('creates an event with a title and times', async () => {
    const onSubmit = vi.fn();
    render(
      <BlockForm
        date="2027-03-10"
        initial={{ start: '10:30', end: '11:30' }}
        tasks={[task()]}
        onSubmit={onSubmit}
        onCancel={() => {}}
      />,
    );
    await userEvent.click(screen.getByLabelText('Event'));
    await userEvent.click(screen.getByRole('button', { name: 'Add block' }));
    expect(screen.getByText('Give the block a title.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Title'), 'Dentist');
    await userEvent.click(screen.getByRole('button', { name: 'Add block' }));
    expect(onSubmit).toHaveBeenCalledWith({
      date: '2027-03-10',
      kind: 'EVENT',
      title: 'Dentist',
      start: '10:30',
      end: '11:30',
      pinned: false,
    });
  });

  it('lists open tasks with what they still need', async () => {
    const onSubmit = vi.fn();
    render(
      <BlockForm
        date="2027-03-10"
        initial={{}}
        tasks={[task()]}
        onSubmit={onSubmit}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByRole('option', { name: 'Write report (needs 1h 25m)' })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Task' }), 't1');
    await userEvent.click(screen.getByRole('button', { name: 'Add block' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ kind: 'TASK', taskId: 't1' }));
  });

  it('shows the server overlap message', () => {
    render(
      <BlockForm
        date="2027-03-10"
        initial={{}}
        tasks={[]}
        error={new ApiError(409, 'OVERLAP', 'That overlaps "Call" (10:00–11:00).')}
        onSubmit={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('That overlaps "Call"');
  });
});

describe('TaskForm', () => {
  it('validates and submits a new task, hiding archived areas', async () => {
    const onSubmit = vi.fn();
    render(<TaskForm areas={areas} onSubmit={onSubmit} />);
    expect(screen.queryByRole('option', { name: 'Old' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save task' }));
    expect(screen.getByText('Give the task a title.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Title'), 'Write chapter');
    await userEvent.click(screen.getByRole('button', { name: '90m' }));
    await userEvent.selectOptions(screen.getByLabelText('Area'), 'a1');
    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'HIGH');
    await userEvent.click(screen.getByRole('button', { name: 'Save task' }));
    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Write chapter',
      notes: '',
      estimateMinutes: 90,
      priority: 'HIGH',
      dueDate: null,
      areaId: 'a1',
    });
  });

  it('shows field errors from the API', () => {
    const error = new ApiError(422, 'VALIDATION_FAILED', 'Estimate at least 5 minutes.', {
      fields: [{ field: 'estimateMinutes', messages: ['Estimate at least 5 minutes.'] }],
    });
    render(<TaskForm task={task()} areas={areas} error={error} onSubmit={() => {}} />);
    expect(screen.getByText('Estimate at least 5 minutes.')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Write report');
  });
});
