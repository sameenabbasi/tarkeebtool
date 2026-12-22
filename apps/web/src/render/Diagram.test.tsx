import * as core from '@tarkeeb/core';
import {
  type AnalysisDoc,
  addSlotsOps,
  applyOp,
  GEOMETRY,
  leaveOutOp,
  makeView,
  newDoc,
  type Op,
  partsInOrder,
  setClassOp,
} from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { useSettings } from '../app/settings.ts';
import { MEDIA } from '../ui/breakpoints.ts';
import { DUR, HOLD } from '../ui/motion.ts';
import styles from './Diagram.module.css';
import { Diagram, type DiagramProps } from './Diagram.tsx';
import { OverviewToggle } from './OverviewToggle.tsx';

// jsdom has neither Arabic text metrics nor a layout engine. Keep the actual scene, navigation,
// pointer and scroll hooks so their coordinates and keys are exercised together.
vi.mock('./measure.ts', () => {
  const width = (text: string) => text.length * 8;
  const measure = { sentence: width, typeChip: width, roleChip: width, label: width };
  const sizes = { standard: { measure, size: 'standard' }, compact: { measure, size: 'compact' } };
  return { useMeasure: (size: keyof typeof sizes) => sizes[size] };
});

function viewport(width: number, ...media: string[]) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, width),
  );
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: media.includes(query),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

