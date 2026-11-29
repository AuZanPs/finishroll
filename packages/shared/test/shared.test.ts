import { describe, expect, it } from 'vitest';
import { extractBibsFromModel, normalizeBib, parseBibList, splitRevenue } from '../src';

describe('splitRevenue', () => {
  it('always adds up to gross', () => {
    for (const gross of [0, 1, 25_000, 75_000, 99_999]) {
      const lines = splitRevenue({
        gross,
        platformFeePct: 10,
        photographerSharePct: 70,
        photographers: ['a', 'b', 'a', null],
      });
      expect(lines.reduce((s, l) => s + l.amount, 0)).toBe(gross);
    }
  });

  it('splits a bundle by photo count', () => {
    const lines = splitRevenue({
      gross: 100_000,
      platformFeePct: 10,
      photographerSharePct: 50,
      photographers: ['a', 'a', 'a', 'b', 'b'],
    });
    expect(lines).toEqual([
      { party: 'platform', userId: null, amount: 10_000 },
      { party: 'photographer', userId: 'a', amount: 27_000 },
      { party: 'photographer', userId: 'b', amount: 18_000 },
      { party: 'organizer', userId: null, amount: 45_000 },
    ]);
  });

  it('gives the organizer everything after the fee when it shot every photo', () => {
    const lines = splitRevenue({
      gross: 25_000,
      platformFeePct: 10,
      photographerSharePct: 70,
      photographers: [null],
    });
    expect(lines).toEqual([
      { party: 'platform', userId: null, amount: 2_500 },
      { party: 'organizer', userId: null, amount: 22_500 },
    ]);
  });
});

describe('bibs', () => {
  it('normalizes', () => {
    expect(normalizeBib(' 0042 ')).toBe('42');
    expect(normalizeBib('hm-207')).toBe('HM207');
    expect(normalizeBib('abc')).toBeNull();
    expect(normalizeBib('')).toBeNull();
  });

  it('parses lists', () => {
    expect(parseBibList('1024, 0042\n1024 HM-7')).toEqual(['1024', '42', 'HM7']);
  });

  it('reads a model answer in any wrapper', () => {
    expect(extractBibsFromModel('```json\n{"bibs": ["1024", "0389"]}\n```')).toEqual([
      '1024',
      '389',
    ]);
    expect(extractBibsFromModel('[ "5512" ]')).toEqual(['5512']);
    expect(extractBibsFromModel('I can see bib 1024 and 2210.')).toEqual(['1024', '2210']);
    expect(extractBibsFromModel('{"bibs": []}')).toEqual([]);
  });
});

describe('event schemas', async () => {
  const { createEventSchema, updateEventSchema } = await import('../src');
  it('fills defaults on create only', () => {
    expect(createEventSchema.parse({ name: 'Fun Run', date: '2026-12-07', city: 'Jakarta' }).mode).toBe('sell');
    expect(updateEventSchema.parse({ status: 'published' })).toEqual({ status: 'published' });
  });
});
