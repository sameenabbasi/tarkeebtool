import { expect, it, vi } from 'vitest';
import { particleOf } from '../src/registry/index.ts';

// Exercise the spec §10.5 distinction with both citations in one registry.
vi.mock('../src/registry/registry.json', async (importOriginal) => {
  const { default: registry } = await importOriginal<{
    default: typeof import('../src/registry/registry.json');
  }>();
  return {
    default: {
      ...registry,
      particles: [
        { form: 'إن', cite: 'إِنْ', class: 'class/harf_shart', role: 'role/adat_shart' },
        { form: 'إن', cite: 'إِنَّ', class: 'class/harf_nasikh', role: 'role/harf_nasikh' },
      ],
    },
  };
});

it('disambiguates two particles with the same spelling only by the recorded class or role', () => {
  expect(particleOf('إن', null, null)).toBeUndefined();
  expect(particleOf('إن', 'class/harf_shart', null)?.cite).toBe('إِنْ');
  expect(particleOf('إن', null, 'role/harf_nasikh')?.cite).toBe('إِنَّ');
});
