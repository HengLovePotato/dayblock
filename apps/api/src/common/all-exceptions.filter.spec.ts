import { describe, expect, it } from 'vitest';
import { isOverlapViolation } from './all-exceptions.filter.js';

describe('isOverlapViolation', () => {
  it('finds the exclusion constraint in the error, its cause chain or its metadata', () => {
    expect(
      isOverlapViolation(
        new Error('conflicting key value violates exclusion constraint "blocks_no_overlap"'),
      ),
    ).toBe(true);
    expect(isOverlapViolation(new Error('wrapped', { cause: { code: '23P01' } }))).toBe(true);
    expect(
      isOverlapViolation({ meta: { driverAdapterError: { cause: { originalCode: '23P01' } } } }),
    ).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isOverlapViolation(new Error('duplicate key value violates unique constraint'))).toBe(
      false,
    );
    expect(isOverlapViolation(null)).toBe(false);
    expect(isOverlapViolation('text')).toBe(false);
  });
});
