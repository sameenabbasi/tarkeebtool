import { GEOMETRY, type Measure } from '@tarkeeb/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

const measure: Measure = {
  sentence: () => 10,
  typeChip: () => 10,
  roleChip: () => 10,
  label: () => 10,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('transliteration layout', () => {
  it('makes room for a Latin line in every chip row, on either geometry', async () => {
    const { withTranslit } = await import('./translitLayout.ts');
    for (const geo of [GEOMETRY.standard, GEOMETRY.compact]) {
      const t = withTranslit(geo);
      expect(t.roleHeight).toBeGreaterThan(geo.roleHeight);
      expect(t.barY).toBeGreaterThan(geo.barY);
      expect(t.rowLabels === null).toBe(geo.rowLabels === null);
    }
    expect(withTranslit({ ...GEOMETRY.standard, rowLabels: null }).rowLabels).toBeNull();
  });

  it('widens a chip to its Latin line, and leaves unknown labels alone', async () => {
    const { withTranslitMeasure } = await import('./translitLayout.ts');
    const m = withTranslitMeasure(measure, 'standard');
    expect(m.sentence).toBe(measure.sentence);
    expect(m.roleChip('مفعول به')).toBeGreaterThan(10);
    expect(m.roleChip('مفعول به')).toBe(m.roleChip('مفعول به'));
    expect(withTranslitMeasure(measure, 'compact').typeChip('اسم')).toBeGreaterThanOrEqual(10);
    expect(m.label('غيرمعروفة')).toBe(10);
  });

  it('measures with a canvas where there is one', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      font: '',
      measureText: (t: string) => ({ width: t.length * 100 }),
    } as unknown as CanvasRenderingContext2D);
    const { withTranslitMeasure } = await import('./translitLayout.ts');
    expect(withTranslitMeasure(measure, 'standard').roleChip('فاعل')).toBe('fāʿil'.length * 100);
  });
});
