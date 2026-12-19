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
import { G, nextUnlabelled, type Part, partOf, TARKIB, termLabel, type View } from '@tarkeeb/core';
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../../ui/Button.tsx';
import { usePhone } from '../../ui/breakpoints.ts';
import { isField, keepTabInside } from '../../ui/focus.ts';
import { Icon } from '../../ui/Icon.tsx';
import { DUR, usePresence, useReducedMotion } from '../../ui/motion.ts';
import { onPressOutside } from '../../ui/outside.ts';
import { SheetContent } from '../../ui/Sheet.tsx';
import { focusHome } from '../vimRuntime.ts';
import styles from './LabelPopover.module.css';
import { LabelStep } from './LabelStep.tsx';
import type { LabelPopoverState } from './labelFlow.ts';
import { LabelActions, ReviewLabels } from './ReviewLabels.tsx';
import { dispatch, undoLastLabel, useFlow } from './runtime.ts';
import { TypeStep } from './TypeStep.tsx';

const columnOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-part-column="${CSS.escape(id)}"]`);

export function LabelPopover({ view }: { view: View }) {
  const pop = useFlow((s) => s.popover);
  const advancing = useFlow((s) => s.advancing);
  const resume = useFlow((s) => s.resume);
  const reduced = useReducedMotion();
  const phone = usePhone();
  const open = pop?.phase === 'enter';
  const holding = phone && !open && !!pop && !!advancing && !!nextUnlabelled(view, advancing);
  const presence = usePresence(open || holding, reduced || !pop ? 0 : phone ? DUR.brisk : DUR.fast);
  const state = open ? 'enter' : 'exit';
  const sheetRef = useRef<HTMLDivElement>(null);

  const last = useRef<{ pop: LabelPopoverState; part: Part } | null>(null);
  const part = pop ? partOf(view, pop.partId) : undefined;
  if (pop && part) last.current = { pop, part };
  const shown = last.current;

  const caretRef = useRef<SVGSVGElement>(null);
  const { refs, floatingStyles, placement, middlewareData, isPositioned } = useFloating({
    placement: 'bottom',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(G.labelPopover.offset),
      flip({ padding: G.labelPopover.viewportPadding }),
      shift({ padding: G.labelPopover.viewportPadding, crossAxis: true }),
      size({
        padding: G.labelPopover.viewportPadding,
        apply({ availableHeight, availableWidth, elements }) {
          elements.floating.style.setProperty('--label-room', `${Math.floor(availableHeight)}px`);
          elements.floating.style.maxWidth = `${Math.floor(availableWidth)}px`;
        },
      }),
      arrow({ element: caretRef }),
    ],
  });

  const partId = shown?.part.id;
  useLayoutEffect(() => {
    refs.setReference(!phone && partId && presence.mounted ? columnOf(partId) : null);
  }, [partId, presence.mounted, refs, phone]);

  const [glide, setGlide] = useState(false);
  useEffect(() => {
    if (!presence.mounted) setGlide(false);
    else if (isPositioned) {
      const t = requestAnimationFrame(() => setGlide(true));
      return () => cancelAnimationFrame(t);
    }
  }, [presence.mounted, isPositioned]);

  useLayoutEffect(() => {
    const box = refs.floating.current ?? sheetRef.current;
    if (state === 'exit' && box?.contains(document.activeElement)) focusHome();
  }, [state, refs]);

  useEffect(() => {
    if (!open || phone) return;
    return onPressOutside(
      (target) =>
        !!refs.floating.current?.contains(target) ||
        !!target.closest('[aria-label="Sentence analysis"], header'),
      () => dispatch({ type: 'CLOSE' }),
    );
  }, [open, refs, phone]);

  if (!presence.mounted || !shown) return null;
  const { part: word, pop: question } = shown;
  const { step, back, dir } = question;
  const label = step === 'review' ? 'Review labels' : `Choose the ${step} of ${word.text}`;
  const backLabel = back === 'type' ? 'Back to the type' : 'Back to labels';
  const goBack = back ? () => dispatch({ type: 'BACK' }) : undefined;
  const close = () => dispatch({ type: 'CLOSE' });
  const term = step === 'class' ? word.role : word.wordClass;
  const caption = step === 'type' ? 'نوع الكلمة' : term ? termLabel(term, TARKIB) : null;
  const header = (
    <div className={styles.labelHeader} data-sheet-drag={phone ? '' : undefined}>
      {goBack && (
        <Button
          className={styles.labelBack}
          iconOnly
          aria-label={backLabel}
          aria-keyshortcuts="Backspace"
          icon={<Icon name="back" />}
          onClick={goBack}
        />
      )}
      {step === 'review' ? (
        <h2 className={styles.reviewTitle}>Review labels</h2>
      ) : (
        <h2 lang="ar" dir="rtl" className={styles.labelTitle}>
          <span className={styles.labelWord}>{word.text}</span>
          {caption && <span className={styles.labelContext}>{caption}</span>}
        </h2>
      )}
      <Button
        className={styles.labelClose}
        iconOnly
        aria-label="Close"
        aria-keyshortcuts="Escape"
        icon={<Icon name="close" />}
        onClick={close}
      />
    </div>
  );
  const body =
    step === 'type' ? (
      <TypeStep part={word} active={open} reviewing={!!resume} />
    ) : step === 'review' ? (
      <ReviewLabels view={view} except={resume?.partId ?? word.id} active={open} />
    ) : (
      <LabelStep view={view} part={word} pop={question} active={open} />
    );
  const actions = <LabelActions view={view} part={word} pop={question} />;
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || isField(e.target)) return;
    if (
      !e.shiftKey &&
      !e.altKey &&
      (e.ctrlKey || e.metaKey) &&
      e.code === 'KeyZ' &&
      undoLastLabel()
    ) {
      e.preventDefault();
    }
    if (goBack && e.key === 'Backspace') {
      e.preventDefault();
      goBack();
    }
  };
  const content = (
    <div
      key={`${word.id}:${step}`}
      className={styles.step}
      data-step-dir={dir === 'none' || reduced ? undefined : dir}
      data-state={open ? 'enter' : undefined}
    >
      {body}
    </div>
  );

  if (phone) {
    return (
      <SheetContent
        key={word.id}
        ref={sheetRef}
        label={label}
        state={state}
        header={header}
        onClose={close}
        onKeyDown={onKeyDown}
        footer={actions}
      >
        {content}
      </SheetContent>
    );
  }

  const above = placement.startsWith('top');
  const caretX = middlewareData.arrow?.x;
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
        inert={!open}
        className={[styles.popover, glide && 'm-glide'].filter(Boolean).join(' ')}
        style={{
          ...floatingStyles,
          width: G.labelPopover.roleIsm,
          transformOrigin: `${caretX === undefined ? '50%' : `${caretX + 9}px`} ${above ? '100%' : '0'}`,
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            close();
          } else onKeyDown(e);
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
        {header}
        {content}
        {actions}
      </div>
    </FloatingPortal>
  );
}
