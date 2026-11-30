import {
  alsoAllowedIn,
  arLabel,
  attributeGroups,
  canFill,
  constructionLines,
  constructionOf,
  focusSummary,
  type GNode,
  GRAPH_AR_PX,
  type GraphTerm,
  type GraphView,
  graphTermOf,
  registry,
  registryCounts,
  registryLabel,
  roleCase,
  sarfCounts,
} from '@tarkeeb/core';
import type { Viewport } from '@xyflow/react';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { backTarget } from '../app/lastSentence.ts';
import shell from '../app/Shell.module.css';
import { matchKey } from '../editor/keymap.ts';
import { AppearProvider, useAppear } from '../render/appear.tsx';
import { Button, buttonClass } from '../ui/Button.tsx';
import { Crossfade } from '../ui/Crossfade.tsx';
import { Icon } from '../ui/Icon.tsx';
import { DUR, useExitList, useLinger, usePresence } from '../ui/motion.ts';
import { isField, modalUp } from '../ui/roving.ts';
import { Tabs } from '../ui/Tabs.tsx';
import { BabTables } from '../vocab/BabTables.tsx';
import page from '../vocab/VocabPage.module.css';
import { BabPanel } from './BabPanel.tsx';
import { downloadGraphSvg } from './downloadGraphSvg.ts';
import styles from './GrammarPage.module.css';
import graph from './Graph.module.css';
import { GraphCanvas, type GraphTarget } from './GraphCanvas.tsx';
import { GraphSearch } from './GraphSearch.tsx';
import { GEOMETRY } from './geometry.ts';
import { Legend } from './Legend.tsx';
import { layoutAhead, layoutFor, termsKey } from './layouts.ts';
import {
  allOpen,
  asMapOpen,
  flip,
  loadOpen,
  loadViewport,
  noneOpen,
  type Open,
  saveOpen,
  saveViewport,
} from './mapState.ts';
import { focusPath, GRAMMAR_PATH, isFocusPath, viewFromPath, viewKey, viewPath } from './routes.ts';
import {
  askedOf,
  backToLabel,
  baseState,
  closedFocus,
  crumbsOf,
  type FocusOpen,
  flipFocus,
  focusOpenKey,
  isOpenIn,
  keptQuestion,
  newlyOpened,
  originLabel,
  pickLine,
  revealed,
  termOfNode,
  trailOf,
  withTrail,
} from './search.ts';

/** Past this, a layout on its way says so (the Doherty threshold). */
const SLOW_MS = 400;

const openKey = (o: Open) =>
  `${[...o.families].sort().join(',')}|${[...o.classes].sort().join(',')}`;

/** A focus view starts folded on every walk. */
const CLOSED = closedFocus();

/** What a walk to `id` will have open: folded, plus whatever a kept question's path needs. */
function walkOpen(id: string, asked: string | null): FocusOpen {
  const can = keptQuestion(id, asked);
  return can ? revealed(id, canFill(id, can).paths[0] ?? [], CLOSED) : CLOSED;
}

/** A node of the canvas has keyboard focus (not a click's): a walk takes focus along. */
const nodeFocused = () => {
  const el = document.activeElement;
  return Boolean(el?.closest('.react-flow__node') && el.matches(':focus-visible'));
};

/** Gives DOM focus to a node's button; false when it isn't drawn. */
function focusNode(id: string): boolean {
  const el = document.querySelector<HTMLElement>(
    `[data-graph-canvas] .react-flow__node[data-id="${CSS.escape(id)}"] button`,
  );
  el?.focus();
  return Boolean(el);
}

const focusCanvas = () => document.querySelector<HTMLElement>('[data-graph-canvas]')?.focus();

/** The views with a route tab of their own: the map, the overview and word forms. */
const TABBED = ['map', 'overview', 'sarf'] as const;
const tabOf = (v: GraphView | null) =>
  v && (TABBED as readonly string[]).includes(v.kind) ? v.kind : '';

/** Each tabbed view's key: the map's, the overview's or the Ṣarf view's own rows. */
const LEGEND = { map: 'grammar', overview: 'overview', sarf: 'sarf' } as const;

