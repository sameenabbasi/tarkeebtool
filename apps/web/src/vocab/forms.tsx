import {
  type AttrMap,
  abwab,
  type Bank,
  babLabel,
  factName,
  factNameAr,
  factOptions,
  type IsmEntry,
  type ParticleEntry,
  type VerbEntry,
  wordFactFields,
} from '@tarkeeb/core';
import { type ReactNode, useId } from 'react';
import { Icon } from '../ui/Icon.tsx';
import styles from './forms.module.css';

type Layout = 'card' | 'panel';
const formClass = (layout: Layout) => `${styles.form} ${layout === 'panel' ? styles.panel : ''}`;

function Label({
  htmlFor,
  children,
  ar,
  quiet,
}: {
  htmlFor?: string;
  children: ReactNode;
  ar?: string;
  quiet?: boolean;
}) {
  const body = (
    <>
      {children}
      {ar && (
        <>
          {' '}
          <span lang="ar" className={styles.labelAr}>
            {ar}
          </span>
        </>
      )}
    </>
  );
  const cls = `${styles.label} ${quiet ? styles.labelQuiet : ''}`;
  return htmlFor ? (
    <label htmlFor={htmlFor} className={cls}>
      {body}
    </label>
  ) : (
    <span className={cls}>{body}</span>
  );
}

