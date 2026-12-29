import { Transform } from 'class-transformer';

/** Trims strings before validation. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_MESSAGE = 'Use a time from 00:00 to 24:00 (HH:MM).';
export const DATE_MESSAGE = 'Use a date in YYYY-MM-DD form.';
