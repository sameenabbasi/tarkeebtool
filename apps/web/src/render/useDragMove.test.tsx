import { type AnalysisDoc, applyOp, makeView, type Scene, scene } from '@tarkeeb/core';
import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { HOLD, HOLD_SLOP } from '../ui/motion.ts';
import { useDragMove } from './useDragMove.ts';

// ex01: the clause contains the verb, subject and an idafa (two nouns).
const verb = 'ex01:n1';
const subject = 'ex01:n2';
const idafa = 'ex01:n5';
const clause = 'ex01:n8';
const doc = examples.ex01 as AnalysisDoc;
const view = makeView(doc);
const measure = { sentence: () => 64, typeChip: () => 64, roleChip: () => 64, label: () => 48 };
const S = scene(doc, measure, view);
const clauseY = S.geo.bracketTop + S.geo.rowStep;
const touch = { pointerType: 'touch', pointerId: 7 };
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Diagram({
  layout,
  tree,
  move,
  hold,
  click,
}: {
  layout: Scene | null;
  tree: typeof view;
  move: Parameters<typeof useDragMove>[3];
  hold: Parameters<typeof useDragMove>[4];
  click: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { handlers, drag, lifted } = useDragMove(layout, tree, ref, move, hold);
  return (
    <div ref={layout ? ref : null} {...handlers}>
      <button type="button" data-part-id={verb} onClick={click}>
        <span> قرأ </span>
      </button>
      <button type="button" data-group-label={clause}>
        الجملة
      </button>
      <button type="button" data-group-label={idafa}>
        مركب إضافي
      </button>
      <output
        data-lifted={lifted}
        data-x={drag?.x}
        data-y={drag?.y}
        data-target={drag?.target?.groupId}
      >
        {drag?.text}
      </output>
    </div>
  );
}

function diagram({
  layout = S,
  tree = view,
  movable = true,
  pickable = true,
}: {
  layout?: Scene | null;
  tree?: typeof view;
  movable?: boolean;
  pickable?: boolean;
} = {}) {
  const move = vi.fn();
  const hold = vi.fn();
  const click = vi.fn();
  const { container, getByText } = render(
    <Diagram
      layout={layout}
      tree={tree}
      move={movable ? move : undefined}
      hold={pickable ? hold : undefined}
      click={click}
    />,
  );
  const host = container.firstElementChild as HTMLDivElement;
  host.getBoundingClientRect = () => new DOMRect(20, 40, 800, 500);
  host.setPointerCapture = vi.fn();
  host.releasePointerCapture = vi.fn();
  const state = container.querySelector('output') as HTMLOutputElement;
  const word = getByText('قرأ');
  const over = (x: number, y: number, pointer: PointerEventInit = {}) =>
    fireEvent.pointerMove(host, { clientX: x + 20, clientY: y + 40, ...pointer });
  return {
    host,
    word,
    state,
    over,
    move,
    hold,
    click,
    group: getByText('الجملة'),
    inner: getByText('مركب إضافي'),
  };
}

describe('moving a word or group by pointer', () => {
  it('leaves short presses and unrelated pointers alone, then captures and drops in RTL order', () => {
    const { host, word, state, over, move, click } = diagram();
    fireEvent.pointerDown(word, { clientX: 20, clientY: 40 });
    over(3, 0);
    over(200, 232, { pointerId: 99 });
    expect(host.setPointerCapture).not.toHaveBeenCalled();
    over(4, 0);
    expect(state.textContent).toBe('قرأ');
    expect(state.dataset.target).toBeUndefined();
    over(200, 232); // Between the two nouns.
    expect(state.dataset).toMatchObject({ x: '200', y: '232', target: idafa });
    expect(host.setPointerCapture).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(host);
    expect(move).toHaveBeenCalledWith(verb, idafa, 1);
    expect(host.releasePointerCapture).toHaveBeenCalledOnce();
    expect(state.textContent).toBe('');
    expect(fireEvent.click(word)).toBe(false);
    expect(click).not.toHaveBeenCalled();
    fireEvent.click(word);
    expect(click).toHaveBeenCalledOnce();
  });

  it('reorders within the same group using the nested bracket centre and excludes the moving word', () => {
    const { host, word, over, move, click } = diagram();
    fireEvent.pointerDown(word);
    over(300, clauseY); // Left of the subject, right of the idafa.
    fireEvent.pointerUp(host);
    expect(move).toHaveBeenCalledWith(verb, clause, 1);
    wait(0);
    fireEvent.click(word);
    expect(click).toHaveBeenCalledOnce();
  });

  it('counts undrawn children and open slots when appending to a group', () => {
    const withSlot = applyOp(doc, {
      op: 'slot.add',
      parentId: clause,
      edgeId: 'slot',
      role: 'role/hal',
    }).doc;
    const tree = makeView(withSlot);
    const layout = { ...S, tiles: S.tiles.filter((t) => t.nodeId !== subject) };
    const { word, over, host, move } = diagram({ layout, tree });
    fireEvent.pointerDown(word);
    over(90, clauseY);
    fireEvent.pointerUp(host);
    expect(move).toHaveBeenCalledWith(verb, clause, 3);
  });

  it.each([1, 2])(
    'prefers the deepest, then narrowest of overlapping targets (clause level %i)',
    (level) => {
      // Bring the clause into the same row as the idafa, with the wider hit area first.
      const layout = {
        ...S,
        brackets: S.brackets
          .map((b) => (b.nodeId === clause ? { ...b, level, y: 232 } : { ...b, role: null }))
          .reverse(),
      };
      const { word, over, host, move } = diagram({ layout });
      fireEvent.pointerDown(word);
      over(315, 232);
      fireEvent.pointerUp(host);
      expect(move).toHaveBeenCalledWith(verb, idafa, 0);
    },
  );

  it('rejects self and descendant targets and ignores stale brackets over non-groups', () => {
    const layout = {
      ...S,
      brackets: S.brackets.map((b) => (b.nodeId === clause ? { ...b, nodeId: subject } : b)),
    };
    const { group, inner, over, state, host, move } = diagram({ layout });
    fireEvent.pointerDown(group);
    over(200, 232);
    expect(state.dataset.target).toBeUndefined();
    fireEvent.pointerUp(host);
    fireEvent.pointerDown(inner);
    over(200, 232);
    expect(state.dataset.target).toBeUndefined();
    over(300, clauseY);
    fireEvent.pointerUp(host);
    expect(move).not.toHaveBeenCalled();
  });

  it('does not drag background or secondary clicks and has no drop target without a layout', () => {
    const { host, word, over, state, move } = diagram({ layout: null });
    fireEvent.pointerDown(word, { button: 2 });
    fireEvent.pointerDown(host);
    over(200, 232);
    expect(state.textContent).toBe('');
    fireEvent.pointerDown(word);
    over(200, 232);
    expect(state.dataset).toMatchObject({ x: '220', y: '272' });
    fireEvent.pointerUp(host);
    expect(move).not.toHaveBeenCalled();
  });

  it('cancels on Escape before the editor handles it, and only while dragging', () => {
    const { host, word, over, state, move } = diagram();
    const editor = vi.fn();
    host.addEventListener('keydown', editor);
    fireEvent.pointerDown(word);
    over(200, 232);
    fireEvent.keyDown(host, { key: 'Enter' });
    expect(state.dataset.target).toBe(idafa);
    fireEvent.keyDown(host, { key: 'Escape' });
    expect(editor).toHaveBeenCalledOnce();
    expect(state.textContent).toBe('');
    fireEvent.pointerUp(host);
    expect(move).not.toHaveBeenCalled();
    fireEvent.keyDown(host, { key: 'Escape' });
    expect(editor).toHaveBeenCalledTimes(2);
  });
});

describe('finger lift', () => {
  it('lets a swipe scroll, but locks scrolling during a lift and the ensuing drag', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    const { host, word, state, over, move, hold } = diagram();
    const scroll = () => fireEvent.touchMove(host, { cancelable: true });
    fireEvent.pointerDown(word, { ...touch, clientX: 20, clientY: 40 });
    over(HOLD_SLOP + 1, 0, touch);
    wait(HOLD);
    expect(state.dataset.lifted).toBeUndefined();
    expect(scroll()).toBe(true);
    fireEvent.pointerUp(host, touch);
    fireEvent.pointerDown(word, { ...touch, clientX: 20, clientY: 40 });
    over(HOLD_SLOP, 0, touch);
    wait(HOLD - 1);
    expect(vibrate).not.toHaveBeenCalled();
    wait(1);
    expect(vibrate).toHaveBeenCalledWith(10);
    expect(state.dataset.lifted).toBe(verb);
    expect(scroll()).toBe(false);
    over(200, 232, touch);
    expect(state.dataset.lifted).toBeUndefined();
    expect(scroll()).toBe(false);
    fireEvent.pointerUp(host, touch);
    expect(move).toHaveBeenCalledWith(verb, idafa, 1);
    expect(hold).not.toHaveBeenCalled();
    expect(scroll()).toBe(true);
  });

  it('supports hold-to-pick without moving even if vibration fails; only its own click is swallowed', () => {
    vi.stubGlobal('navigator', {
      vibrate: () => {
        throw new Error('not allowed');
      },
    });
    const { inner, word, host, over, state, hold, click } = diagram({ movable: false });
    fireEvent.pointerDown(word);
    over(200, 232);
    expect(state.textContent).toBe('');
    fireEvent.pointerDown(inner, touch);
    wait(HOLD);
    expect(state.dataset.lifted).toBe(idafa);
    over(200, 232, touch);
    fireEvent.pointerUp(host, touch);
    expect(hold).toHaveBeenCalledWith(idafa);
    fireEvent.click(word);
    expect(click).toHaveBeenCalledOnce();
    expect(fireEvent.click(inner)).toBe(false);
    expect(fireEvent.click(inner)).toBe(true);
  });

  it('allows a later tap on the lifted word when the browser sent no synthetic click', () => {
    const { word, host, click } = diagram({ pickable: false });
    fireEvent.pointerDown(word, touch);
    wait(HOLD);
    const up = createEvent.pointerUp(host, touch);
    fireEvent(host, up);
    const later = createEvent.click(word);
    Object.defineProperty(later, 'timeStamp', { value: up.timeStamp + HOLD });
    fireEvent(word, later);
    expect(click).toHaveBeenCalledOnce();
  });

  it('forgets cancelled lifts and does not lift a replacement mouse press', () => {
    const { word, inner, host, state, hold } = diagram();
    fireEvent.pointerDown(word, touch);
    fireEvent.pointerDown(inner);
    wait(HOLD);
    expect(state.dataset.lifted).toBeUndefined();
    fireEvent.pointerDown(word, touch);
    wait(HOLD);
    expect(state.dataset.lifted).toBe(verb);
    fireEvent.pointerCancel(host, touch);
    expect(state.dataset.lifted).toBeUndefined();
    fireEvent.pointerUp(host, touch);
    expect(hold).not.toHaveBeenCalled();
  });
});
