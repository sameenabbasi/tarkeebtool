import { describe, expect, it } from 'vitest';
import {
  cmMax,
  cmOrder,
  cmRequired,
  contentModel,
  parseContentModel,
} from '../src/advise/contentModel.ts';

describe('content models', () => {
  it('distinguishes exact from open-ended repetition and keeps first-mention order', () => {
    const cm = parseContentModel('fiil, (fail | naib_fail), maful_bih{2}, (hal & maful_bih?){1,}');
    expect(cmRequired(cm)).toEqual(new Set(['fiil', 'maful_bih', 'hal']));
    expect(cmOrder(cm)).toEqual(['fiil', 'fail', 'naib_fail', 'maful_bih', 'hal']);
    expect(cmMax(cm).get('hal')).toBe(Infinity);
    expect(cmMax(parseContentModel('maful_bih{2}')).get('maful_bih')).toBe(2);
  });

  it('has no required slots in an empty set of alternatives', () => {
    expect(cmRequired({ t: 'alt', of: [] })).toEqual(new Set());
  });

  it.each([
    ['fiil!', 'bad token at 4: !'],
    ['(fail', 'expected ), got undefined'],
    ['fiil, *', 'unexpected *'],
    ['fiil fail', 'trailing tokens from fail'],
  ])('reports syntax errors in %s but treats it as unavailable for advice', (src, message) => {
    expect(() => parseContentModel(src)).toThrow(message);
    expect(contentModel(src)).toBeNull();
  });
});
