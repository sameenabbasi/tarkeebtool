import {
  attributeGroups,
  caseOfPosition,
  type IrabLine,
  type NarrativeLine,
  type Position,
  type SarfLine,
  sarfHeading,
} from '@tarkeeb/core';
import { useMemo } from 'react';
import { Appear } from '../render/appear.tsx';
import { caseStyle } from '../render/caseStyle.ts';
import { Crossfade } from '../ui/Crossfade.tsx';
import { ROW_EXIT, useExitList, useReducedMotion } from '../ui/motion.ts';
import { Tabs } from '../ui/Tabs.tsx';
import styles from './GeneratedText.module.css';
import type { GeneratedTab } from './store.ts';

/**
 * Text projected from the analysis (spec §10.5–10.6): the word-by-word iʿrāb (Arab-world style:
 * a group's role on its head word), the tarkīb narrative (Solving Tarkeeb style: every word, then
 * one sentence per join, bottom-up) and the «الصرف» section (al-Jadwal's: one line per word that
 * records its form; docs/HANDOFF-sarf.md §6). All only render what the learner built.
 */
export function GeneratedText({
  irab,
  narrative,
  sarf,
  tab,
  onTab,
}: {
  irab: IrabLine[];
  narrative: NarrativeLine[];
  sarf: SarfLine[];
  tab: GeneratedTab;
  onTab: (t: GeneratedTab) => void;
}) {
  const exit = useReducedMotion() ? 0 : ROW_EXIT;
  const irabKeyed = useMemo(
    () => keyed(irab, (l) => `${l.nodeId}:${l.label === null ? 's' : 'w'}`),
    [irab],
  );
  const narrativeKeyed = useMemo(
    () => keyed(narrative, (l) => `${l.nodeId}:${l.kind}`),
    [narrative],
  );
  const sarfKeyed = useMemo(() => keyed(sarf, (l) => l.nodeId), [sarf]);
  const irabRows = useExitList(irabKeyed, keyOf, exit);
  const narrativeRows = useExitList(narrativeKeyed, keyOf, exit);
  const sarfRows = useExitList(sarfKeyed, keyOf, exit);
  // The Inspector's section, in the course's pair («الصرف» Sarf), from the registry.
  const section = attributeGroups().find((g) => g.id === 'sarf');
  return (
    // The section rises in with its first line; each new line rises in, a changed line
    // crossfades, a removed one fades and collapses. Nothing animates on page load (§5d 13–14).
    <Appear as="section" cls="m-rise" aria-label="Generated text" className={styles.section}>
      <div className={styles.header}>
        <h2 className={styles.title}>Generated text</h2>
        <Tabs
          label="Generated text"
          className={styles.tabs}
          value={tab}
          onChange={(id) => onTab(id as GeneratedTab)}
          items={[
            { id: 'irab', label: "I'rab", labelAr: 'الإعراب' },
            { id: 'tarkib', label: 'Tarkib', labelAr: 'التركيب' },
            { id: 'sarf', label: 'Sarf', labelAr: sarfHeading() },
          ]}
        />
      </div>
      {tab === 'irab' ? (
        <ol dir="rtl" lang="ar" aria-label="I'rab, word by word" className={styles.list}>
          {irabRows.map(({ item: l, key, exiting }) => (
            <WordRow key={key} line={l} exiting={exiting} />
          ))}
        </ol>
      ) : tab === 'sarf' ? (
        sarfRows.length ? (
          <ol dir="rtl" lang="ar" aria-label="Sarf, word by word" className={styles.list}>
            {sarfRows.map(({ item: l, key, exiting }) => (
              <WordRow key={key} line={l} exiting={exiting} />
            ))}
          </ol>
        ) : (
          <p className={styles.empty}>
            No word has its form recorded yet: add it in the Inspector’s{' '}
            <bdi lang="ar" className={styles.emptyAr}>
              {section?.ar}
            </bdi>{' '}
            {section?.en} section.
          </p>
        )
      ) : (
        <ol aria-label="Tarkib, bottom-up" className={`${styles.list} ${styles.narrative}`}>
          {narrativeRows.map(({ item: l, key, exiting }) => (
            <Appear
              as="li"
              cls="m-line"
              key={key}
              className={`${styles.line} ${l.kind === 'join' || l.kind === 'sentence' ? styles.join : ''} m-xfade`}
              {...(exiting ? { 'data-exit': '', 'aria-hidden': true } : {})}
            >
              <Crossfade text={l.text}>
                <span aria-hidden="true" className={`${styles.dot} ${styles.summaryDot}`} />
                {/* English sentences with Arabic terms: the browser's bidi isolates each term. */}
                <span dir="auto">{l.text}</span>
              </Crossfade>
            </Appear>
          ))}
        </ol>
      )}
    </Appear>
  );
}

/**
 * One Arabic line, the I'rab's and the Sarf's alike: a dot in the colour of the word's case (a
 * ring for a sentence or a note), the word in bold, then what is said of it.
 */
function WordRow({
  line: l,
  exiting,
}: {
  line: { text: string; label: string | null; body: string; position: Position | undefined };
  exiting: boolean;
}) {
  const cs = caseStyle(caseOfPosition(l.position));
  return (
    <Appear
      as="li"
      cls="m-line"
      className={`${styles.line} m-xfade`}
      {...(exiting ? { 'data-exit': '', 'aria-hidden': true } : {})}
    >
      <Crossfade text={l.text}>
        <span
          aria-hidden="true"
          className={`${styles.dot} ${l.label === null ? styles.summaryDot : ''}`}
          style={l.label === null ? undefined : { background: cs.stroke }}
        />
        <span>
          {l.label !== null && (
            <b className={styles.label} style={{ color: cs.text }}>
              {l.label}:
            </b>
          )}{' '}
          {l.body}
        </span>
      </Crossfade>
    </Appear>
  );
}

const keyOf = (l: { key: string }) => l.key;

/** Gives each line a stable key: its base, plus a counter when a base repeats. */
function keyed<T>(lines: T[], base: (l: T) => string): (T & { key: string })[] {
  const seen = new Map<string, number>();
  return lines.map((l) => {
    const b = base(l);
    const n = seen.get(b) ?? 0;
    seen.set(b, n + 1);
    return { ...l, key: n ? `${b}#${n}` : b };
  });
}
