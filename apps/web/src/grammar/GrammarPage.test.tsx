import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as core from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUR } from '../ui/motion.ts';
import { downloadGraphSvg } from './downloadGraphSvg.ts';
import { GrammarRoute } from './GrammarRoute.tsx';
import { GraphCanvas, type GraphCanvasProps } from './GraphCanvas.tsx';
import { layoutAhead, layoutFor, termsKey } from './layouts.ts';
import { allOpen, loadOpen, noneOpen } from './mapState.ts';
import { closedFocus } from './search.ts';

// Keep the router, registry, search card and panels real. Stand in for the ELK worker and
// React Flow at their page boundaries, including the DOM focus targets the canvas exposes.
vi.mock('./layouts.ts', () => ({ layoutFor: vi.fn(), layoutAhead: vi.fn(), termsKey: vi.fn() }));
vi.mock('./downloadGraphSvg.ts', () => ({ downloadGraphSvg: vi.fn() }));
vi.mock('./GraphCanvas.tsx', () => ({
  GraphCanvas: vi.fn(({ target, search, aside, status }: GraphCanvasProps) => (
    <div data-graph-canvas="" tabIndex={-1}>
      {status}
      {search}
      {target?.view.kind === 'focus' && (
        <div className="react-flow__node" data-id={target.view.id}>
          <button type="button">Centre</button>
        </div>
      )}
      {aside}
    </div>
  )),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

const layout: core.GraphLayout = { w: 100, h: 100, nodes: [], groups: [], edges: [] };
const map = { kind: 'map' } as const;
const overview = { kind: 'overview' } as const;
const sarf = { kind: 'sarf' } as const;
const focus = (id: string) => ({ kind: 'focus', id }) as const;
function canvas() {
  const props = vi.mocked(GraphCanvas).mock.lastCall?.[0];
  if (!props) throw new Error('No canvas rendered');
  return props;
}
const button = (name: string) => screen.getByRole('button', { name });
const search = () => screen.getByRole('combobox', { name: 'Search the grammar' });
const pressEscape = (target: HTMLElement = document.body) =>
  fireEvent.keyDown(target, { key: 'Escape' });
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const click = (el: HTMLElement) =>
  act(async () => {
    fireEvent.click(el);
  });

function node(key: string) {
  const view = canvas().target?.view;
  if (!view) throw new Error('No graph laid out');
  const found = core.viewGraph(view, closedFocus()).nodes.find((n) => n.key === key);
  if (!found) throw new Error(`No ${key} in ${view.kind}`);
  return found;
}
const activate = (g: core.GNode) => act(async () => canvas().onActivate(g));

async function openPage(pathname = '/grammar', state: unknown = null) {
  const client = new QueryClient();
  client.setQueryData(['me'], { user: null });
  const router = createMemoryRouter([{ path: '/grammar/*', element: <GrammarRoute /> }], {
    initialEntries: [{ pathname, state }],
  });
  await act(async () => {
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
  return router;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(layoutFor).mockResolvedValue(layout);
  vi.mocked(termsKey).mockReturnValue('');
});

afterEach(() => {
  delete document.body.dataset.full;
  sessionStorage.clear();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('GrammarRoute', () => {
  it.each([
    ['focus/role/removed', 'term'],
    ['cx/removed', 'construction'],
  ])('offers the public map instead of laying out a missing %s', async (path, kind) => {
    const router = await openPage(`/grammar/${path}`, { from: 'library', focus: { trail: [] } });
    expect(
      screen.getByRole('heading', { name: `There is no ${kind} at this address` }),
    ).toBeTruthy();
    expect(layoutFor).not.toHaveBeenCalled();
    await click(screen.getByRole('link', { name: 'Open the map' }));
    expect(router.state.location).toMatchObject({
      pathname: '/grammar',
      state: { from: 'library' },
    });
    expect(screen.getByRole('heading', { name: 'The whole grammar' })).toBeTruthy();
  });

  it('shows slow and failed layouts, then recovers on another tab', async () => {
    const pending = deferred<core.GraphLayout>();
    vi.mocked(layoutFor).mockReturnValueOnce(pending.promise);
    await openPage();
    await tick(399);
    expect(canvas().status).toBeUndefined();
    await tick(1);
    expect(screen.getByText('Laying out the graph…')).toBeTruthy();
    await act(async () => pending.reject(new Error('layout failed')));
    expect(screen.getByText(/graph could not be laid out/)).toBeTruthy();
    await click(screen.getByRole('tab', { name: 'Overview' }));
    expect(canvas().status).toBeUndefined();
    expect(canvas().target?.view).toEqual(overview);
  });

  it('ignores a late layout and a late failure after switching views', async () => {
    const first = deferred<core.GraphLayout>();
    const second = deferred<core.GraphLayout>();
    vi.mocked(layoutFor).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await openPage();
    await click(screen.getByRole('tab', { name: 'Overview' }));
    await click(screen.getByRole('tab', { name: /Sarf/ }));
    await act(async () => {
      first.resolve(layout);
      second.reject(new Error('stale layout'));
    });
    expect(canvas().target?.view).toEqual(sarf);
    expect(canvas().status).toBeUndefined();
  });
});

describe('GrammarPage map and diagrams', () => {
  it('prepares family toggles after settling, prioritises intent and saves folds but refits bulk changes', async () => {
    await openPage();
    await tick(DUR.moderate + DUR.normal);
    expect(layoutAhead).toHaveBeenCalledTimes(core.registry.families.length);
    const family = node('fam/fudla');
    const expanded = { ...noneOpen(), families: new Set([family.key]) };
    expect(layoutAhead).toHaveBeenCalledWith(map, expanded);
    canvas().onIntent(family);
    expect(layoutAhead).toHaveBeenLastCalledWith(map, expanded, true);
    await activate(family);
    expect(loadOpen()).toEqual(expanded);
    expect(canvas().target).toMatchObject({ grow: true, hold: true, anchor: family.key });
    await act(async () => canvas().onCloseFamily(family.key));
    expect(canvas().target).toMatchObject({ shrink: true, hold: true });
    const cls = node('class/ism');
    await activate(cls);
    expect(loadOpen().classes).toEqual(new Set([cls.key]));
    await activate(cls);
    expect(loadOpen()).toEqual(noneOpen());
    canvas().onViewport(map, { x: 100, y: 100, zoom: 1 });
    await click(button('Open all'));
    expect(layoutFor).toHaveBeenLastCalledWith(map, allOpen());
    expect(canvas().target?.viewport).toBeUndefined();
    await click(button('Close all'));
    expect(layoutFor).toHaveBeenLastCalledWith(map, noneOpen());
    expect(canvas().target?.viewport).toBeUndefined();
  });

  it('hides and restores the key, and prevents duplicate downloads while the SVG is preparing', async () => {
    const saved = deferred<void>();
    vi.mocked(downloadGraphSvg).mockReturnValueOnce(saved.promise);
    await openPage();
    await click(button('Hide the key'));
    await tick(DUR.normal);
    expect(screen.queryByText('On this page')).toBeNull();
    await click(button('Show the key'));
    expect(screen.getByText('On this page')).toBeTruthy();
    await click(button('Download SVG'));
    expect(downloadGraphSvg).toHaveBeenCalledWith(map);
    expect(button('Preparing…').hasAttribute('disabled')).toBe(true);
    await act(async () => saved.resolve());
    expect(button('Download SVG').hasAttribute('disabled')).toBe(false);
  });

  it('drills into a clause, follows its base and restores the map camera on return', async () => {
    const router = await openPage();
    const viewport = { x: 1, y: 2, zoom: 0.7 };
    canvas().onViewport(map, viewport);
    const clause = node('cx/jumla_kana');
    canvas().onIntent(clause);
    expect(layoutAhead).toHaveBeenCalledWith(clause.to, undefined, true);
    await activate(clause);
    expect(canvas().target).toMatchObject({ view: clause.to, anchor: clause.key, grow: true });
    expect(screen.getByRole('heading', { name: /kana-type clause/ })).toBeTruthy();
    expect(screen.getByRole('region', { name: /any clause or any construction/ })).toBeTruthy();
    await click(screen.getByRole('link', { name: 'Open its base, nominal sentence' }));
    expect(canvas().target).toMatchObject({ anchor: 'cx/jumla_ismiyya', grow: true });
    await click(screen.getByRole('link', { name: 'Map' }));
    expect(canvas().target).toMatchObject({ viewport, shrink: true, anchor: 'cx/jumla_ismiyya' });
    await act(async () => router.navigate(-1));
    expect(canvas().target).toMatchObject({ grow: true, anchor: 'cx/jumla_ismiyya' });
  });

  it('falls back to ids without English labels and omits an empty list of general roles', async () => {
    const lookup = core.constructionOf;
    vi.spyOn(core, 'constructionOf').mockImplementation((id) => {
      const cx = lookup(id);
      return cx && { ...cx, en: undefined };
    });
    vi.spyOn(core, 'alsoAllowedIn').mockReturnValue([]);
    await openPage('/grammar/cx/jumla_kana');
    expect(screen.getByRole('navigation').textContent).toContain('cx/jumla_kana');
    expect(
      screen.getByRole('link', { name: 'Open its base, cx/jumla_ismiyya' }).getAttribute('href'),
    ).toBe('/grammar/cx/jumla_ismiyya');
    expect(screen.queryByRole('region', { name: /Also allowed/ })).toBeNull();
  });

  it('lists only the general construction roles for phrases and ignores the current diagram', async () => {
    await openPage('/grammar/cx/jar_majrur');
    const roles = screen.getByRole('region', { name: /parents are any construction/ });
    expect(within(roles).getByText('parenthetical clause')).toBeTruthy();
    const current = node('cx/jar_majrur');
    canvas().onIntent(current);
    await activate(current);
    expect(layoutAhead).not.toHaveBeenCalled();
    expect(layoutFor).toHaveBeenCalledTimes(1);
  });
});

describe('GrammarPage focus walks', () => {
  it('previews search picks, reveals the answer path, and keeps manual folds independent of the map', async () => {
    const router = await openPage('/grammar/overview');
    fireEvent.focus(search());
    expect(layoutAhead).toHaveBeenCalledWith(focus('role/majrur'), closedFocus(), true);
    pressEscape(search());
    expect(document.activeElement?.hasAttribute('data-graph-canvas')).toBe(true);
    fireEvent.focus(search());
    await act(async () => {
      fireEvent.keyDown(search(), { code: 'Digit3', key: '3' });
    });
    expect(screen.getByRole('status').textContent).toContain('جملة, clause');
    expect(screen.getByRole('link', { name: 'Back to the overview' })).toBeTruthy();
    fireEvent.keyDown(document.body, { code: 'KeyC', key: 'c' });
    const ask = screen.getByRole('combobox', { name: /Can جملة/ });
    expect(document.activeElement).toBe(ask);
    fireEvent.change(ask, { target: { value: 'direct object' } });
    await act(async () => {
      fireEvent.keyDown(ask, { key: 'Enter' });
    });
    expect(router.state.location.search).toBe('?can=role/maful_bih');
    expect(canvas().path).toEqual(['role/maful_bih', 'cat/jumla']);
    expect(canvas().target).toMatchObject({ framePath: true, hold: true, anchor: 'fam/fudla' });
    expect(screen.getByRole('status').textContent).toMatch(/^Yes\./);
    pressEscape(ask);
    expect(document.activeElement).toBe(button('Centre'));
    await act(async () => canvas().onCloseFamily('fam/fudla'));
    expect(canvas().target).toMatchObject({ shrink: true, anchor: 'fam/fudla' });
    const family = node('fam/fudla');
    canvas().onIntent(family);
    expect(layoutAhead).toHaveBeenLastCalledWith(
      focus('cat/jumla'),
      { ...closedFocus(), families: new Set([family.key]) },
      true,
    );
    await activate(family);
    expect(canvas().target).toMatchObject({ grow: true, anchor: family.key });
    expect(loadOpen()).toEqual(noneOpen());
    await act(async () => {
      pressEscape();
    });
    expect(canvas().asked).toBeNull();
    expect(canvas().target?.view).toEqual(focus('cat/jumla'));
    await act(async () => {
      pressEscape();
    });
    expect(canvas().target?.view).toEqual(overview);
    await act(async () => router.navigate(-1));
    expect(canvas().target).toMatchObject({
      view: focus('cat/jumla'),
      walk: true,
      anchorTo: 'cat/jumla',
    });
  });

  it('announces repeated result counts without intercepting unrelated shortcuts', async () => {
    await openPage();
    expect(fireEvent.keyDown(document.body, { key: 'c', code: 'KeyC' })).toBe(true);
    fireEvent.change(search(), { target: { value: 'zzqx' } });
    await tick(DUR.moderate);
    const live = screen.getByText('No results');
    fireEvent.change(search(), { target: { value: 'zzqxx' } });
    await tick(DUR.moderate);
    expect(live.textContent).toBe('No results\u00a0');
  });

  it('redraws after a terms update without walking or framing a path; a generic node is not a term', async () => {
    const router = await openPage('/grammar/focus/cx/murakkab_atfi');
    const first = canvas().target;
    await activate(node('by_children'));
    expect(router.state.location.pathname).toBe('/grammar/focus/cx/murakkab_atfi');
    vi.mocked(termsKey).mockReturnValue('new learner terms');
    await act(async () => router.navigate('?can=role/majrur'));
    expect(canvas().target?.key).not.toBe(first?.key);
    expect(canvas().target?.view).toEqual(first?.view);
    expect(canvas().target?.framePath).toBeUndefined();
    expect(canvas().target?.walk).toBeUndefined();
  });

  it('ignores the departing question and category toggles while the map layout is pending', async () => {
    const router = await openPage('/grammar/focus/role/maful_bih');
    await act(async () => router.navigate('?can=cat/jumla'));
    const category = node('cat/jumla');
    await activate(category);
    expect(layoutFor).toHaveBeenLastCalledWith(focus('role/maful_bih'), {
      ...closedFocus(),
      cats: new Set([category.key]),
    });
    const pending = deferred<core.GraphLayout>();
    vi.mocked(layoutFor).mockReturnValueOnce(pending.promise);
    await click(screen.getByRole('link', { name: 'Back to the map' }));
    canvas().onIntent(category);
    await activate(category);
    expect(layoutAhead).not.toHaveBeenCalled();
    expect(loadOpen()).toEqual(noneOpen());
    await click(button('Clear جملة'));
    await act(async () => pending.resolve(layout));
    expect(router.state.location.pathname).toBe('/grammar');
    expect(canvas().target?.view).toEqual(map);
  });

  it('walks from a node to its links, passes keyboard focus, and opens the construction diagram', async () => {
    const router = await openPage();
    canvas().onShowLinks?.(node('fam/umda'));
    expect(router.state.location.pathname).toBe('/grammar');
    await act(async () => canvas().onShowLinks?.(node('class/ism')));
    expect(canvas().target?.view).toEqual(focus('class/ism'));
    await act(async () => router.navigate('/grammar/focus/role/majrur?can=cat/jumla'));
    const centre = node('role/majrur');
    canvas().onIntent(centre);
    await activate(centre);
    expect(layoutAhead).not.toHaveBeenCalled();
    expect(router.state.location.search).toBe('?can=cat/jumla');
    const phrase = node('cx/jar_majrur');
    canvas().onIntent(phrase);
    expect(layoutAhead).toHaveBeenCalledWith(focus(phrase.key), closedFocus(), true);
    button('Centre').focus();
    await activate(phrase);
    expect(canvas().target).toMatchObject({ focus: phrase.key, walk: true });
    expect(canvas().asked).toBeNull();
    await click(screen.getByRole('link', { name: 'Open its diagram' }));
    expect(router.state.location.pathname).toBe('/grammar/cx/jar_majrur');
  });

  it('keeps compatible questions across a folded trail, including crumbs no longer in the registry', async () => {
    const trail = ['class/ism', 'role/removed', 'role/maful_bih', 'role/majrur'];
    const router = await openPage('/grammar/focus/role/mubtada', {
      focus: { origin: overview, trail },
    });
    expect(screen.getByTitle('Earlier steps')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'role/removed' })).toBeTruthy();
    expect(screen.getByText(/Nominal at the head of a nominal predication/)).toBeTruthy();
    await act(async () =>
      router.navigate('?can=cat/jumla', { state: router.state.location.state }),
    );
    fireEvent.change(search(), { target: { value: 'majrur' } });
    expect(layoutAhead).toHaveBeenLastCalledWith(focus('role/majrur'), closedFocus(), true);
    await click(screen.getByRole('link', { name: 'مفعول به' }));
    expect(router.state.location).toMatchObject({
      pathname: '/grammar/focus/role/maful_bih',
      search: '?can=cat/jumla',
    });
    await tick(DUR.fast);
    expect(screen.queryByTitle('Earlier steps')).toBeNull();
    expect(screen.queryByRole('link', { name: 'مجرور' })).toBeNull();
  });
});

describe('GrammarPage word forms', () => {
  it('keeps a named tab and heading even without the registry section', async () => {
    vi.spyOn(core, 'attributeGroups').mockReturnValue([]);
    await openPage('/grammar/sarf');
    expect(screen.getByRole('tab', { name: 'Sarf', selected: true })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Word forms' })).toBeTruthy();
  });

  it('selects the model verb and closes by toggle, panel close, or Esc outside the panel', async () => {
    await openPage('/grammar/sarf');
    expect(screen.getByRole('heading', { name: /Word forms/ })).toBeTruthy();
    const verb = node('bab/a_u');
    await activate(verb);
    expect(canvas().chosen).toBe(verb.bab);
    expect(screen.getByRole('table', { name: /Past, active/ })).toBeTruthy();
    await activate(verb);
    expect(canvas().chosen).toBeNull();
    await activate(verb);
    await click(button('Close'));
    expect(canvas().chosen).toBeNull();
    await activate(verb);
    document.body.dataset.full = 'window';
    expect(pressEscape()).toBe(true);
    delete document.body.dataset.full;
    expect(canvas().chosen).toBe(verb.bab);
    expect(pressEscape()).toBe(false);
    await tick(DUR.fast);
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(pressEscape()).toBe(true);
  });

  it('opens a word class in focus and leaves the form closed on return', async () => {
    await openPage('/grammar/sarf');
    const cls = node('class/ism');
    canvas().onIntent(cls);
    expect(layoutAhead).toHaveBeenCalledWith(cls.to, closedFocus(), true);
    await activate(node('bab/a_u'));
    await activate(cls);
    expect(canvas().target?.view).toEqual(cls.to);
    await click(screen.getByRole('link', { name: 'Back to Sarf' }));
    expect(canvas().chosen).toBeNull();
  });
});