/**
 * The Grammar map: the registry as an interactive graph (React Flow), in five views: the whole
 * map, the constructions overview, one construction, one term's links (the focus view, with the
 * search card's "Can X be a Y?") and word forms (the Ṣarf view, docs/HANDOFF-sarf.md §7). One page
 * for all of them, so moving between views animates instead of reloading. Public; a signed-in
 * learner's terms show too.
 */
export function GrammarPage() {
  const { '*': splat } = useParams();
  const location = useLocation();
  const back = backTarget(location.state);
  const view = viewFromPath(splat);
  const base = baseState(location.state);
  // The Inspector's section, in the course's pair («الصرف» Sarf), from the registry.
  const sarf = attributeGroups().find((g) => g.id === 'sarf');
  return (
    <>
      <header className={page.bar}>
        <Link to={back.href} className={buttonClass('toolbar', false, page.back)}>
          <Icon name="back" />
          {back.label}
        </Link>
        <div className={page.titleBlock}>
          <span className={page.bookTitle}>{back.bookTitle}</span>
          <h1 className={page.pageTitle}>Grammar map</h1>
        </div>
        <div className={page.tools}>
          <Tabs
            label="Grammar views"
            className={styles.views}
            value={tabOf(view)}
            items={[
              { id: 'map', label: 'Map', href: GRAMMAR_PATH, state: base },
              { id: 'overview', label: 'Overview', href: `${GRAMMAR_PATH}/overview`, state: base },
              {
                id: 'sarf',
                label: sarf?.en ?? 'Sarf',
                labelAr: sarf?.ar,
                href: viewPath({ kind: 'sarf' }),
                state: base,
              },
            ]}
          />
        </div>
      </header>
      <main className={`${shell.workspace} ${styles.main} m-fade`}>
        {view ? <Grammar view={view} /> : <Missing term={isFocusPath(splat)} />}
      </main>
    </>
  );
}

function Missing({ term }: { term: boolean }) {
  const location = useLocation();
  return (
    <section className={styles.head}>
      <h2 className={styles.title}>
        {term ? 'There is no term at this address' : 'There is no construction at this address'}
      </h2>
      <p className={styles.line}>It may have been renamed, or it was one of your own terms.</p>
      <Link
        to={GRAMMAR_PATH}
        state={baseState(location.state)}
        className={buttonClass('secondary')}
      >
        Open the map
      </Link>
    </section>
  );
}

