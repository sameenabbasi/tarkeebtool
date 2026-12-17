import type { ReactNode } from 'react';
import { useTouch } from '../ui/breakpoints.ts';
import { Kbd } from '../ui/Kbd.tsx';
import { Modal } from '../ui/Modal.tsx';
import { CASE_GROUPS } from './caseGroups.ts';
import styles from './InfoModal.module.css';
import { KeyList, TapList } from './KeyList.tsx';

const ar = (t: string) => (
  <bdi lang="ar" className={styles.ar}>
    {t}
  </bdi>
);

const RELATE: [string, ReactNode] = [
  'Relate and imply',
  <>
    Draw {ar('رابط')}, {ar('صاحب الحال')} or {ar('تعلق')} between constituents, and add implied
    words such as {ar('هو')} or {ar('كائن')}.
  </>,
];
const INSPECT: [string, ReactNode] = [
  'Inspect',
  'Class, attributes, position, relations, other analyses and the registry’s notes. Notes are advice; they never block.',
];
const READ: [string, ReactNode] = [
  'Read',
  'The i’rab and the tarkīb are written from the diagram as you go.',
];

/** With a keyboard and mouse. */
const STEPS: [string, ReactNode][] = [
  [
    'Split',
    'Cut a word into its parts (a verb and its attached pronoun, a particle and its noun).',
  ],
  [
    'Label',
    <>
      Click a dashed word (or move the cursor to it and press <Kbd>Enter</Kbd>) and give it what the
      book would write in its box: its role ({ar('فاعل')}, {ar('مجرور')}…) or its type ({ar('اسم')},{' '}
      {ar('فعل')}, {ar('حرف')}: <Kbd>1</Kbd> <Kbd>2</Kbd> <Kbd>3</Kbd>, or {ar('حرف جر')}
      …), from one search. The next word opens by itself. <Kbd>+</Kbd> (Ask both) asks each word’s
      type and then its role; <Kbd>Space</Kbd> leaves a word out (the {ar('تاء')} of {ar('جاءتْ')}).
      Enter on a labelled word adds the other half.
    </>,
  ],
  [
    'Group',
    <>
      <Kbd>v</Kbd> and move to select the parts or groups that belong together (<Kbd>Space</Kbd>{' '}
      adds one across a gap, or Shift-click), then <Kbd>g</Kbd>; say what they form (
      {ar('مركب إضافي')}, {ar('جار ومجرور')}, {ar('جملة فعلية')}…) and their role. Groups build up
      from the words, bottom-up. When nothing else needs a label the cursor waits on the sentence’s
      own label: <Kbd>Enter</Kbd> labels it.
    </>,
  ],
  [
    'Word forms',
    <>
      Only where it matters: Form in a word’s label menu, or <Kbd>t</Kbd> (Word forms in the
      toolbar) to walk the words one at a time, asks for its form: a verb’s tense, {ar('الصيغة')}{' '}
      and voice, a noun’s kind, number and {ar('الصرف')}. A choice is recorded at once (<Kbd>1</Kbd>
      –<Kbd>9</Kbd> or a click); <Kbd>Space</Kbd> skips a word, <Kbd>Esc</Kbd> stops. Particles are
      passed over.
    </>,
  ],
  RELATE,
  INSPECT,
  READ,
];

/** On touch (docs/HANDOFF-mobile.md §2b.3): the same steps in taps, no keys. */
const STEPS_TOUCH: [string, ReactNode][] = [
  [
    'Split',
    'Cut a word into its parts (a verb and its attached pronoun, a particle and its noun): tap the word, then Split the word into parts.',
  ],
  [
    'Label',
    <>
      Tap a dashed word, then its role or its type ({ar('اسم')}, {ar('فعل')}, {ar('حرف')}…): one is
      enough, as in the book. The next word comes up by itself. Ask both asks the type and then the
      role of each word; Leave out passes a word over. Tap a labelled word twice to add the other
      half.
    </>,
  ],
  [
    'Group',
    <>
      Press and hold a word and let go (or tap Group), tap the parts or groups that belong together,
      then Group them; say what they form ({ar('مركب إضافي')}, {ar('جار ومجرور')},{' '}
      {ar('جملة فعلية')}…) and their role. Groups build up from the words, bottom-up. When nothing
      else needs a label, tap the sentence’s own label.
    </>,
  ],
  [
    'Word forms',
    <>
      Only where it matters: Form in a word’s label menu, or Word forms (in ⋯ on a phone) to walk
      the words one at a time, asks for its form: a verb’s tense, {ar('الصيغة')} and voice, a noun’s
      kind, number and {ar('الصرف')}. Tap it, or Skip; the next word comes up by itself. Particles
      are passed over.
    </>,
  ],
  RELATE,
  INSPECT,
  READ,
];

/**
 * How the editor works: the steps, the keys and the colour key. On touch (any width) the steps
 * are in taps and what a finger does comes first; the keys move to the end, under "With a
 * keyboard" (mobile §2b.3, phase 5c). On a phone it is a full-height sheet (`ui/Modal`).
 */
export function InfoModal({ onClose, state }: { onClose: () => void; state?: 'enter' | 'exit' }) {
  const touch = useTouch();
  const keys = (heading: string) => (
    <section aria-labelledby="info-keys">
      <h3 id="info-keys" className={styles.caption}>
        {heading}
      </h3>
      <p className={styles.note}>
        A cursor sits on one node of the diagram; it moves like vim. Press <Kbd keep>?</Kbd> any
        time for this list.
      </p>
      <KeyList compact />
    </section>
  );
  return (
    <Modal kicker="Help" title="How Tarkeeb works" onClose={onClose} state={state}>
      <section aria-labelledby="info-steps">
        <h3 id="info-steps" className={styles.caption}>
          Steps
        </h3>
        <ol className={styles.steps}>
          {(touch ? STEPS_TOUCH : STEPS).map(([name, text]) => (
            <li key={name}>
              <b>{name}.</b> {text}
            </li>
          ))}
        </ol>
        <p className={styles.note}>
          Tarkeeb never analyses a sentence for you. It only suggests, and you decide.
        </p>
      </section>

      {touch ? (
        <section aria-labelledby="info-taps">
          <h3 id="info-taps" className={styles.caption}>
            Taps
          </h3>
          <TapList />
        </section>
      ) : (
        keys('Keys')
      )}

      <section aria-labelledby="info-colours">
        <h3 id="info-colours" className={styles.caption}>
          Colours
        </h3>
        <ul className={styles.colours}>
          {CASE_GROUPS.map((g) => (
            <li key={g.id} className={styles.colour}>
              <span
                aria-hidden="true"
                className={g.id === 'follow' ? styles.ring : styles.swatch}
                style={
                  g.id === 'follow'
                    ? undefined
                    : {
                        background: `var(--case-${g.id}-fill)`,
                        borderColor: `var(--case-${g.id}-edge)`,
                      }
                }
              />
              <span lang="ar" className={styles.colourAr}>
                {g.ar}
              </span>
              <span className={styles.colourEn}>{g.en}</span>
            </li>
          ))}
        </ul>
      </section>

      {touch && keys('With a keyboard')}
    </Modal>
  );
}
