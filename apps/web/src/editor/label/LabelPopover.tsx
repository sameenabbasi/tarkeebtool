import {
  arrow,
  autoUpdate,
  FloatingPortal,
  flip,
  offset,
  shift,
  size,
  useFloating,
} from '@floating-ui/react';
import { G, nextUnlabelled, type Part, partOf, type View } from '@tarkeeb/core';
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../../ui/Button.tsx';
import { usePhone } from '../../ui/breakpoints.ts';
import { keepTabInside } from '../../ui/focus.ts';
import { Icon } from '../../ui/Icon.tsx';
import { DUR, usePresence, useReducedMotion } from '../../ui/motion.ts';
import { onPressOutside } from '../../ui/outside.ts';
import { SheetContent } from '../../ui/Sheet.tsx';
import { focusHome } from '../vimRuntime.ts';
import styles from './LabelPopover.module.css';
import { LabelFooter, LabelStep } from './LabelStep.tsx';
import type { LabelPopoverState, Step, StepDir } from './labelFlow.ts';
import { RoleStep } from './RoleStep.tsx';
import { dispatch, useFlow } from './runtime.ts';
import { TypeStep } from './TypeStep.tsx';

/** Where the popover anchors: the part's column (tile, chips and bar), so it rides down as
 * layers are added (§4b). Diagram marks it with `data-part-column`. */
const columnOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-part-column="${CSS.escape(id)}"]`);

/**
 * The step leaving during a Back/forward change (§5c "step change"). The new step mounts at once,
 * so keys typed mid-animation reach it (every animation is interruptible); its entrance waits
 * `--dur-fast` in CSS while the old step, drawn over it and inert, plays its exit.
 */
function useLeavingStep(pop: LabelPopoverState | null, reduced: boolean) {
  const step = pop?.step;
  const dir = pop?.dir ?? 'none';
  const prev = useRef(step);
  const [leaving, setLeaving] = useState<{ step: Step; dir: StepDir } | null>(null);
  useEffect(() => {
    const from = prev.current;
    prev.current = step;
    if (!step || !from || from === step || dir === 'none' || reduced) {
      setLeaving(null);
      return;
    }
    setLeaving({ step: from, dir });
    const t = window.setTimeout(() => setLeaving(null), DUR.fast);
    return () => window.clearTimeout(t);
  }, [step, dir, reduced]);
  return leaving;
}

export interface LabelPopoverProps {
  view: View;
}

/** The label popover: type step → role step, anchored under the part (§4). On a phone, the same
 * steps in the sheet (docs/HANDOFF-mobile.md §4b–4c). */
export function LabelPopover({ view: docView }: LabelPopoverProps) {
  const pop = useFlow((s) => s.popover);
  const advancing = useFlow((s) => s.advancing);
  const reduced = useReducedMotion();
  const phone = usePhone();
  const open = pop?.phase === 'enter';
  // On a phone the sheet stays up through the advance (timeline M1): this content stays, faded,
  // holding the sheet's height, until the next part's replaces it. With nothing next, it leaves
  // with the sheet.
  const both = useFlow((s) => s.both);
  const holding =
    phone && !open && !!pop && !!advancing && !!nextUnlabelled(docView, advancing, { both });
  // A popover set to null (undo) goes at once; one set to "exit" plays its exit (on a phone, as
  // long as the sheet takes to slide away).
  const presence = usePresence(open || holding, reduced || !pop ? 0 : phone ? DUR.brisk : DUR.fast);
  const state = open ? ('enter' as const) : ('exit' as const);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Keep the last content on screen through the exit animation.
  const last = useRef<{ pop: LabelPopoverState; seg: Part } | null>(null);
  const seg = pop ? partOf(docView, pop.partId) : undefined;
  if (pop && seg) last.current = { pop, seg };
  const shown = last.current;
  // Types leave at once in the sheet (§5 row 46): no leaving step drawn over the roles there.
  const leaving = useLeavingStep(shown?.pop ?? null, reduced || phone);

  const caretRef = useRef<SVGSVGElement>(null);
  const { refs, floatingStyles, placement, middlewareData, isPositioned } = useFloating({
    placement: 'bottom',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(G.labelPopover.offset),
      flip({ padding: G.labelPopover.viewportPadding }),
      shift({
        boundary: document.querySelector('[data-testid="diagram-host"]') ?? undefined,
      }),
      // Taller than the room under (or over) the word (an iPad on its side): the options scroll,
      // the header, the search field and the footer stay.
      size({
        padding: G.labelPopover.viewportPadding,
        apply({ availableHeight, elements }) {
          elements.floating.style.setProperty('--label-room', `${Math.floor(availableHeight)}px`);
        },
      }),
      arrow({ element: caretRef }),
    ],
  });

  const partId = shown?.pop.partId;
  useLayoutEffect(() => {
    if (partId && presence.mounted) refs.setReference(columnOf(partId));
  }, [partId, presence.mounted, refs]);

  // Glide only between parts of one open popover, never from wherever it last was.
  const [glide, setGlide] = useState(false);
  useEffect(() => {
    if (!presence.mounted) setGlide(false);
    else if (isPositioned) {
      const t = requestAnimationFrame(() => setGlide(true));
      return () => cancelAnimationFrame(t);
    }
  }, [presence.mounted, isPositioned]);

  // Leaving with focus inside (Esc, a role picked): focus returns to the cursor at once, so a key
  // typed during the exit or the advance reaches the editor, never the inert popover.
  useLayoutEffect(() => {
    const box = refs.floating.current ?? sheetRef.current;
    if (state === 'exit' && box?.contains(document.activeElement)) focusHome();
  }, [state, refs]);

  // Click outside the card (and the toolbar, which edits the same part) closes it (rule 10). A
  // phone's sheet closes only by ×, a drag, Back or Esc (mobile §4a).
  useEffect(() => {
    if (!open || phone) return;
    return onPressOutside(
      (t) =>
        !!refs.floating.current?.contains(t) ||
        !!t.closest('[aria-label="Sentence analysis"]') ||
        !!t.closest('header'),
      () => dispatch({ type: 'CLOSE' }),
    );
  }, [open, refs, phone]);

  if (!presence.mounted || !shown) return null;
  const { seg: part } = shown;
  const type = part.type;
  const step = shown.pop.step;
  const dir = shown.pop.dir;
  const width = step === 'type' ? G.labelPopover.type : G.labelPopover.roleIsm;
  const stepName = step === 'label' ? 'label' : step;
  const above = placement.startsWith('top');
  const caretX = middlewareData.arrow?.x;
  const caretCentre = caretX === undefined ? '50%' : `${caretX + 9}px`;
  const label = `Choose the ${stepName} of ${part.text}`;
  const caption = (which: Step) =>
    which === 'label' ? (
      'Label'
    ) : which === 'type' ? (
      'Type of'
    ) : (
      <>
        Role ·{' '}
        <span lang="ar" className={styles.captionAr}>
          {type ? { ism: 'اسم', fiil: 'فعل', harf: 'حرف' }[type] : ''}
        </span>
      </>
    );
  const body = (which: Step, active: boolean) =>
    which === 'label' ? (
      <LabelStep view={docView} part={part} active={active} />
    ) : which === 'type' ? (
      <TypeStep view={docView} part={part} active={active} />
    ) : (
      <RoleStep
        view={docView}
        filler={part.node}
        parentId={part.parentId}
        current={part.role}
        query={shown.pop.query}
        active={active}
      />
    );

  if (phone) {
    // One part's content: a tap on another part (or the advance) swaps it in place, fading.
    return (
      <SheetContent
        key={part.id}
        ref={sheetRef}
        label={label}
        state={state}
        kicker={caption(step)}
        title={part.text}
        onBack={step === 'role' && both ? () => dispatch({ type: 'BACK' }) : undefined}
        backLabel="Back to the type"
        onClose={() => dispatch({ type: 'CLOSE' })}
        footer={step === 'label' ? <LabelFooter view={docView} part={part} /> : undefined}
      >
        <div
          key={step}
          className={styles.sheetStep}
          data-step-dir={dir === 'none' || reduced ? undefined : dir}
          data-state={dir === 'none' || reduced ? undefined : 'enter'}
        >
          {body(step, open)}
        </div>
      </SheetContent>
    );
  }

  const content = (which: Step, active: boolean) => (
    <>
      <div className={styles.header}>
        {which === 'role' && both && (
          <Button
            variant="secondary"
            iconOnly
            aria-label="Back to the type"
            aria-keyshortcuts="Backspace"
            icon={<Icon name="back" />}
            onClick={() => dispatch({ type: 'BACK' })}
          />
        )}
        <div className={styles.title}>
          <span className={styles.caption}>{caption(which)}</span>
          <span lang="ar" className={styles.word}>
            {part.text}
          </span>
        </div>
        <Button
          variant="ghost"
          iconOnly
          aria-label="Close"
          aria-keyshortcuts="Escape"
          icon={<Icon name="close" />}
          className={styles.close}
          onClick={() => dispatch({ type: 'CLOSE' })}
        />
      </div>
      {body(which, active)}
    </>
  );

  return (
    <FloatingPortal>
      <div
        ref={refs.setFloating}
        role="dialog"
        aria-modal="false"
        aria-label={label}
        tabIndex={-1}
        data-motion={above ? 'pop-up' : 'pop'}
        data-state={presence.state}
        // While it plays its exit it takes no focus or keys: they go to the editor at once.
        inert={presence.state === 'exit'}
        className={[styles.popover, glide && 'm-glide'].filter(Boolean).join(' ')}
        style={
          {
            ...floatingStyles,
            width,
            transformOrigin: `${caretCentre} ${above ? '100%' : '0'}`,
          } as CSSProperties
        }
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            dispatch({ type: 'CLOSE' });
          }
          keepTabInside(e, refs.floating.current);
        }}
      >
        <svg
          ref={caretRef}
          aria-hidden="true"
          className={[styles.caret, above && styles.caretBelow, glide && 'm-glide']
            .filter(Boolean)
            .join(' ')}
          width="18"
          height="10"
          viewBox="0 0 18 10"
          style={{ left: caretX ?? 0 }}
        >
          <path d="M0 10 L9 1 L18 10" />
        </svg>

        <div
          key={step}
          className={styles.step}
          data-step-dir={dir === 'none' || reduced ? undefined : dir}
          data-state={dir === 'none' || reduced ? undefined : 'enter'}
          style={dir === 'none' ? undefined : { animationDelay: 'var(--dur-fast)' }}
        >
          {content(step, open)}
        </div>
        {leaving && (
          <div
            key={`leaving-${leaving.step}`}
            aria-hidden="true"
            inert
            className={`${styles.step} ${styles.stepLeaving}`}
            data-step-dir={leaving.dir}
            data-state="exit"
          >
            {content(leaving.step, false)}
          </div>
        )}
      </div>
    </FloatingPortal>
  );
}
