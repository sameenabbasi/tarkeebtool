import { expect, test } from '@playwright/test';
import { open } from './routes.ts';

// Exercise the real Capacitor JS proxies. Only replace the OS: use the test learner's HTTP
// session and capture the file that would leave the device through the platform share sheet.
test('bundled editor clears the notch, dismisses a sheet and shares the Arabic analysis', async ({
  page,
}, info) => {
  const android = info.project.name === 'phone';
  const requests: string[] = [];
  const exports: { name: string; text: string }[] = [];
  const shares: string[][] = [];
  await page.exposeFunction(
    'nativePromise',
    async (
      plugin: string,
      method: string,
      input: { path: string; method: string; name: string; text: string; files: string[] },
    ) => {
      switch (`${plugin}.${method}`) {
        case 'Tarkeeb.request': {
          expect(input.method).toBe('GET');
          expect(input.path).toMatch(/^\/api\//);
          requests.push(input.path);
          const response = await page.request.get(input.path);
          return { status: response.status(), body: await response.text() };
        }
        case 'Tarkeeb.prepareExport':
          exports.push({ name: input.name, text: input.text });
          return { uri: `file:///cache/exports/${input.name}` };
        case 'Share.share':
          shares.push(input.files);
          return {};
        default:
          throw new Error(`${plugin}.${method}`);
      }
    },
  );
  await page.addInitScript(
    (platform) => {
      const promise = (name: string) => ({ name, rtype: 'promise' });
      Object.assign(window, {
        CapacitorCustomPlatform: { name: platform },
        Capacitor: {
          PluginHeaders: [
            { name: 'App', methods: [{ name: 'addListener' }] },
            { name: 'Tarkeeb', methods: [promise('request'), promise('prepareExport')] },
            { name: 'Share', methods: [promise('share')] },
          ],
          nativePromise: Reflect.get(window, 'nativePromise'),
          nativeCallback(
            _plugin: string,
            _method: string,
            { eventName }: { eventName: string },
            callback: (event: unknown) => void,
          ) {
            window.addEventListener(eventName, () => callback({ canGoBack: true }));
            return eventName;
          },
        },
      });
    },
    android ? 'android' : 'ios',
  );

  await open(page, '/preview/examples/ex01');
  const more = page.getByRole('button', { name: 'More' });
  await expect(more).toBeVisible();
  expect(requests).toContain('/api/auth/me');
  await page.addStyleTag({ content: ':root { --safe-top: 47px; }' });
  expect((await more.boundingBox())?.y).toBeGreaterThanOrEqual(47);

  const menu = page.getByRole('dialog', { name: 'More' });
  await more.tap();
  await menu.getByRole('button', { name: /^How it works/ }).tap();
  const sheet = page.locator('[data-sheet][data-full]');
  await expect(sheet).toHaveCSS('top', '59px');
  if (android) await page.evaluate(() => window.dispatchEvent(new Event('backButton')));
  else await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/preview\/examples\/ex01$/);

  await more.tap();
  await menu.getByRole('button', { name: /^Export/ }).tap();
  await page
    .getByRole('dialog', { name: 'Export' })
    .getByRole('button', { name: /^Analysis/ })
    .tap();
  await expect.poll(() => shares).toEqual([['file:///cache/exports/sentence-1.json']]);
  expect(exports).toEqual([{ name: 'sentence-1.json', text: expect.stringContaining('قَرَأَ') }]);
});
