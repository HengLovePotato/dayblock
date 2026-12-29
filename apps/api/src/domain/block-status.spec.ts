import { describe, expect, it } from 'vitest';
import { allowedActions, displayStatus, elapsedMinutes, nextStatus } from './block-status.js';
import { DomainError } from './errors.js';

describe('block state machine', () => {
  it('runs a task block through start and finish', () => {
    expect(nextStatus('TASK', 'PLANNED', 'start')).toBe('ACTIVE');
    expect(nextStatus('TASK', 'ACTIVE', 'finish')).toBe('DONE');
    expect(nextStatus('TASK', 'PLANNED', 'finish')).toBe('DONE');
  });

  it('can stop a running block, reopen a finished one and restore a skipped one', () => {
    expect(nextStatus('TASK', 'ACTIVE', 'stop')).toBe('PLANNED');
    expect(nextStatus('TASK', 'DONE', 'reopen')).toBe('PLANNED');
    expect(nextStatus('TASK', 'PLANNED', 'skip')).toBe('SKIPPED');
    expect(nextStatus('TASK', 'SKIPPED', 'restore')).toBe('PLANNED');
  });

  it('rejects impossible moves with the allowed actions in the details', () => {
    try {
      nextStatus('TASK', 'DONE', 'start');
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe('INVALID_TRANSITION');
      expect((error as DomainError).details).toMatchObject({ allowed: ['reopen'] });
    }
    expect(() => nextStatus('TASK', 'ACTIVE', 'skip')).toThrow(/Cannot skip an? active/);
  });

  it('only lets events and breaks be skipped and restored', () => {
    expect(allowedActions('EVENT', 'PLANNED')).toEqual(['skip']);
    expect(allowedActions('BREAK', 'SKIPPED')).toEqual(['restore']);
    expect(() => nextStatus('EVENT', 'PLANNED', 'start')).toThrow(DomainError);
  });

  it('lists actions for each task status', () => {
    expect(allowedActions('TASK', 'PLANNED')).toEqual(['start', 'finish', 'skip']);
    expect(allowedActions('TASK', 'ACTIVE')).toEqual(['finish', 'stop']);
  });
});

describe('displayStatus', () => {
  it('never marks events or breaks as missed', () => {
    for (const kind of ['EVENT', 'BREAK'] as const) {
      expect(
        displayStatus({ kind, status: 'PLANNED', day: '2026-12-29', end: 600 }, '2026-12-30', 0),
      ).toBe('PLANNED');
    }
  });

  it('marks planned blocks in the past as missed', () => {
    expect(
      displayStatus(
        { kind: 'TASK', status: 'PLANNED', day: '2026-12-29', end: 600 },
        '2026-12-30',
        0,
      ),
    ).toBe('MISSED');
    expect(
      displayStatus(
        { kind: 'TASK', status: 'PLANNED', day: '2026-12-30', end: 600 },
        '2026-12-30',
        600,
      ),
    ).toBe('MISSED');
    expect(
      displayStatus(
        { kind: 'TASK', status: 'PLANNED', day: '2026-12-30', end: 600 },
        '2026-12-30',
        599,
      ),
    ).toBe('PLANNED');
    expect(
      displayStatus({ kind: 'TASK', status: 'DONE', day: '2026-12-29', end: 600 }, '2026-12-30', 0),
    ).toBe('DONE');
  });
});

describe('elapsedMinutes', () => {
  it('rounds to whole minutes within 1..1440', () => {
    const start = new Date('2026-12-30T01:00:00Z');
    expect(elapsedMinutes(start, new Date('2026-12-30T01:44:40Z'))).toBe(45);
    expect(elapsedMinutes(start, new Date('2026-12-30T01:00:10Z'))).toBe(1);
    expect(elapsedMinutes(start, new Date('2027-01-02T01:00:00Z'))).toBe(1440);
  });
});
