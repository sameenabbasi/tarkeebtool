import type { Page } from '@playwright/test';

/** Opt in before navigation for specs that exercise the reading panel, not the setting. */
export function enableGeneratedText(page: Page) {
  return page.addInitScript(() => localStorage.setItem('tarkeeb.generated-text', 'true'));
}
