/**
 * Estimate calibration: how long work really takes compared with the user's guess.
 *
 * Every task closed as DONE with logged time gives one sample, actual ÷ estimate. An area's factor
 * is the median of its most recent samples, clamped so one wild task cannot wreck tomorrow's plan.
 * With too few samples the factor stays at 1 and is reported as not yet confident.
 */
import { roundUpTo } from './time.js';

export const CALIBRATION_WINDOW = 10;
export const CALIBRATION_MIN_SAMPLES = 3;
export const FACTOR_MIN = 0.5;
export const FACTOR_MAX = 3;

export interface CalibrationSample {
  estimateMinutes: number;
  actualMinutes: number;
}

export interface Calibration {
  /** Multiply an estimate by this to forecast real minutes. */
  factor: number;
  /** Samples used (at most CALIBRATION_WINDOW). */
  samples: number;
  /** False until CALIBRATION_MIN_SAMPLES samples exist; the factor is then 1. */
  confident: boolean;
}

export function ratioOf(sample: CalibrationSample): number {
  return sample.actualMinutes / sample.estimateMinutes;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** `recentFirst` must be ordered newest first; only the newest CALIBRATION_WINDOW are used. */
export function calibrate(recentFirst: readonly CalibrationSample[]): Calibration {
  const used = recentFirst
    .filter((s) => s.estimateMinutes > 0 && s.actualMinutes > 0)
    .slice(0, CALIBRATION_WINDOW);
  if (used.length < CALIBRATION_MIN_SAMPLES) {
    return { factor: 1, samples: used.length, confident: false };
  }
  const raw = median(used.map(ratioOf));
  const clamped = Math.min(FACTOR_MAX, Math.max(FACTOR_MIN, raw));
  return { factor: Math.round(clamped * 100) / 100, samples: used.length, confident: true };
}

/** Real minutes the planner expects a task to take, rounded up to 5 minutes. */
export function forecastMinutes(estimateMinutes: number, factor: number): number {
  return roundUpTo(estimateMinutes * factor, 5);
}

export interface NeedInput {
  estimateMinutes: number;
  factor: number;
  /** Minutes already worked (DONE blocks). */
  loggedMinutes: number;
  /** Minutes already on the plan from the planning day onwards (PLANNED or ACTIVE blocks). */
  scheduledMinutes: number;
  minChunkMinutes: number;
}

/**
 * Minutes still to put on the plan for an open task:
 * - the calibrated forecast minus logged and scheduled minutes, rounded up to 5;
 * - a remainder shorter than the minimum chunk is ignored when blocks are already scheduled (they
 *   absorb it), and rounded up to one chunk when nothing is scheduled (the planner never creates
 *   blocks shorter than that);
 * - when the work has used up its forecast but the task is still open and nothing is scheduled,
 *   one more chunk is needed: the task is clearly not finished.
 */
export function neededMinutes(input: NeedInput): number {
  const forecast = forecastMinutes(input.estimateMinutes, input.factor);
  const remaining = forecast - input.loggedMinutes - input.scheduledMinutes;
  if (remaining >= input.minChunkMinutes) return roundUpTo(remaining, 5);
  return input.scheduledMinutes === 0 ? input.minChunkMinutes : 0;
}
