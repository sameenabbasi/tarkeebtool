import { isPartDone, type Part, partsInOrder, TARKIB, termLabel, type View } from '@tarkeeb/core';
import { useLayoutEffect, useRef } from 'react';
import { Button } from '../../ui/Button.tsx';
import { useTouch } from '../../ui/breakpoints.ts';
import { Icon } from '../../ui/Icon.tsx';
import styles from './LabelPopover.module.css';
import { canLeaveOut, canSplitPart, type LabelPopoverState } from './labelFlow.ts';
import { dispatch, undoLastLabel, useFlow, useLastLabel } from './runtime.ts';

const reviewable = (view: View, except: string) =>
  partsInOrder(view).filter((p) => p.id !== except && isPartDone(p));

/** Review without closing the shared sheet or restarting the walk. No change is required. */
export function ReviewLabels({
  view,
  except,
  active,
}: {
  view: View;
  except: string;
  active: boolean;
}) {
  const list = useRef<HTMLUListElement>(null);
  const touch = useTouch();
  useLayoutEffect(() => {
    if (!active) return;
    const target = touch
      ? list.current?.closest<HTMLElement>('[role="dialog"]')
      : list.current?.querySelector('button');
    target?.focus({ preventScroll: true });
  }, [active, touch]);
  return (
    <ul ref={list} className={styles.reviewList}>
      {reviewable(view, except).map((p) => (
        <li key={p.id}>
          <Button variant="secondary" onClick={() => dispatch({ type: 'REVIEW_PART', id: p.id })}>
            <span lang="ar" dir="rtl" className={styles.groupAr}>
              {p.text}
            </span>
            {p.wordClass && (
              <span lang="ar" dir="rtl">
                {termLabel(p.wordClass, TARKIB)}
              </span>
            )}
            {p.role && (
              <span lang="ar" dir="rtl">
                {termLabel(p.role, TARKIB)}
              </span>
            )}
            {!p.wordClass && !p.role && <span>Left out</span>}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function LabelActions({
  view,
  part,
  pop,
}: {
  view: View;
  part: Part;
  pop: LabelPopoverState;
}) {
  const resume = useFlow((s) => s.resume);
  const edit = useLastLabel();
  const root = pop.step === 'type';
  const split = root && !resume && canSplitPart(part);
  const leaveOut = root && canLeaveOut(part);
  const skip = !resume && (pop.step === 'label' || pop.back === 'label');
  const review = pop.walk && !resume && reviewable(view, part.id).length > 0;
  if (!split && !leaveOut && !skip && !resume && !review && !edit) return null;
  return (
    <div className={styles.labelActions}>
      {edit?.notice && (
        <p className={styles.empty} role="status">
          {edit.notice}
        </p>
      )}
      {split && <Button onClick={() => dispatch({ type: 'SPLIT' })}>Split</Button>}
      {leaveOut && <Button onClick={() => dispatch({ type: 'LEAVE_OUT' })}>Leave out</Button>}
      {review && (
        <Button aria-label="Review labels" onClick={() => dispatch({ type: 'REVIEW_LABELS' })}>
          Review
        </Button>
      )}
      {edit && (
        <Button
          iconOnly
          aria-label="Undo last label"
          title="Undo last label"
          icon={<Icon name="undo" />}
          onClick={undoLastLabel}
        />
      )}
      {resume ? (
        <Button className={styles.continue} onClick={() => dispatch({ type: 'RESUME' })}>
          Resume labelling
        </Button>
      ) : skip ? (
        <Button
          className={styles.continue}
          aria-keyshortcuts="Space"
          onClick={() => dispatch({ type: 'SKIP' })}
        >
          Skip
        </Button>
      ) : null}
    </div>
  );
}