function Grammar({ view }: { view: GraphView }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState<Open>(loadOpen);
  /** What the focus view has open, for one term and one lit path (a walk starts folded again). */
  const [stored, setStored] = useState<{ id: string; path: string; open: FocusOpen } | null>(null);
  const [target, setTarget] = useState<GraphTarget | null>(null);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  // The key shows from the start; it animates only once the learner hides or shows it.
  const [legend, setLegend] = useState(true);
  const [legendMoved, setLegendMoved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [live, setLive] = useState('');
  const legendPresence = usePresence(legend, DUR.normal);
  /** How the next layout should arrive (set by the click that asked for it); `refit` frames it
   * afresh instead of going back to where the camera last was. */
  const motion = useRef<Partial<GraphTarget> & { refit?: boolean }>({});
  const before = useRef<GraphView | null>(null);
  const lastFocusOpen = useRef<FocusOpen>(CLOSED);
  const searchRef = useRef<HTMLInputElement>(null);
  const askRef = useRef<HTMLInputElement>(null);
  /** The Ṣarf view's open verb form (its principal parts beside the canvas, a sheet on a phone). */
  const [bab, setBab] = useState<string | null>(null);
  const babShown = useLinger(view.kind === 'sarf' ? bab : null, DUR.fast);

  // ---- the focus view: its term, its question and answer, what it has open
  const focusId = view.kind === 'focus' ? view.id : null;
  const centre = focusId ? (graphTermOf(focusId) ?? null) : null;
  const askedId = focusId ? askedOf(location.search, focusId) : null;
  const asked = askedId ? (graphTermOf(askedId) ?? null) : null;
  const answer = useMemo(
    () => (focusId && askedId ? canFill(focusId, askedId) : null),
    [focusId, askedId],
  );
  const path = answer?.paths[0] ?? null;
  const pathKey = path ? path.join('>') : '';
  const mine = stored?.id === focusId ? stored : null;
  // A lit path's terms are drawn: what they sit in opens first (row 57). Kept once opened, so
  // dropping the question folds nothing, and a toggle closed by hand stays closed.
  const focusOpen = useMemo(() => {
    if (!focusId) return CLOSED;
    if (mine && mine.path === pathKey) return mine.open;
    return revealed(focusId, path ?? [], mine?.open ?? CLOSED);
  }, [focusId, mine, pathKey, path]);
  useEffect(() => {
    if (focusId && (!mine || mine.path !== pathKey))
      setStored({ id: focusId, path: pathKey, open: focusOpen });
  }, [focusId, mine, pathKey, focusOpen]);

  const { origin, trail } = trailOf(location.state);
  const base = baseState(location.state);

  const key = viewKey(view);
  // Leaving the Ṣarf view closes its verb form.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the view (`key`) changes.
  useEffect(() => setBab(null), [key]);
  const oKey =
    view.kind === 'map' ? openKey(open) : view.kind === 'focus' ? focusOpenKey(focusOpen) : '';
  const version = termsKey();

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key`, `oKey` and `version` stand for `view`, `open` and the learner's terms.
  useEffect(() => {
    let live = true;
    const m = motion.current;
    motion.current = {};
    const prev = before.current;
    before.current = view;
    if (!m.anchor && prev) {
      if (viewKey(prev) !== key) {
        // Back and Forward between views: the view entered or left is what moves.
        if (view.kind === 'focus')
          Object.assign(m, {
            anchor: view.id,
            anchorTo: view.id,
            grow: true,
            hold: true,
            walk: true,
          });
        else if (prev.kind === 'focus') {
          // Leaving a term's links (row 54): what both views draw glides; the camera goes back.
        } else if (view.kind === 'construction') Object.assign(m, { anchor: view.id, grow: true });
        else if (prev.kind === 'construction') Object.assign(m, { anchor: prev.id, shrink: true });
      } else if (view.kind === 'focus') {
        // The same term, something opened for a lit path: it opens in place (timeline M).
        const opened = newlyOpened(lastFocusOpen.current, focusOpen);
        if (opened) Object.assign(m, { anchor: opened, grow: true, hold: true, framePath: true });
      }
    }
    if (view.kind === 'focus') lastFocusOpen.current = focusOpen;
    const timer = window.setTimeout(() => live && setSlow(true), SLOW_MS);
    layoutFor(
      view,
      view.kind === 'map' ? asMapOpen(open) : view.kind === 'focus' ? focusOpen : undefined,
    )
      .then((layout) => {
        if (!live) return;
        setFailed(false);
        const { refit, ...how } = m;
        setTarget({
          key: `${key}|${oKey}|${version}`,
          view,
          layout,
          viewport: how.hold || refit ? undefined : loadViewport(view),
          ...how,
        });
      })
      .catch(() => live && setFailed(true))
      .finally(() => {
        window.clearTimeout(timer);
        if (live) setSlow(false);
      });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [key, oKey, version]);

  // ---- the map's own open state (the focus view never touches it)
  const change = useCallback((next: Open, m: Partial<GraphTarget> & { refit?: boolean }) => {
    motion.current = m;
    saveOpen(next);
    setOpen(next);
  }, []);

  const toggle = useCallback(
    (kind: 'family' | 'class', id: string, anchor: string) => {
      const isOpen = (kind === 'family' ? open.families : open.classes).has(id);
      change(flip(open, kind, id), { anchor, grow: !isOpen, shrink: isOpen, hold: true });
    },
    [open, change],
  );

  const toggleFocus = useCallback(
    (kind: 'family' | 'class' | 'cat', id: string, anchor: string) => {
      if (!focusId) return;
      const isOpen = isOpenIn(focusOpen, kind, id);
      motion.current = { anchor, grow: !isOpen, shrink: isOpen, hold: true };
      setStored({ id: focusId, path: pathKey, open: flipFocus(focusOpen, kind, id) });
    },
    [focusId, focusOpen, pathKey],
  );

  // ---- entering, walking and leaving the focus view
  /**
   * Show a term's links: enter the focus view (the walk starts here), or walk in it. `anchor` is
   * the node it was reached from (it holds still when on screen); `takeFocus`, a walk made with
   * the keyboard on a node, which hands DOM focus to the new centre.
   */
  const showLinks = (id: string, anchor?: string, takeFocus = false) => {
    if (focusId === id) return;
    motion.current = {
      anchor: anchor ?? id,
      anchorTo: id,
      grow: true,
      hold: true,
      walk: true,
      focus: takeFocus ? id : undefined,
    };
    if (focusId)
      navigate(focusPath(id, keptQuestion(id, askedId)), {
        state: withTrail(location.state, { origin, trail: [...trail, focusId] }),
      });
    else navigate(focusPath(id), { state: withTrail(location.state, { origin: view, trail: [] }) });
  };
  const showLinksNow = useRef(showLinks);
  showLinksNow.current = showLinks;

  const crumbTo = (index: number) => {
    const id = trail[index] as string;
    motion.current = { anchor: id, anchorTo: id, grow: true, hold: true, walk: true };
    navigate(focusPath(id, keptQuestion(id, askedId)), {
      state: withTrail(location.state, { origin, trail: trail.slice(0, index) }),
    });
  };

  /** Back to where the walk started: the map, the overview or a construction, as left (push). */
  const leave = () => navigate(viewPath(origin), { state: base });
  const ask = (id: string | null) => {
    if (focusId) navigate(focusPath(focusId, id), { replace: true, state: location.state });
  };
  const leaveNow = useRef(leave);
  leaveNow.current = leave;
  const askNow = useRef(ask);
  askNow.current = ask;

  const onActivate = useCallback(
    (g: GNode) => {
      if (view.kind === 'focus') {
        // In a term's links a click walks; a toggle opens or closes in place.
        if (g.toggle) return toggleFocus(g.toggle.kind, g.toggle.id, g.key);
        const t = termOfNode(g);
        if (t) showLinksNow.current(t, g.key, nodeFocused());
        return;
      }
      if (g.toggle) {
        if (g.toggle.kind !== 'cat') toggle(g.toggle.kind, g.toggle.id, g.key);
        return;
      }
      // The Ṣarf view: a verb form opens or closes its principal parts; a word class its links.
      if (g.bab) {
        const id = g.bab;
        setBab((b) => (b === id ? null : id));
        return;
      }
      if (g.to?.kind === 'focus') {
        showLinksNow.current(g.to.id, g.key, nodeFocused());
        return;
      }
      if (g.to && viewKey(g.to) !== key) {
        motion.current = { anchor: g.key, grow: true };
        navigate(viewPath(g.to), { state: base });
      }
    },
    [view.kind, key, navigate, base, toggle, toggleFocus],
  );
  const onCloseFamily = useCallback(
    (id: string) =>
      view.kind === 'focus' ? toggleFocus('family', id, id) : toggle('family', id, id),
    [view.kind, toggle, toggleFocus],
  );
  const onIntent = useCallback(
    (g: GNode) => {
      if (view.kind === 'focus') {
        if (g.toggle) layoutAhead(view, flipFocus(focusOpen, g.toggle.kind, g.toggle.id), true);
        else {
          const t = termOfNode(g);
          if (t && t !== view.id) layoutAhead({ kind: 'focus', id: t }, walkOpen(t, askedId), true);
        }
        return;
      }
      if (g.toggle) {
        if (g.toggle.kind !== 'cat')
          layoutAhead({ kind: 'map' }, asMapOpen(flip(open, g.toggle.kind, g.toggle.id)), true);
      } else if (g.to?.kind === 'focus') layoutAhead(g.to, walkOpen(g.to.id, null), true);
      else if (g.to && viewKey(g.to) !== key) layoutAhead(g.to, undefined, true);
    },
    [view, focusOpen, askedId, open, key],
  );
  const onShowLinks = useCallback((g: GNode) => {
    const t = termOfNode(g);
    if (t) showLinksNow.current(t, g.key, nodeFocused());
  }, []);
  const onAhead = useCallback(
    (id: string) => layoutAhead({ kind: 'focus', id }, walkOpen(id, askedId), true),
    [askedId],
  );
  const onLeaveField = useCallback(() => {
    if (!(focusId && focusNode(focusId))) focusCanvas();
  }, [focusId]);

  // Once the map has settled, lay out opening or closing each family in the background, so the
  // first click on one (no hover on a touch screen) answers at once.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs per map layout shown (`target`).
  useEffect(() => {
    if (view.kind !== 'map' || !target) return;
    const t = window.setTimeout(() => {
      for (const f of registry.families)
        layoutAhead({ kind: 'map' }, asMapOpen(flip(open, 'family', f.id)));
    }, DUR.moderate + DUR.normal);
    return () => window.clearTimeout(t);
  }, [target]);
  const onViewport = useCallback((v: GraphView, vp: Viewport) => saveViewport(v, vp), []);

  // ---- keys outside a field (§7): c asks, Esc drops the answer, then leaves the focus view
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isField(e.target) || modalUp()) return;
      const k = matchKey(e, 'grammar')?.id;
      if (k === 'graphAsk' && focusId && askRef.current) {
        e.preventDefault();
        askRef.current.focus();
      } else if (k === 'graphEscape') {
        // Full screen goes first: the browser (or useFullscreen) leaves it on this Esc.
        if (document.fullscreenElement || document.querySelector('[data-full="window"]')) return;
        if (askedId) {
          e.preventDefault();
          askNow.current(null);
        } else if (focusId) {
          e.preventDefault();
          leaveNow.current();
        } else if (bab) {
          e.preventDefault();
          setBab(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusId, askedId, bab]);

  // ---- the live region (§8): a pick or a walk, an answer, the results count
  const announce = useCallback(
    (text: string) => setLive((old) => (old === text ? `${text} ` : text)),
    [],
  );
  const said = useRef<string | null>(null);
  useEffect(() => {
    const parts: string[] = [];
    if (focusId && said.current !== focusId) parts.push(pickLine(focusId));
    said.current = focusId;
    if (answer) parts.push(answer.head);
    if (parts.length) announce(parts.join(' '));
  }, [focusId, answer, announce]);

  const save = async () => {
    setSaving(true);
    try {
      await downloadGraphSvg(view);
    } finally {
      setSaving(false);
    }
  };

  const cx = view.kind === 'construction' ? constructionOf(view.id) : undefined;
  const status = failed
    ? 'The graph could not be laid out. Reload the page to try again.'
    : slow
      ? 'Laying out the graph…'
      : undefined;

  return (
    <AppearProvider ready={target !== null}>
      <section className={styles.head} aria-labelledby="grammar-view-title">
        {centre ? (
          <FocusTitles term={centre} origin={origin} trail={trail} base={base} onCrumb={crumbTo} />
        ) : cx ? (
          <div className={styles.titles}>
            <nav aria-label="Where you are" className={styles.crumbs}>
              <Link to={GRAMMAR_PATH} state={base}>
                Map
              </Link>
              <span aria-hidden="true">›</span>
              <span>{cx.en ?? cx.id}</span>
            </nav>
            <h2 id="grammar-view-title" className={styles.title}>
              <span lang="ar" dir="rtl" className={styles.titleAr}>
                {arLabel(cx)}
              </span>
              {cx.en && <span>{cx.en}</span>}
            </h2>
            {constructionLines(cx).map((l) => (
              <p key={l} className={styles.line}>
                {l}
              </p>
            ))}
            {cx.derived_from && constructionOf(cx.derived_from.cx) && (
              <p className={styles.line}>
                <Link to={viewPath({ kind: 'construction', id: cx.derived_from.cx })} state={base}>
                  Open its base, {constructionOf(cx.derived_from.cx)?.en ?? cx.derived_from.cx}
                </Link>
              </p>
            )}
          </div>
        ) : view.kind === 'sarf' ? (
          <SarfTitles />
        ) : (
          <div className={styles.titles}>
            <h2 id="grammar-view-title" className={styles.title}>
              {view.kind === 'map' ? 'The whole grammar' : 'Constructions overview'}
            </h2>
            <p className={styles.line}>
              {registryLabel()} · {registryCounts()}
            </p>
            <p className={styles.line}>
              {view.kind === 'map'
                ? 'Right to left: constructions, grouped by what they fill → their roles, in families → what each role accepts → the word classes. Click a construction to open it; click a family or a word class to open it here.'
                : 'Right to left: each construction → the categories its slots take; the labels name the roles. Click a construction to open it.'}
            </p>
          </div>
        )}
        <div className={styles.actions}>
          {centre && (
            <>
              <Link to={viewPath(origin)} state={base} className={buttonClass('secondary')}>
                <Icon name="back" />
                {backToLabel(origin)}
              </Link>
              {centre.kind === 'cx' && (
                <Link
                  to={viewPath({ kind: 'construction', id: centre.id })}
                  state={base}
                  className={buttonClass('secondary')}
                >
                  Open its diagram
                </Link>
              )}
            </>
          )}
          {view.kind === 'map' && (
            <>
              <Button variant="text" onClick={() => change(allOpen(), { refit: true })}>
                Open all
              </Button>
              <Button variant="text" onClick={() => change(noneOpen(), { refit: true })}>
                Close all
              </Button>
            </>
          )}
          {tabOf(view) && (
            <Button
              variant="text"
              aria-expanded={legend}
              aria-controls="grammar-legend"
              onClick={() => {
                setLegendMoved(true);
                setLegend((l) => !l);
              }}
            >
              {legend ? 'Hide the key' : 'Show the key'}
            </Button>
          )}
          <Button
            variant={centre ? 'text' : 'secondary'}
            icon={<Icon name="download" />}
            onClick={() => void save()}
            disabled={saving}
            aria-describedby="grammar-download-note"
          >
            {saving ? 'Preparing…' : 'Download SVG'}
          </Button>
          <span id="grammar-download-note" className="visually-hidden">
            {centre
              ? 'The whole view at full size, with every family, category and word class open.'
              : 'The whole view at full size, with every family and word class open.'}
          </span>
        </div>
        {legendPresence.mounted && tabOf(view) && (
          <div
            id="grammar-legend"
            className={styles.legendBox}
            data-motion={legendMoved ? 'pop' : undefined}
            data-state={legendPresence.state}
          >
            <Legend variant={LEGEND[view.kind as keyof typeof LEGEND]} />
          </div>
        )}
      </section>
      <div className={styles.stage}>
        <GraphCanvas
          target={target}
          onActivate={onActivate}
          onCloseFamily={onCloseFamily}
          onIntent={onIntent}
          onViewport={onViewport}
          onShowLinks={onShowLinks}
          status={status}
          path={path}
          asked={askedId}
          chosen={babShown.state === 'enter' ? (babShown.value ?? null) : null}
          aside={
            babShown.value && (
              // The model verb's conjugation tables (HANDOFF-sarf §8c), the vocab bank's own.
              <BabPanel
                id={babShown.value}
                state={babShown.state}
                onClose={() => setBab(null)}
                tables={<BabTables bab={babShown.value} />}
              />
            )
          }
          search={
            <GraphSearch
              centre={centre}
              asked={asked}
              answer={answer}
              inputRef={searchRef}
              askRef={askRef}
              onPick={(id) => showLinks(id)}
              onDrop={leave}
              onAsk={ask}
              onAhead={onAhead}
              onLeave={onLeaveField}
              announce={announce}
            />
          }
        />
      </div>
      <p className="visually-hidden" role="status">
        {live}
      </p>
      {cx && <AlsoAllowed id={cx.id} />}
    </AppearProvider>
  );
}

/**
 * A focus view's heading (§6b): the crumbs of the walk, the term's title, its summary and its
 * definition. The lines crossfade on a walk; a new crumb rises, a removed one fades (row 56).
 */
function FocusTitles({
  term,
  origin,
  trail,
  base,
  onCrumb,
}: {
  term: GraphTerm;
  origin: GraphView;
  trail: string[];
  base: unknown;
  onCrumb(index: number): void;
}) {
  const appear = useAppear('m-fade');
  // One array per trail, so a removed crumb's exit runs out (useExitList compares arrays).
  const trailKey = trail.join('|');
  // biome-ignore lint/correctness/useExhaustiveDependencies: `trailKey` stands for `trail`.
  const { folded, shown } = useMemo(() => crumbsOf(trail), [trailKey]);
  const crumbs = useExitList(shown, (c) => `${c.index}:${c.id}`, DUR.fast);
  return (
    <div className={`${styles.titles} ${appear}`}>
      <nav aria-label="Where you are" className={styles.crumbs}>
        <Link to={viewPath(origin)} state={base}>
          {originLabel(origin)}
        </Link>
        {folded && (
          <>
            <span aria-hidden="true">›</span>
            <span title="Earlier steps">…</span>
          </>
        )}
        {crumbs.map(({ item, key, exiting }) => (
          <Crumb key={key} exiting={exiting}>
            <Link
              to={focusPath(item.id)}
              state={base}
              lang="ar"
              dir="rtl"
              className={styles.crumbAr}
              onClick={(e) => {
                e.preventDefault();
                onCrumb(item.index);
              }}
            >
              {graphTermOf(item.id)?.ar ?? item.id}
            </Link>
          </Crumb>
        ))}
        <Crumb key={`here:${term.id}`}>
          <span lang="ar" dir="rtl" aria-current="page" className={styles.crumbAr}>
            {term.ar}
          </span>
        </Crumb>
      </nav>
      <h2 id="grammar-view-title" className={`${styles.title} m-xfade`}>
        <Crossfade text={term.id}>
          <span lang="ar" dir="rtl" className={styles.titleAr}>
            {term.ar}
          </span>
          {term.en && <span>{term.en}</span>}
        </Crossfade>
      </h2>
      <p className={`${styles.line} m-xfade`}>
        <Crossfade text={term.id}>{focusSummary(term.id)}</Crossfade>
      </p>
      {term.definition && (
        <p className={`${styles.line} ${styles.definition} m-xfade`}>
          <Crossfade text={term.id}>{term.definition}</Crossfade>
        </p>
      )}
    </div>
  );
}

/** One crumb with its separator: rises in when added after the first paint, fades when removed. */
function Crumb({ exiting = false, children }: { exiting?: boolean; children: ReactNode }) {
  const rise = useAppear('m-rise');
  return (
    <span className={`${styles.crumb} ${rise}`} data-exit={exiting ? '' : undefined}>
      <span aria-hidden="true">›</span>
      {children}
    </span>
  );
}

/** The Ṣarf view's heading: what it draws and what a click does (HANDOFF-sarf §7). */
function SarfTitles() {
  const sarf = attributeGroups().find((g) => g.id === 'sarf');
  return (
    <div className={styles.titles}>
      <h2 id="grammar-view-title" className={styles.title}>
        {sarf && (
          <span lang="ar" dir="rtl" className={styles.titleAr}>
            {sarf.ar}
          </span>
        )}
        <span>Word forms</span>
      </h2>
      <p className={styles.line}>
        {registryLabel()} · {sarfCounts()}
      </p>
      <p className={styles.line}>
        Three bands, each right to left: verbs → simple and enhanced → the verb forms, each its
        model verb; nouns → underived, source noun, derived → their word classes; each declension
        class → its sign in each state, in the state’s colour (an attached class points to the class
        whose signs it takes). Click a word class for its links, a verb form for its principal
        parts.
      </p>
    </div>
  );
}

/** Roles any clause (or any construction) may take, which the construction's own view leaves out. */
function AlsoAllowed({ id }: { id: string }) {
  const cx = constructionOf(id);
  if (!cx) return null;
  const roles = alsoAllowedIn(cx);
  if (!roles.length) return null;
  const where = cx.kind === 'clause' ? 'any clause or any construction' : 'any construction';
  return (
    <section className={styles.head} aria-labelledby="also-allowed">
      <h2 id="also-allowed" className={styles.caption}>
        Also allowed here: roles whose parents are {where}
      </h2>
      <ul className={styles.chips} style={GEOMETRY}>
        {roles.map((r) => (
          <li
            key={r.id}
            className={graph.node}
            data-kind="role"
            data-case={roleCase(r)}
            title={[r.id, r.en].filter(Boolean).join(' — ')}
            style={{ '--g-ar': `${GRAPH_AR_PX.role}px` } as CSSProperties}
          >
            <span lang="ar" dir="rtl" className={graph.ar}>
              {arLabel(r)}
            </span>
            {r.en && <span className={graph.en}>{r.en}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
