import { type CDPSession, expect, type Locator, type Page, test } from '@playwright/test';
import { practice, tile } from './practice.ts';

/**
 * Timings on a slow phone (plan 6b): Chromium with its CPU slowed 4×, as Chrome's DevTools do for
 * a mid-range phone. In the page, the browser's own Event Timing says how long each tap took to
 * answer (processing and the next paint: INP), and Long Animation Frames how often a frame ran
 * long. Chromium only (the throttling and both APIs are its own).
 *
 * The bounds are the web's "poor" lines, so a busy test machine doesn't fail it: no tap at 500 ms
 * (INP), the median under 200 ("good"), the advance's next content under the 400 ms Doherty
 * threshold. The numbers go to the console and the report; measured on 2026-11-29 (a laptop,
 * 4× slower): median 160–176 ms, p75 200–216, INP 256–304; the advance's content at 242–260 ms
 * and settled by 510–526 (designed 180 / 380). See docs/mobile-plan.md, phase 6.
 */

const RATE = 4;

async function slow(p: Page): Promise<CDPSession> {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  return cdp;
}

/** Start recording interactions and long frames in the page. */
function record(p: Page) {
  return p.evaluate(() => {
    const w = window as unknown as {
      __ix: Map<number, { name: string; duration: number; what: string }>;
      __loaf: number[];
    };
    w.__ix = new Map();
    w.__loaf = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as PerformanceEventTiming[]) {
        if (!e.interactionId) continue;
        const was = w.__ix.get(e.interactionId);
        const t = e.target as HTMLElement | null;
        const what = (
          t?.closest('button, [role="option"]')?.getAttribute('aria-label') ||
          t?.closest('button, [role="option"]')?.textContent ||
          t?.tagName ||
          '?'
        )
          .trim()
          .slice(0, 30);
        if (!was || e.duration > was.duration)
          w.__ix.set(e.interactionId, { name: e.name, duration: e.duration, what });
      }
    }).observe({
      type: 'event',
      durationThreshold: 16,
      buffered: false,
    } as PerformanceObserverInit);
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__loaf.push(e.duration);
    }).observe({ type: 'long-animation-frame', buffered: false });
  });
}

async function results(p: Page) {
  // Event Timing reports after the next paint: give the last tap a moment.
  await p.waitForTimeout(500);
  return p.evaluate(() => {
    const w = window as unknown as {
      __ix: Map<number, { name: string; duration: number; what: string }>;
      __loaf: number[];
    };
    const all = [...w.__ix.values()].sort((a, b) => b.duration - a.duration);
    const ix = all.map((e) => e.duration).sort((a, b) => a - b);
    const q = (f: number) => ix[Math.min(ix.length - 1, Math.floor(f * ix.length))] ?? 0;
    return {
      interactions: ix.length,
      inp: ix.at(-1) ?? 0,
      p75: q(0.75),
      median: q(0.5),
      longFrames: w.__loaf.length,
      longest: Math.round(Math.max(0, ...w.__loaf)),
      over200: w.__loaf.filter((d) => d > 200).length,
      slowest: all.slice(0, 4).map((e) => `${e.what} ${e.duration}`),
    };
  });
}

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU throttling and Event Timing: Chromium only');
});

test(`the practice sentence with the CPU ${RATE}× slower: every tap answers in time`, async ({
  page: p,
}, info) => {
  test.setTimeout(120_000);
  await p.goto('/preview/blank');
  await expect(p.getByText('Not started')).toBeVisible();
  await p.evaluate(() => document.fonts.ready);
  await slow(p);
  await record(p);
  const t0 = Date.now();
  await practice(p, (l: Locator) => l.tap());
  const wall = Date.now() - t0;
  const r = await results(p);
  const line = `${r.interactions} interactions · INP ${r.inp} ms (p75 ${r.p75}, median ${r.median}) · ${r.longFrames} long frames, longest ${r.longest} ms, ${r.over200} over 200 ms · ${(wall / 1000).toFixed(1)} s end to end · slowest: ${r.slowest.join(', ')}`;
  console.log(`PERF ${RATE}× CPU (${info.project.name}): ${line}`);
  info.annotations.push({ type: `perf, CPU ${RATE}× slower`, description: line });
  expect(r.interactions, 'Event Timing saw the taps').toBeGreaterThan(20);
  expect(r.median, 'half the taps answer within 200 ms').toBeLessThanOrEqual(200);
  expect(r.inp, 'no tap is "poor" (500 ms)').toBeLessThan(500);
});

test(`the advance with the CPU ${RATE}× slower`, async ({ page: p }, info) => {
  await p.goto('/preview/split');
  await p.evaluate(() => document.fonts.ready);
  await slow(p);
  await tile(p, 'ذَهَبْ').tap();
  const step = (name: string) =>
    p.locator('[data-sheet-content]:not([inert])').and(p.getByRole('dialog', { name }));
  // As in the practice sentence, time the advance from a role to the next part's type.
  await step('Choose the label of ذَهَبْ').getByRole('switch', { name: 'Ask both' }).tap();
  await step('Choose the type of ذَهَبْ').getByRole('button', { name: 'فعل verb', exact: true }).tap();
  const roleStep = step('Choose the role of ذَهَبْ');
  await expect(roleStep).toBeVisible();
  await p.waitForTimeout(500);
  const timing = p.evaluate(
    () =>
      new Promise<{ arrive: number; settled: number }>((resolve) => {
        let t0 = 0;
        document.addEventListener('click', () => (t0 = performance.now()), {
          capture: true,
          once: true,
        });
        const mo = new MutationObserver(() => {
          const el = document.querySelector<HTMLElement>(
            '[data-sheet-content][data-state="enter"][aria-label="Choose the type of تُ"]',
          );
          if (!el || !t0) return;
          mo.disconnect();
          const arrive = performance.now() - t0;
          Promise.all(el.getAnimations().map((a) => a.finished)).then(() =>
            resolve({ arrive, settled: performance.now() - t0 }),
          );
        });
        mo.observe(document.body, { subtree: true, childList: true, attributes: true });
      }),
  );
  await roleStep.getByRole('option', { name: 'فعل', exact: true }).tap();
  const { arrive, settled } = await timing;
  const line = `next content at ${Math.round(arrive)} ms, settled at ${Math.round(settled)} ms (designed 180 / 380)`;
  console.log(`PERF advance ${RATE}× CPU (${info.project.name}): ${line}`);
  info.annotations.push({ type: `advance, CPU ${RATE}× slower`, description: line });
  expect(arrive).toBeLessThan(400);
  expect(settled).toBeLessThan(700);
});
