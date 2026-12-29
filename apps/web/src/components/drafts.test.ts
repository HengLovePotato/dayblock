import { describe, expect, it } from 'vitest';
import { task } from '../test/fixtures';
import { type BlockDraft, toBlockInput, validateDraft } from './block-draft';
import { draftFromTask, toTaskInput, validateTask } from './task-draft';

const draft = (o: Partial<BlockDraft> = {}): BlockDraft => ({
  kind: 'TASK',
  taskId: 't1',
  title: '',
  start: '09:00',
  end: '10:00',
  pinned: false,
  ...o,
});

describe('block drafts', () => {
  it('needs a task for task blocks and a title for others', () => {
    expect(validateDraft(draft({ taskId: '' }))).toEqual({ taskId: 'Pick a task.' });
    expect(validateDraft(draft({ kind: 'EVENT', title: '  ' }))).toEqual({
      title: 'Give the block a title.',
    });
  });

  it('needs at least five minutes', () => {
    expect(validateDraft(draft({ end: '09:04' })).end).toMatch(/5 minutes/);
    expect(validateDraft(draft({ end: '08:00' })).end).toBeDefined();
    expect(validateDraft(draft())).toEqual({});
  });

  it('sends only the fields of its kind', () => {
    expect(toBlockInput('2027-03-10', draft({ title: 'ignored' }))).toEqual({
      date: '2027-03-10',
      kind: 'TASK',
      taskId: 't1',
      start: '09:00',
      end: '10:00',
      pinned: false,
    });
    expect(
      toBlockInput('2027-03-10', draft({ kind: 'BREAK', title: ' Walk ', pinned: true })),
    ).toEqual({
      date: '2027-03-10',
      kind: 'BREAK',
      title: 'Walk',
      start: '09:00',
      end: '10:00',
      pinned: true,
    });
  });
});

describe('task drafts', () => {
  it('round-trips a task and maps empty fields to null', () => {
    const d = draftFromTask(task({ dueDate: '2027-03-12' }));
    expect(d).toMatchObject({ title: 'Write report', estimateMinutes: '60', areaId: 'area-deep' });
    expect(toTaskInput({ ...d, dueDate: '', areaId: '', title: ' X ' })).toMatchObject({
      title: 'X',
      dueDate: null,
      areaId: null,
      estimateMinutes: 60,
    });
  });

  it('validates title and estimate', () => {
    expect(validateTask({ ...draftFromTask(), title: '' }).title).toBeDefined();
    expect(
      validateTask({ ...draftFromTask(), title: 'x', estimateMinutes: '3' }).estimateMinutes,
    ).toBeDefined();
    expect(
      validateTask({ ...draftFromTask(), title: 'x', estimateMinutes: '12.5' }).estimateMinutes,
    ).toBeDefined();
    expect(validateTask({ ...draftFromTask(), title: 'x' })).toEqual({});
  });
});
