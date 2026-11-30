import { attributeOf, babLabel, babOf, classOf, labelOf, TARKIB } from '@tarkeeb/core';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from '../ui/Button.tsx';
import { usePhone, useRail } from '../ui/breakpoints.ts';
import { giveBack, panelEscape, useOpener } from '../ui/focus.ts';
import { Icon } from '../ui/Icon.tsx';
import { Sheet, SheetHead, SheetScroll, sheetPanel } from '../ui/Sheet.tsx';
import styles from './BabPanel.module.css';

export interface BabPanelProps {
  /** The verb form (a `bab/` id). */
  id: string;
  /** Presence: up, or playing its exit. */
  state: 'enter' | 'exit';
  onClose(): void;
  /**
   * The model verb's conjugation tables (docs/HANDOFF-sarf.md §8c): the vocab workstream's
   * `vocab/BabTables.tsx` (`<BabTables bab={id} />`), built on the form's own model verb
   * (`conjugate`). Passed in at integration; drawn under the principal parts, in the side panel
   * and in the phone's sheet.
   */
  tables?: ReactNode;
}

/**
 * A verb form's principal parts, opened from its node in the Ṣarf view (HANDOFF-sarf §7): beside
 * the canvas on a wide screen, a full-height sheet on a phone. Everything in it is the registry's
 * (patterns.yaml); its labels are the registry's class names.
 */
export function BabPanel(p: BabPanelProps) {
  return usePhone() ? <BabSheet {...p} /> : <BabAside {...p} />;
}

/** The verb form's caption: "Verb form (ن)", "Verb form (IV)". */
const kickerOf = (id: string) => `Verb form ${babLabel(id, 'course')}`;

function BabAside({ id, state, onClose, tables }: BabPanelProps) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  const opener = useOpener();
  const b = babOf(id);
  // Focus moves in on open (its heading, so the parts read first) and back to the node after.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => () => giveBack(opener), [opener]);
  if (!b) return null;
  return (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      className={`${styles.aside} nowheel nopan nodrag`}
      data-motion="pop"
      data-state={state}
      inert={state === 'exit'}
      onKeyDown={(e: KeyboardEvent) => panelEscape(e, ref.current, onClose)}
    >
      <div className={styles.head}>
        <div className={styles.titles}>
          <span className={styles.kicker}>{kickerOf(id)}</span>
          <h2 id={titleId} className={styles.title}>
            <span lang="ar" dir="rtl" className={styles.titleAr}>
              {labelOf(b)}
            </span>
          </h2>
          {b.en && <p className={styles.en}>{b.en}</p>}
        </div>
        <Button
          variant="ghost"
          iconOnly
          aria-label="Close"
          icon={<Icon name="close" />}
          onClick={onClose}
        />
      </div>
      <div className={styles.body}>
        <BabParts id={id} />
        {tables}
      </div>
    </aside>
  );
}

function BabSheet({ id, state, onClose, tables }: BabPanelProps) {
  const rail = useRail();
  const opener = useOpener();
  const b = babOf(id);
  // Focus goes back to the node once the sheet (and its hold on the page) is gone.
  useEffect(
    () => () => {
      requestAnimationFrame(() => giveBack(opener));
    },
    [opener],
  );
  if (!b) return null;
  return (
    <Sheet
      modal
      full
      side={rail}
      state={state}
      label={`${kickerOf(id)}: ${labelOf(b)}`}
      onDismiss={onClose}
    >
      <div className={sheetPanel}>
        <SheetHead kicker={kickerOf(id)} title={labelOf(b)} onClose={onClose} />
        <SheetScroll className={styles.sheetBody}>
          {b.en && <p className={styles.en}>{b.en}</p>}
          <BabParts id={id} />
          {tables}
        </SheetScroll>
      </div>
    </Sheet>
  );
}

/** A class's name for a part (فعل ماض · past tense verb), from the registry. */
function PartName({ cls }: { cls: string }) {
  const c = classOf(cls);
  return (
    <>
      <span lang="ar" dir="rtl" className={styles.partAr}>
        {labelOf(c)}
      </span>
      {c?.en && <span className={styles.partEn}>{c.en}</span>}
    </>
  );
}

/**
 * The model verb's principal parts (patterns.yaml): past, present, maṣdar, the form's letter or
 * numeral and its other names, and the model verb's meaning in the course.
 */
export function BabParts({ id }: { id: string }) {
  const b = babOf(id);
  if (!b) return null;
  const form = attributeOf('attr/verb_form');
  const tarkib = b.alt?.find((a) => a.school === TARKIB)?.ar;
  const rows: { key: string; name: ReactNode; value: ReactNode }[] = [
    { key: 'past', name: <PartName cls="class/fiil_madi" />, value: ar(b.past) },
    { key: 'present', name: <PartName cls="class/fiil_mudari" />, value: ar(b.present) },
  ];
  if (b.masdar)
    rows.push({ key: 'masdar', name: <PartName cls="class/masdar" />, value: ar(b.masdar) });
  rows.push({
    key: 'form',
    name: (
      <>
        {form && (
          <span lang="ar" dir="rtl" className={styles.partAr}>
            {form.ar}
          </span>
        )}
        <span className={styles.partEn}>{form?.en ?? 'verb form'}</span>
      </>
    ),
    value: (
      <span dir="rtl" className={styles.forms}>
        {ar(babLabel(id, 'course'))}
        {tarkib && ar(tarkib)}
      </span>
    ),
  });
  if (b.english)
    rows.push({
      key: 'meaning',
      name: <span className={styles.partEn}>Meaning of the model verb</span>,
      value: <span className={styles.meaning}>{b.english}</span>,
    });
  return (
    <dl className={styles.parts}>
      {rows.map((r) => (
        <div key={r.key} className={styles.row}>
          <dt className={styles.name}>{r.name}</dt>
          <dd className={styles.value}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const ar = (text: string) => (
  <span lang="ar" dir="rtl" className={styles.ar}>
    {text}
  </span>
);