beforeEach(() => {
  vi.useFakeTimers();
  viewport(960);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const props = (doc: AnalysisDoc): DiagramProps => ({ doc, view: makeView(doc), relations: 'all' });
const ex01 = props(examples.ex01 as AnalysisDoc);
const host = () => screen.getByTestId('diagram-host');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('the diagram as a reading surface', () => {
  it('waits for its width, draws words without an entrance and fits the drawing as labels appear', () => {
    let resize: (width: number) => void;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(notify: (entries: { contentRect: DOMRect }[]) => void) {
          resize = (width) => notify([{ contentRect: new DOMRect(0, 0, width) }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    viewport(0);
    const onNav = vi.fn();
    const blank = props(newDoc('زيد'));
    const { container, rerender } = render(<Diagram {...blank} onNav={onNav} />);
    const scroller = container.querySelector('[data-diagram-scroller]') as HTMLElement;
    expect(scroller.getAttribute('aria-busy')).toBe('true');
    expect(onNav).not.toHaveBeenCalled();
    act(() => resize(800));
    expect(scroller.hasAttribute('aria-busy')).toBe(false);
    expect(onNav.mock.calls[0]?.[0].order).toEqual([button('زيد').dataset.nav]);
    expect(button('زيد').tabIndex).toBe(0);
    expect(button('زيد').classList.contains('m-tile-in')).toBe(false);
    expect(host().style.width).toBe('800px');
    expect(screen.queryByText('Class')).toBeNull();
    act(() => resize(900));
    expect(host().hasAttribute('data-instant')).toBe(true);
    expect(host().style.width).toBe('900px');
    const geo = GEOMETRY.standard;
    expect(host().style.height).toBe(
      `${geo.tileY + geo.tileHeight + geo.bottomPaddingWordsOnly}px`,
    );
    const id = button('زيد').dataset.nav as string;
    const typed = applyOp(blank.doc, setClassOp(id, 'class/ism')).doc;
    rerender(<Diagram {...props(typed)} onNav={onNav} />);
    expect(button('زيد, اسم')).toBeTruthy();
    expect(screen.getByText('Class')).toBeTruthy();
    const height = geo.bracketTop + geo.labelGap + geo.labelHeight + geo.bottomPadding;
    expect(host().style.height).toBe(`${height}px`);
    expect(host().querySelector('svg')?.getAttribute('viewBox')).toBe(`0 0 900 ${height}`);
    scroller.scrollTop = 18;
    scroller.scrollLeft = 12;
    fireEvent.scroll(scroller);
    expect(scroller.scrollTop).toBe(0);
    expect(scroller.scrollLeft).toBe(12);
    scroller.scrollLeft = 24;
    fireEvent.scroll(scroller);
    expect(scroller.scrollLeft).toBe(24);
  });

  it('reads restored and implied words, notes, selections and vocabulary alongside static relations', () => {
    const id = 'ex06:n2';
    render(
      <Diagram
        {...props(examples.ex06 as AnalysisDoc)}
        selected="stale"
        picked={[id]}
        inBank={new Set([id])}
        notes={{ [id]: { text: 'opening', highlight: true } }}
      />,
    );
    expect(host().getAttribute('aria-label')).toContain('Arrow keys');
    const tile = button(/^سْمِ, restored اسْمِ, اسم, مضاف, has a note, picked$/);
    expect(tile.title).toBe('Restored: اسْمِ\nopening');
    expect(tile.getAttribute('aria-pressed')).toBe('true');
    expect(tile.hasAttribute('aria-haspopup')).toBe(false);
    expect(tile.textContent).toContain('in vocab bank');
    expect(button(/^\(أَشْرَعُ\)/).tabIndex).toBe(0);
    expect(screen.queryByRole('button', { name: /^(Relation|Group|Role for)/ })).toBeNull();
    expect(host().querySelector('[data-relation]')?.textContent).toBe('التعلق');
    expect(host().querySelector('[data-group-label]')?.textContent).toBe('مركب توصيفي');
    expect(within(screen.getByRole('list')).getByText('مركب توصيفي: مضاف إليه')).toBeTruthy();
    expect(host().querySelectorAll(`svg path.${styles.arc}`)).toHaveLength(1);
  });

  it('marks a discontinuous bracket visually and in its accessible name', () => {
    render(<Diagram {...props(examples.ex04 as AnalysisDoc)} onNode={vi.fn()} />);
    expect(button(/, split$/).dataset.groupLabel).toBe('ex04:n10');
    expect(host().querySelector(`line.${styles.gap}`)).not.toBeNull();
  });

  it('displays a legacy scene’s explicit role placeholder and routes it to the role editor', () => {
    // V3 scenes never request a placeholder, but it remains part of the scene format.
    const scene = core.scene;
    vi.spyOn(core, 'scene').mockImplementation((...args) => {
      const layout = scene(...args);
      layout.tiles = layout.tiles.map((tile) =>
        tile.nodeId === 'ex01:n1'
          ? { ...tile, roleLabel: '', rolePlaceholder: true, done: false }
          : tile,
      );
      return layout;
    });
    const { rerender } = render(<Diagram {...ex01} />);
    expect(screen.getByText('الدور؟').closest('button')).toBeNull();
    const onRoleChip = vi.fn();
    rerender(<Diagram {...ex01} onRoleChip={onRoleChip} />);
    const chip = button('Role for قَرَأَ: not set');
    expect(chip.textContent).toBe('الدور؟');
    fireEvent.click(chip);
    expect(onRoleChip).toHaveBeenCalledWith('ex01:n1');
  });

  it('keeps class-only and deliberately omitted words distinct from unset roles', () => {
    const blank = newDoc('زيد هنا');
    const [first, second] = partsInOrder(makeView(blank)).map((p) => p.id) as [string, string];
    const typed = applyOp(blank, setClassOp(first, 'class/ism')).doc;
    const doc = applyOp(typed, leaveOutOp(makeView(typed), second) as Op).doc;
    const onMove = vi.fn();
    render(<Diagram {...props(doc)} onNode={vi.fn()} onMove={onMove} onRoleChip={vi.fn()} />);
    expect(button('زيد, اسم')).toBeTruthy();
    expect(button('هنا, left out')).toBeTruthy();
    expect(screen.queryByText('الدور؟')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Role for/ })).toBeNull();
    const group = button('Group التركيب؟');
    expect(screen.getByRole('listitem').textContent).toBe('التركيب؟');
    host().setPointerCapture = vi.fn();
    fireEvent.pointerDown(button('هنا, left out'));
    fireEvent.pointerMove(host(), { clientX: 480, clientY: GEOMETRY.standard.bracketTop });
    expect(screen.getByRole('status').textContent).toBe('Drop to move into التركيب؟');
    fireEvent.pointerUp(host());
    expect(onMove).toHaveBeenCalledWith(second, group.dataset.groupLabel, 1);
  });
});

describe('colour by construction and transliteration (Settings)', () => {
  afterEach(() => useSettings.setState({ groupColours: false, transliteration: false }));

  it('colours each part by its construction instead of its case', () => {
    useSettings.setState({ groupColours: true });
    const { container } = render(<Diagram {...props(examples.ex02 as AnalysisDoc)} />);
    // A group's type label wears its own colour.
    expect(container.querySelectorAll('[data-group-colour]').length).toBeGreaterThan(0);
    // Bracket lines come from the construction palette, not the case colours.
    const lines = [...container.querySelectorAll<SVGGElement>('g')]
      .map((g) => g.style.stroke)
      .filter(Boolean);
    expect(lines.some((c) => c.includes('--group-'))).toBe(true);
    expect(lines.some((c) => c.includes('--case-'))).toBe(false);
  });

  it('colours an editable group label too', () => {
    useSettings.setState({ groupColours: true });
    render(<Diagram {...props(examples.ex02 as AnalysisDoc)} onNode={vi.fn()} />);
    const groups = screen.getAllByRole('button', { name: /^Group / });
    expect(groups.some((g) => g.hasAttribute('data-group-colour'))).toBe(true);
  });

  it('draws an unlabelled word and a group-less sentence in the structure colour', () => {
    useSettings.setState({ groupColours: true });
    const { container } = render(<Diagram {...props(newDoc('زيد هنا'))} />);
    expect(container.querySelector('[data-group-colour]')).toBeNull();
  });

  it('keeps the case colours while it is off', () => {
    const { container } = render(<Diagram {...props(examples.ex02 as AnalysisDoc)} />);
    expect(container.querySelector('[data-group-colour]')).toBeNull();
  });

  it('writes a Latin line under each known label, for the eye only', () => {
    useSettings.setState({ transliteration: true });
    const { container } = render(<Diagram {...props(examples.ex01 as AnalysisDoc)} />);
    const latin = [...container.querySelectorAll('[data-latin]')];
    expect(latin.map((l) => l.textContent)).toContain('fāʿil');
    expect(latin.every((l) => l.getAttribute('aria-hidden') === 'true')).toBe(true);
  });
});

describe('editing a diagram', () => {
  it('routes clicks, modifiers, focus and role edits to the right node, with one Tab stop', () => {
    const onNode = vi.fn();
    const onNavFocus = vi.fn();
    const onRoleChip = vi.fn();
    const onGroupRole = vi.fn();
    const onChoice = vi.fn();
    const groupId = 'ex02:n7';
    render(
      <Diagram
        {...props(examples.ex02 as AnalysisDoc)}
        selected="rel:ex02:r16"
        pending={groupId}
        openGroup={groupId}
        openPart="ex02:n1"
        picked={[groupId]}
        notes={{ [groupId]: { text: 'reading', highlight: true } }}
        onNode={onNode}
        onNavFocus={onNavFocus}
        onRoleChip={onRoleChip}
        onGroupRole={onGroupRole}
        onChoice={onChoice}
      />,
    );
    const relation = button('Relation الرابط');
    expect(relation.hasAttribute('data-cursor')).toBe(true);
    expect([...host().querySelectorAll('[tabindex="0"]')]).toEqual([relation]);
    const part = button(/^زَيْدٌ,/);
    const group = button('Group جملة اسمية خبرية, جملة ابتدائية, has a note, picked');
    expect(group.hasAttribute('data-cursor')).toBe(false);
    expect(group.querySelector('[data-pick-mark] svg')).not.toBeNull();
    expect(group.querySelector('[data-source-mark]')).not.toBeNull();
    expect(group.title).toBe('reading');
    expect(group.getAttribute('aria-pressed')).toBe('true');
    expect(group.getAttribute('aria-expanded')).toBe('true');
    expect(part.getAttribute('aria-expanded')).toBe('true');
    part.focus();
    expect(onNavFocus).toHaveBeenCalledWith('ex02:n1');
    fireEvent.click(part);
    fireEvent.click(group, { shiftKey: true });
    fireEvent.click(relation, { metaKey: true });
    expect(onNode.mock.calls).toEqual([
      ['ex02:n1', { add: false }],
      [groupId, { add: true }],
      ['rel:ex02:r16', { add: true }],
    ]);
    fireEvent.click(button('Role for زَيْدٌ: مبتدأ'));
    fireEvent.click(button('Role of the group جملة اسمية خبرية: جملة ابتدائية'));
    fireEvent.click(button('Alternative analyses'));
    expect(onRoleChip).toHaveBeenCalledWith('ex02:n1');
    expect(onGroupRole).toHaveBeenCalledWith(groupId);
    expect(onChoice).toHaveBeenCalledWith('ex02:c13');
  });

  it('makes an empty slot a cursor stop and distinguishes filling from merely displaying it', () => {
    const op = addSlotsOps(ex01.view, 'ex01:n8', () => 'slot', ['role/fiil']) as Op;
    const diagram = props(applyOp(ex01.doc, op).doc);
    const onNode = vi.fn();
    const { rerender } = render(<Diagram {...diagram} onNode={onNode} />);
    const hole = button('Empty slot: فعل');
    expect(hole.hasAttribute('data-cursor')).toBe(false);
    expect(hole.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(hole, { ctrlKey: true });
    expect(onNode).toHaveBeenCalledWith('hole:slot', { add: true });
    rerender(<Diagram {...diagram} onNode={onNode} selected="hole:slot" filling="slot" />);
    expect(hole.tabIndex).toBe(0);
    expect(hole.hasAttribute('data-cursor')).toBe(true);
    expect(hole.getAttribute('aria-pressed')).toBe('true');
    expect(hole.querySelector('[data-source-mark]')).not.toBeNull();
  });

  it('places the alternatives marker clear of an empty slot beside the group label', () => {
    const example = props(examples.ex05 as AnalysisDoc);
    const op = addSlotsOps(example.view, 'ex05:n4', () => 'slot', ['role/majrur']) as Op;
    const diagram = props(applyOp(example.doc, op).doc);
    const onChoice = vi.fn();
    render(<Diagram {...diagram} onNode={vi.fn()} onChoice={onChoice} />);
    const marker = button('Alternative analyses');
    const slot = button('Empty slot: مجرور');
    // Both use the bracket's scroll shift; compare the fixed offsets in their calc()s.
    const left = (el: HTMLElement) => Number(el.style.left.match(/^calc\((-?\d+)px/)?.[1]);
    expect(left(slot) - left(marker.parentElement as HTMLElement)).toBe(32);
    fireEvent.click(marker);
    expect(onChoice).toHaveBeenCalledWith('ex05:c19');
  });

  it('moves the group controls and alternative marker onto a folded tile, hiding links only during motion', () => {
    const id = 'ex05:n4';
    const diagram = {
      ...props(examples.ex05 as AnalysisDoc),
      selected: id,
      onNode: vi.fn(),
      onGroupRole: vi.fn(),
      onChoice: vi.fn(),
      onCollapse: vi.fn(),
    };
    const { rerender } = render(<Diagram {...diagram} />);
    expect(button(/^Group جار ومجرور/).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Collapse group جار ومجرور'));
    expect(diagram.onCollapse).toHaveBeenCalledWith(id);
    rerender(<Diagram {...diagram} collapsed={new Set([id])} openGroup={id} />);
    const folded = button(/^Collapsed group فِي الدَّارِ/);
    expect(folded.classList.contains('m-tile-in')).toBe(true);
    expect(folded.getAttribute('aria-expanded')).toBe('true');
    expect(folded.tabIndex).toBe(0);
    expect(screen.queryByRole('button', { name: /^Group جار ومجرور/ })).toBeNull();
    expect(host().querySelector(`.${styles.linksMoving}`)).not.toBeNull();
    advance(DUR.moderate);
    expect(host().querySelector(`.${styles.linksMoving}`)).toBeNull();
    fireEvent.click(folded);
    fireEvent.click(button('Role for فِي الدَّارِ: خبر'));
    fireEvent.click(button('Alternative analyses'));
    fireEvent.click(button('Expand group جار ومجرور'));
    expect(diagram.onNode).toHaveBeenCalledWith(id, { add: false });
    expect(diagram.onGroupRole).toHaveBeenCalledWith(id);
    expect(diagram.onChoice).toHaveBeenCalledWith('ex05:c19');
    expect(diagram.onCollapse.mock.calls).toEqual([[id], [id]]);
  });

  it('keeps brackets visible across a relayout with reduced motion', () => {
    viewport(960, MEDIA.reducedMotion);
    const { rerender } = render(<Diagram {...ex01} />);
    rerender(<Diagram {...ex01} collapsed={new Set(['ex01:n5'])} />);
    expect(button(/^Collapsed group/).dataset.groupLabel).toBe('ex01:n5');
    expect(host().querySelector(`.${styles.linksMoving}`)).toBeNull();
    expect(host().querySelector('svg line')).not.toBeNull();
  });

  it('filters jump hints by prefix and keeps a group hint aligned with the sliding bracket label', () => {
    const hints = new Map([
      ['ex01:n1', 'aa'],
      ['ex01:n2', 'ss'],
      ['ex01:n5', 'as'],
    ]);
    const { rerender } = render(<Diagram {...ex01} hints={hints} />);
    expect(host().querySelectorAll('[data-hint]')).toHaveLength(3);
    rerender(<Diagram {...ex01} hints={hints} hintTyped="a" />);
    expect(host().querySelector('[data-hint="ss"]')).toBeNull();
    const group = host().querySelector<HTMLElement>('[data-hint="as"]');
    expect(group?.textContent).toBe('as');
    expect(group?.firstElementChild?.textContent).toBe('a');
    expect(group?.style.left).toContain('var(--label-shift-0');
    expect(host().querySelector<HTMLElement>('[data-hint="aa"]')?.style.left).toMatch(/^\d+px$/);
    const movingDrops = host().querySelectorAll('line[style*="translateX"]');
    expect(movingDrops).toHaveLength(1);
    expect(movingDrops[0]?.getAttribute('style')).toContain('--label-shift-0');
  });
});

describe('pointer and touch', () => {
  it('prevents a press from moving focus before the click picks a member', () => {
    viewport(320, MEDIA.touch, MEDIA.compact);
    const onNode = vi.fn();
    const { rerender } = render(<Diagram {...ex01} onNode={onNode} />);
    const tile = button(/^الطَّالِبُ,/);
    expect(fireEvent.mouseDown(tile)).toBe(true);
    rerender(<Diagram {...ex01} onNode={onNode} picking />);
    expect(fireEvent.mouseDown(host())).toBe(true);
    expect(fireEvent.mouseDown(tile)).toBe(false);
    expect(onNode).not.toHaveBeenCalled();
    fireEvent.click(tile);
    expect(onNode).toHaveBeenCalledWith('ex01:n2', { add: false });
  });

  it('deselects on mouse down but waits for a touch tap, suppressing only the touch context menu', () => {
    const onBackground = vi.fn();
    render(<Diagram {...ex01} onBackground={onBackground} />);
    fireEvent.pointerDown(host(), { pointerType: 'mouse' });
    expect(onBackground).toHaveBeenCalledTimes(1);
    expect(fireEvent.contextMenu(host())).toBe(true);
    fireEvent.pointerDown(host(), { pointerType: 'touch' });
    expect(fireEvent.contextMenu(host())).toBe(false);
    expect(onBackground).toHaveBeenCalledTimes(1);
    fireEvent.click(host());
    expect(onBackground).toHaveBeenCalledTimes(2);
    fireEvent.click(button(/^قَرَأَ,/));
    expect(onBackground).toHaveBeenCalledTimes(2);
  });

  it('lifts a held tile, shows the ghost and announces the target before dropping', () => {
    viewport(320, MEDIA.touch, MEDIA.compact);
    const onMove = vi.fn();
    render(<Diagram {...ex01} onMove={onMove} />);
    expect(host().getAttribute('aria-label')).toContain('Tap a word');
    expect(host().hasAttribute('data-compact')).toBe(true);
    expect(screen.queryByText('Words')).toBeNull();
    host().setPointerCapture = vi.fn();
    const tile = button(/^الطَّالِبُ,/);
    fireEvent.pointerDown(tile, { pointerType: 'touch' });
    advance(HOLD);
    expect(tile.hasAttribute('data-lifted')).toBe(true);
    fireEvent.pointerMove(host(), { clientX: 100, clientY: 30 });
    expect(tile.hasAttribute('data-lifted')).toBe(false);
    expect(host().hasAttribute('data-dragging')).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Not over a group');
    expect(screen.getAllByText('الطَّالِبُ')).toHaveLength(2);
    fireEvent.pointerMove(host(), { clientX: 100, clientY: GEOMETRY.compact.bracketTop });
    expect(screen.getByRole('status').textContent).toBe('Drop to move into مركب إضافي');
    fireEvent.pointerUp(host());
    expect(onMove).toHaveBeenCalledWith('ex01:n2', 'ex01:n5', 1);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('OverviewToggle and the scaled diagram', () => {
  const toggle = () => button('Overview: the whole sentence');
  const enterOverview = () => {
    fireEvent.click(toggle());
    act(() => {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersToNextFrame();
    });
  };

  it('disables the toggle when the whole sentence fits', () => {
    render(
      <>
        <OverviewToggle />
        <Diagram {...ex01} />
      </>,
    );
    expect(toggle().hasAttribute('disabled')).toBe(true);
    expect(toggle().title).toBe('The whole sentence already shows');
  });

  it('tracks entry, scale and return without deselecting the active word', () => {
    const onBackground = vi.fn();
    viewport(320, MEDIA.compact);
    render(
      <>
        <OverviewToggle />
        <Diagram {...ex01} selected="ex01:n1" onBackground={onBackground} />
      </>,
    );
    expect(toggle().hasAttribute('disabled')).toBe(false);
    expect(toggle().title).toBe('See the whole sentence at once');
    const scroller = host().closest('[data-diagram-scroller]') as HTMLElement;
    scroller.scrollLeft = 60;
    fireEvent.click(toggle());
    expect(host().style.transform).toBe('translateX(-60px)');
    expect(scroller.style.overflowX).toBe('hidden');
    fireEvent.pointerDown(host());
    fireEvent.click(host());
    expect(onBackground).not.toHaveBeenCalled();
    advance(DUR.moderate);
    const scale = 320 / Number.parseFloat(host().style.width);
    expect(Number(host().style.transform.match(/^scale\((.+)\)$/)?.[1])).toBeCloseTo(scale, 5);
    expect(scroller.style.height).toBe(
      `${Math.ceil(Number.parseFloat(host().style.height) * scale)}px`,
    );
    expect(button('Zoom back').getAttribute('aria-pressed')).toBe('true');
    expect(button('Zoom back').title).toBe('Zoom back (or tap a word)');
    fireEvent.click(button('Zoom back'));
    expect(host().style.transform).toMatch(/^translateX\(-/);
    advance(DUR.moderate);
    expect(host().style.transform).toBe('');
    expect(scroller.style.overflowX).toBe('');
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
  });

  it('zooms to a tapped node, the tile above a chip, or the nearest word across a gap without editing', () => {
    viewport(320, MEDIA.compact, MEDIA.touch);
    const onNavFocus = vi.fn();
    const onNode = vi.fn();
    render(
      <>
        <OverviewToggle />
        <Diagram {...ex01} onNavFocus={onNavFocus} onNode={onNode} />
      </>,
    );
    for (const [target, id] of [
      [button(/^قَرَأَ,/), 'ex01:n1'],
      [screen.getByText('فاعل'), 'ex01:n2'],
      [host(), 'ex01:n3'],
    ] as const) {
      enterOverview();
      // The midpoint falls between n2 and n3, closer to n3's centre.
      fireEvent.click(target, { clientX: 160 });
      expect(document.activeElement?.getAttribute('data-nav')).toBe(id);
      expect(onNavFocus).toHaveBeenLastCalledWith(id);
      expect(onNode).not.toHaveBeenCalled();
      advance(DUR.moderate);
      expect(host().hasAttribute('data-overview')).toBe(false);
    }
  });

  it('can return from an empty drawing without moving the cursor', () => {
    viewport(100);
    const onNavFocus = vi.fn();
    render(
      <>
        <OverviewToggle />
        <Diagram {...props(newDoc('…'))} onNavFocus={onNavFocus} />
      </>,
    );
    enterOverview();
    expect(host().hasAttribute('data-overview')).toBe(true);
    fireEvent.click(host());
    expect(onNavFocus).not.toHaveBeenCalled();
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
  });
});