function TextField(props: {
  label: string;
  ar?: string;
  value: string;
  onChange: (v: string) => void;
  arabic?: boolean;
  large?: boolean;
  help?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <Label htmlFor={id} ar={props.ar}>
        {props.label}
      </Label>
      {props.help && <p className={styles.help}>{props.help}</p>}
      <input
        id={id}
        type="text"
        lang={props.arabic ? 'ar' : undefined}
        dir={props.arabic ? 'rtl' : undefined}
        className={`${styles.input} ${props.large ? styles.inputLarge : ''}`}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}

/** A list of Arabic words (plurals, masdars): one input each, remove, add another. */
function WordList(props: {
  label: string;
  ar: string;
  values: string[];
  onChange: (v: string[]) => void;
  addLabel: (count: number) => string;
  quiet?: boolean;
  /** The first input sits beside a dashed "+" square instead of an add row (Notes frame). */
  compact?: boolean;
}) {
  const id = useId();
  const set = (i: number, v: string) =>
    props.onChange(props.values.map((x, j) => (j === i ? v : x)));
  const remove = (i: number) => props.onChange(props.values.filter((_, j) => j !== i));
  const add = () => props.onChange([...props.values, '']);
  const values = props.compact && props.values.length === 0 ? [''] : props.values;
  return (
    <div className={styles.field}>
      <Label htmlFor={`${id}-0`} ar={props.ar} quiet={props.quiet}>
        {props.label}
      </Label>
      {values.map((v, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: list items are positional.
        <div key={i} className={styles.row}>
          <input
            id={`${id}-${i}`}
            type="text"
            lang="ar"
            dir="rtl"
            className={styles.input}
            value={v}
            onChange={(e) =>
              props.compact && props.values.length === 0
                ? props.onChange([e.target.value])
                : set(i, e.target.value)
            }
          />
          {props.compact && i === values.length - 1 ? (
            <button
              type="button"
              className={`${styles.square} ${styles.dashed}`}
              aria-label={props.addLabel(values.length)}
              onClick={add}
            >
              <Icon name="plus" />
            </button>
          ) : (
            <button
              type="button"
              className={styles.square}
              aria-label={`Remove ${props.label.toLowerCase()} ${v}`}
              onClick={() => remove(i)}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
      ))}
      {!props.compact && (
        <button type="button" className={styles.addRow} onClick={add}>
          <Icon name="plus" />
          {props.addLabel(props.values.length)}
        </button>
      )}
    </div>
  );
}

const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth'];

/** Root letters: one box each, three to `max` (four for a verb, five for a noun: attr/root). */
function RootField({
  value,
  onChange,
  max,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  max: 4 | 5;
}) {
  const boxes = value.length >= 3 ? value : [...value, ...Array(3 - value.length).fill('')];
  const set = (i: number, v: string) => {
    const next = boxes.map((x, j) => (j === i ? v.trim().slice(-1) : x));
    onChange(next.every((x) => !x) ? [] : next);
  };
  return (
    <fieldset className={styles.field}>
      <legend className={styles.label}>
        Root{' '}
        <span lang="ar" className={styles.labelAr}>
          الجذر
        </span>
      </legend>
      <div dir="rtl" className={styles.row}>
        {boxes.map((l, i) => (
          <input
            // biome-ignore lint/suspicious/noArrayIndexKey: root letters are positional.
            key={i}
            type="text"
            lang="ar"
            aria-label={`Root letter ${i + 1}`}
            className={styles.letter}
            value={l}
            onChange={(e) => set(i, e.target.value)}
          />
        ))}
        {boxes.length < max && (
          <button
            type="button"
            className={`${styles.square} ${styles.dashed}`}
            aria-label={`Add a ${NTH[boxes.length + 1]} root letter`}
            onClick={() => onChange([...boxes, ''])}
          >
            <Icon name="plus" />
          </button>
        )}
      </div>
    </fieldset>
  );
}

function NoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <Label htmlFor={id}>Note</Label>
      <textarea
        id={id}
        rows={3}
        className={styles.textarea}
        placeholder="Anything else to remember about this word"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** An entry's facts map (the same in every bank). */
type Facts = NonNullable<IsmEntry['facts']>;

/** A facts map with one fact set, or cleared (no key: "Not set"). */
function withFact(facts: Facts | undefined, attr: string, value: string | undefined): Facts {
  const next = { ...facts };
  if (value) next[attr] = value;
  else delete next[attr];
  return next;
}

/**
 * The Word facts group (HANDOFF-sarf §8a): the facts a word of the bank takes, from the registry
 * (`wordFactFields`). A closed list is a native select of the course's pairs, its headings as
 * groups; an open one (the pattern) a text field. Nothing pre-filled; every fact optional.
 */
export function FactFields({
  bank,
  value,
  onChange,
}: {
  bank: Bank;
  value: Facts | undefined;
  onChange: (facts: Facts) => void;
}) {
  const id = useId();
  const fields = wordFactFields(bank);
  if (fields.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby={`${id}-facts`}>
      <h3 id={`${id}-facts`} className={styles.heading}>
        Word facts
      </h3>
      <div className={styles.grid}>
        {fields.map((a) => {
          const current = value?.[a.id];
          const text = typeof current === 'string' ? current : '';
          if (a.open)
            return (
              <TextField
                key={a.id}
                label={capital(factName(a.id))}
                ar={factNameAr(a.id)}
                arabic
                value={text}
                onChange={(v) => onChange(withFact(value, a.id, v))}
              />
            );
          return (
            <div key={a.id} className={styles.field}>
              <Label htmlFor={`${id}-${a.id}`} ar={factNameAr(a.id)}>
                {capital(factName(a.id))}
              </Label>
              <select
                id={`${id}-${a.id}`}
                className={`${styles.input} ${styles.select}`}
                value={text}
                onChange={(e) => onChange(withFact(value, a.id, e.target.value || undefined))}
              >
                <option value="">Not set</option>
                {factOptions(bank, a).map((o) =>
                  'options' in o ? (
                    <optgroup key={o.label} label={o.label}>
                      {o.options.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ),
                )}
              </select>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * The verb form (bāb) picker (HANDOFF-sarf §8b): one radio group of chips, the six simple forms
 * in the course's order, each its letter over its model verb ("(ن)" over «نَصَرَ يَنْصُرُ»), the
 * enhanced forms II–X over their patterns, and Not set, the default. Native radios: the arrows
 * move within the group, and choosing is the browser's own.
 */
export function BabPicker({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (bab: string | undefined) => void;
}) {
  const name = useId();
  const all = abwab();
  const chip = (id: string | undefined, top: string, ar?: string) => (
    <label key={id ?? 'none'} className={`${styles.babChip} m-state`}>
      <input
        type="radio"
        name={name}
        className="visually-hidden"
        checked={value === id}
        onChange={() => onChange(id)}
      />
      <span dir="ltr" className={styles.babTop}>
        {top}
      </span>
      {ar && (
        <span lang="ar" dir="rtl" className={styles.babAr}>
          {ar}
        </span>
      )}
    </label>
  );
  return (
    <div role="radiogroup" aria-labelledby={`${name}-label`} className={styles.babPicker}>
      <span id={`${name}-label`} className={styles.label}>
        Verb form{' '}
        <span lang="ar" className={styles.labelAr}>
          {factNameAr('attr/verb_form')}
        </span>
      </span>
      <div className={styles.babRow}>{chip(undefined, 'Not set')}</div>
      <div className={styles.babGroup}>
        <span className={styles.babGroupLabel}>Simple</span>
        <div dir="rtl" className={styles.babChips}>
          {all.filter((b) => b.letter).map((b) => chip(b.id, babLabel(b.id, 'course'), b.ar))}
        </div>
      </div>
      <div className={styles.babGroup}>
        <span className={styles.babGroupLabel}>Enhanced</span>
        <div dir="rtl" className={styles.babChips}>
          {all.filter((b) => !b.letter).map((b) => chip(b.id, babLabel(b.id, 'course'), b.ar))}
        </div>
      </div>
    </div>
  );
}

export function IsmForm({
  value,
  onChange,
  layout = 'card',
  showSingular = true,
}: {
  value: IsmEntry;
  onChange: (v: IsmEntry) => void;
  layout?: Layout;
  showSingular?: boolean;
}) {
  const set = <K extends keyof IsmEntry>(k: K, v: IsmEntry[K]) => onChange({ ...value, [k]: v });
  return (
    <div className={formClass(layout)}>
      {showSingular && (
        <section className={styles.section}>
          {layout === 'card' && <h3 className={styles.heading}>Forms of the ism</h3>}
          <div className={styles.grid}>
            <TextField
              label="Singular"
              ar="المفرد"
              arabic
              value={value.singular}
              onChange={(v) => set('singular', v)}
            />
          </div>
        </section>
      )}
      <fieldset className={styles.field} style={{ gap: 'var(--space-md)' }}>
        <legend className={styles.label}>
          Plural{' '}
          <span lang="ar" className={styles.labelAr}>
            الجمع
          </span>
        </legend>
        <p className={styles.help}>Add a sound plural, a broken plural, or both.</p>
        <div
          className={layout === 'card' ? styles.grid : styles.form}
          style={{ gap: 'var(--space-md)' }}
        >
          <WordList
            label="Sound"
            ar="جمع سالم"
            quiet
            values={value.soundPlurals}
            onChange={(v) => set('soundPlurals', v)}
            addLabel={(n) => (n ? 'Add another sound plural' : 'Add sound plural')}
          />
          <WordList
            label="Broken"
            ar="جمع تكسير"
            quiet
            values={value.brokenPlurals}
            onChange={(v) => set('brokenPlurals', v)}
            addLabel={(n) => (n ? 'Add another broken plural' : 'Add broken plural')}
          />
        </div>
      </fieldset>
      <section className={styles.section}>
        {layout === 'card' && <h3 className={styles.heading}>Root and meaning</h3>}
        <div className={styles.grid}>
          {layout === 'card' && (
            <RootField max={5} value={value.root} onChange={(v) => set('root', v)} />
          )}
          <TextField label="English" value={value.english} onChange={(v) => set('english', v)} />
          {layout === 'panel' && (
            <RootField max={5} value={value.root} onChange={(v) => set('root', v)} />
          )}
        </div>
      </section>
      <FactFields bank="ism" value={value.facts} onChange={(f) => set('facts', f)} />
      {layout === 'card' && <NoteField value={value.note ?? ''} onChange={(v) => set('note', v)} />}
    </div>
  );
}

/** A verb entry's form (bāb), when one is recorded. */
export const verbForm = (v: VerbEntry): string | undefined => {
  const f = v.facts?.['attr/verb_form'];
  return typeof f === 'string' ? f : undefined;
};

export function VerbForm({
  value,
  onChange,
  layout = 'card',
}: {
  value: VerbEntry;
  onChange: (v: VerbEntry) => void;
  layout?: Layout;
}) {
  const set = (patch: Partial<VerbEntry>) => onChange({ ...value, ...patch });

  return (
    <div className={formClass(layout)}>
      <section className={styles.section}>
        <h3 className={styles.heading}>Forms of the verb</h3>
        <div className={styles.grid}>
          <TextField
            label="Past"
            ar="الماضي"
            arabic
            value={value.past}
            onChange={(v) => set({ past: v })}
          />
          <TextField
            label="Present / future"
            ar="المضارع"
            arabic
            value={value.present}
            onChange={(v) => set({ present: v })}
          />
          <WordList
            label="Source noun"
            ar="المصدر"
            compact
            values={value.masdars}
            onChange={(v) => set({ masdars: v })}
            addLabel={() => 'Add another source noun'}
          />
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Root and meaning</h3>
        <div className={styles.grid}>
          <RootField max={4} value={value.root} onChange={(v) => set({ root: v })} />
          <TextField label="English" value={value.english} onChange={(v) => set({ english: v })} />
        </div>
      </section>

      <section className={styles.section}>
        <BabPicker
          value={verbForm(value)}
          onChange={(bab) => set({ facts: withFact(value.facts, 'attr/verb_form', bab) })}
        />
      </section>

      <FactFields bank="fil" value={value.facts} onChange={(f) => set({ facts: f })} />

      <NoteField value={value.note ?? ''} onChange={(v) => set({ note: v })} />
    </div>
  );
}

export function ParticleForm({
  value,
  onChange,
  layout = 'card',
}: {
  value: ParticleEntry;
  onChange: (v: ParticleEntry) => void;
  layout?: Layout;
}) {
  const set = <K extends keyof ParticleEntry>(k: K, v: ParticleEntry[K]) =>
    onChange({ ...value, [k]: v });
  return (
    <div className={formClass(layout)}>
      <TextField
        label="Particle"
        ar="الحرف"
        arabic
        large
        value={value.particle}
        onChange={(v) => set('particle', v)}
        help={
          <>
            A whole word, or a single letter such as{' '}
            <span lang="ar" className={styles.inlineAr}>
              بِ
            </span>{' '}
            or{' '}
            <span lang="ar" className={styles.inlineAr}>
              وَ
            </span>
          </>
        }
      />
      <TextField label="Meaning" value={value.meaning} onChange={(v) => set('meaning', v)} />
      <FactFields bank="harf" value={value.facts} onChange={(f) => set('facts', f)} />
      {layout === 'card' && <NoteField value={value.note ?? ''} onChange={(v) => set('note', v)} />}
    </div>
  );
}

/** Drop empty list items, and facts left empty, before saving. */
export function cleanEntry<T extends object>(entry: T): T {
  const out = { ...entry } as Record<string, unknown>;
  for (const [k, v] of Object.entries(out)) {
    if (Array.isArray(v))
      out[k] = v.map((x) => (typeof x === 'string' ? x.trim() : x)).filter(Boolean);
    if (k === 'note' && typeof v === 'string' && !v.trim()) delete out[k];
    if (k === 'facts' && v && typeof v === 'object')
      out[k] = Object.fromEntries(
        Object.entries(v as AttrMap).flatMap(([attr, x]) => {
          const kept = typeof x === 'string' ? x.trim() : x;
          return kept === undefined || kept === '' ? [] : [[attr, kept]];
        }),
      );
  }
  return out as T;
}
