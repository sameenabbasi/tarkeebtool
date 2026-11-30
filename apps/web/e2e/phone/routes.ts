import type { Page } from '@playwright/test';

/** Every page, at rest, for the phone checks and screenshots (docs/mobile-plan.md). */
export const ROUTES = [
  { name: 'library', path: '/' },
  { name: 'editor-book', path: '/books/spec-examples/1' },
  { name: 'editor-readings', path: '/preview/examples/ex03' },
  { name: 'editor-complete', path: '/preview/examples/ex01' },
  { name: 'editor-blank', path: '/preview/blank' },
  { name: 'vocab-isms', path: '/vocab/isms' },
  { name: 'vocab-verbs', path: '/vocab/verbs' },
  { name: 'vocab-particles', path: '/vocab/particles' },
  { name: 'terms', path: '/terms' },
  { name: 'whats-new', path: '/whats-new' },
  { name: 'grammar-map', path: '/grammar' },
  { name: 'grammar-sarf', path: '/grammar/sarf' },
] as const;

/** Open a page and let it settle: data loaded, fonts in (text widths depend on them). */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
}
