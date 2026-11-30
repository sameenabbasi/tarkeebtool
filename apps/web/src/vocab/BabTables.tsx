import { babLabel, babOf, conjugate, sighaCells } from '@tarkeeb/core';
import { useId, useState } from 'react';
import { useCompact } from '../ui/breakpoints.ts';
import { Tabs } from '../ui/Tabs.tsx';
import styles from './BabTables.module.css';

/**
 * The course's tables, in the order and words of its segmented control (HANDOFF-sarf §8c):
 * Past · Present · Command, each Active · Passive where the slides table the passive. The ids
 * are the registry's paradigms (patterns.yaml); the Command is the positive, literal one.
 */
const TABLES = [
  { id: 'past', label: 'Past', active: 'past_active', passive: 'past_passive' },
  { id: 'present', label: 'Present', active: 'present_active', passive: 'present_passive' },
  { id: 'command', label: 'Command', active: 'amr', passive: undefined },
] as const;
type TableId = (typeof TABLES)[number]['id'];
type Voice = 'active' | 'passive';

/**
 * A verb form's model verb, conjugated as the course tables it (HANDOFF-sarf §8c): "Conjugation
 * of (ن): نَصَرَ يَنْصُرُ", a segmented control for the table and one for the voice, then a row per
 * cell in the course's order ("#3 · They (M3+) · نَصَرُوْا"). Built only on the form's own model
 * verb (core `conjugate`), never on a learner's word; a table or voice the slides do not give is
 * not offered, and a table shows only the cells they do. `marked`: the word's own cell (its
 * recorded ṣīgha, from `cellOf`), drawn in the ṣīgha grid's chosen style. On a phone the table is
 * a list. Used by a verb entry in the bank and, later, the Grammar map's Ṣarf view.
 */
export function BabTables({ bab, marked }: { bab: string; marked?: number }) {
  const id = useId();
  const compact = useCompact();
  const [table, setTable] = useState<TableId>('past');
  const [voice, setVoice] = useState<Voice>('active');
  const b = babOf(bab);
  if (!b) return null;

  const rowsOf = (t: (typeof TABLES)[number], v: Voice) => {
    const paradigm = v === 'passive' ? t.passive : t.active;
    return paradigm ? conjugate(bab, paradigm) : [];
  };
  const tables = TABLES.filter((t) => rowsOf(t, 'active').length > 0);
  const current = tables.find((t) => t.id === table) ?? tables[0];
  if (!current) return null;
  const hasPassive = rowsOf(current, 'passive').length > 0;
  const shownVoice: Voice = hasPassive ? voice : 'active';
  const rows = rowsOf(current, shownVoice);
  const cells = new Map(sighaCells().map((c) => [c.n, c]));
  const name = babLabel(bab, 'course');
  const caption = `${current.label}${hasPassive ? `, ${shownVoice}` : ''}: ${name}`;

  return (
    <section className={styles.tables} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className={styles.title}>
        Conjugation of {name}:{' '}
        <span lang="ar" dir="rtl" className={styles.titleAr}>
          {b.ar}
        </span>
      </h3>
      <div className={styles.controls}>
        {tables.length > 1 && (
          <Tabs
            label={`Table of ${name}`}
            value={current.id}
            onChange={(t) => setTable(t as TableId)}
            items={tables.map((t) => ({ id: t.id, label: t.label }))}
          />
        )}
        {hasPassive && (
          <Tabs
            label={`Voice of ${name}`}
            value={shownVoice}
            onChange={(v) => setVoice(v as Voice)}
            items={[
              { id: 'active', label: 'Active' },
              { id: 'passive', label: 'Passive' },
            ]}
          />
        )}
      </div>
      {compact ? (
        <ol aria-label={caption} className={styles.list}>
          {rows.map((r) => {
            const c = cells.get(r.n);
            return (
              <li
                key={r.n}
                className={styles.item}
                data-marked={r.n === marked || undefined}
                aria-current={r.n === marked || undefined}
              >
                <span className={styles.cell}>
                  #{r.n} · {c?.en}
                  {r.n === marked && <span className="visually-hidden"> (this word)</span>}
                </span>
                <span lang="ar" dir="rtl" className={styles.form}>
                  {r.form}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <table className={styles.table}>
          <caption className="visually-hidden">{caption}</caption>
          <thead className="visually-hidden">
            <tr>
              <th scope="col">Number</th>
              <th scope="col">Person</th>
              <th scope="col">Form</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.n}
                data-marked={r.n === marked || undefined}
                aria-current={r.n === marked || undefined}
              >
                <td className={styles.n}>#{r.n}</td>
                <td className={styles.cell}>
                  {cells.get(r.n)?.en}
                  {r.n === marked && <span className="visually-hidden"> (this word)</span>}
                </td>
                <td lang="ar" dir="rtl" className={styles.form}>
                  {r.form}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
