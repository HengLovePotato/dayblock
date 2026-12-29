import { describe, expect, it } from 'vitest';
import { CALIBRATION_WINDOW, calibrate, forecastMinutes, neededMinutes } from './calibration.js';

const sample = (estimateMinutes: number, actualMinutes: number) => ({
  estimateMinutes,
  actualMinutes,
});

describe('calibrate', () => {
  it('stays at 1 until there are three samples', () => {
    expect(calibrate([])).toEqual({ factor: 1, samples: 0, confident: false });
    expect(calibrate([sample(60, 120), sample(30, 60)])).toEqual({
      factor: 1,
      samples: 2,
      confident: false,
    });
  });

  it('uses the median ratio so one outlier does not dominate', () => {
    const result = calibrate([sample(60, 90), sample(30, 42), sample(60, 300), sample(20, 28)]);
    // ratios 1.5, 1.4, 5, 1.4 → median 1.45
    expect(result).toEqual({ factor: 1.45, samples: 4, confident: true });
  });

  it('only looks at the most recent samples', () => {
    const recent = Array.from({ length: CALIBRATION_WINDOW }, () => sample(60, 60));
    const old = Array.from({ length: 20 }, () => sample(60, 180));
    expect(calibrate([...recent, ...old]).factor).toBe(1);
    expect(calibrate([...recent, ...old]).samples).toBe(CALIBRATION_WINDOW);
  });

  it('clamps extreme factors', () => {
    expect(calibrate([sample(10, 100), sample(10, 90), sample(10, 80)]).factor).toBe(3);
    expect(calibrate([sample(100, 10), sample(100, 20), sample(100, 30)]).factor).toBe(0.5);
  });

  it('ignores samples without time', () => {
    expect(calibrate([sample(60, 0), sample(60, 60), sample(60, 60)]).samples).toBe(2);
  });
});

describe('forecast and need', () => {
  it('scales an estimate and rounds up to 5 minutes', () => {
    expect(forecastMinutes(60, 1.45)).toBe(90);
    expect(forecastMinutes(25, 1)).toBe(25);
    expect(forecastMinutes(30, 0.8)).toBe(25);
  });

  const base = { estimateMinutes: 60, factor: 1.5, minChunkMinutes: 25 };

  it('subtracts logged and scheduled time from the forecast', () => {
    expect(neededMinutes({ ...base, loggedMinutes: 0, scheduledMinutes: 0 })).toBe(90);
    expect(neededMinutes({ ...base, loggedMinutes: 30, scheduledMinutes: 0 })).toBe(60);
    expect(neededMinutes({ ...base, loggedMinutes: 30, scheduledMinutes: 60 })).toBe(0);
  });

  it('never asks for less than a minimum chunk', () => {
    expect(neededMinutes({ ...base, loggedMinutes: 80, scheduledMinutes: 0 })).toBe(25);
  });

  it('lets already scheduled blocks absorb a short remainder', () => {
    expect(neededMinutes({ ...base, loggedMinutes: 0, scheduledMinutes: 80 })).toBe(0);
    expect(neededMinutes({ ...base, loggedMinutes: 0, scheduledMinutes: 65 })).toBe(25);
  });

  it('asks for one more chunk when an open task has overrun with nothing scheduled', () => {
    expect(neededMinutes({ ...base, loggedMinutes: 120, scheduledMinutes: 0 })).toBe(25);
    expect(neededMinutes({ ...base, loggedMinutes: 120, scheduledMinutes: 30 })).toBe(0);
  });
});
