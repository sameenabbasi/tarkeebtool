import {
  type Attribute,
  type AttrMap,
  absentCells,
  cellOf,
  courseLabel,
  type Node,
  newId,
  type SighaCell,
  sighaCellOps,
  sighaCells,
  type View,
} from '@tarkeeb/core';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useSettings } from '../../app/settings.ts';
import { AppearProvider, useAppear } from '../../render/appear.tsx';
import { Button } from '../../ui/Button.tsx';
import { Icon } from '../../ui/Icon.tsx';
import { DUR, staggerIndex, useExitList, usePresence, useReducedMotion } from '../../ui/motion.ts';
import { currentView, useDoc } from '../store.ts';
import styles from './Sections.module.css';
import { partialNote, SighaGrid } from './SighaGrid.tsx';
import {
  attrOp,
  type Field,
  groupTitle,
  initialOpen,
  optionsFor,
  pairLabel,
  replacedNote,
  type SectionModel,
  type SignUse,
  sectionsFor,
  signUse,
  storeOpen,
  valueLabel,
} from './sections.ts';

type Part = Extract<Node, { kind: 'leaf' | 'implicit' }>;

/**
 * The part's facts in the registry's three sections, «الإعراب» «الصرف» «المعجم»
 * (docs/HANDOFF-sarf.md §4): each a disclosure listing only the fields its class takes. Mount it
 * keyed by the part, so another word starts from its own sections without replaying entrances.
 */
export function PartSections({
  view,
  node,
  compact,
}: {
  view: View;
  node: Part;
  /** The phone's sheet: one column, the grid at its compact size. */
  compact?: boolean;
}) {
  const suggest = useSettings((s) => s.suggestions);
  const sections = sectionsFor(view, node);
  const use = suggest ? signUse(view, node) : undefined;
  return (
    <div className={`${styles.sections} ${compact ? styles.compact : ''}`}>
      {sections.map((s) => (
        <SectionBlock key={s.group.id} model={s}>
          <FieldList
            fields={s.fields}
            render={(f) => (
              <FieldView
                field={f}
                node={node}
                compact={compact}
                after={f.attr.id === 'attr/irab_sign' && use ? <Suggestion use={use} /> : null}
              />
            )}
          />
          {!s.fields.length && !s.stale.length && (
            <p className={styles.note}>Nothing to record here for this class.</p>
          )}
          {s.stale.length > 0 && <StaleList node={node} attrs={s.stale} />}
        </SectionBlock>
      ))}
    </div>
  );
}

/** A section: its title opens and shuts it (S8, `.m-collapse`), remembered per section. */
function SectionBlock({ model, children }: { model: SectionModel; children: ReactNode }) {
  const [open, setOpen] = useState(() => initialOpen(model));
  // Nothing animates as the Inspector shows a word; only the learner's open or shut does.
  const [moved, setMoved] = useState(false);
  const reduced = useReducedMotion();
  const { mounted, state } = usePresence(open, reduced ? 0 : DUR.fast + DUR.normal);
  const [grown, setGrown] = useState(open);
  useEffect(() => {
    if (!mounted) {
      setGrown(false);
      return;
    }
    if (grown) return;
    const r = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(r);
  }, [mounted, grown]);
  const bodyId = useId();
  const g = model.group;
  return (
    <div className={styles.block} data-section={g.id}>
      <h4 className={styles.head}>
        <button
          type="button"
          className={`${styles.toggle} m-state`}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => {
            setMoved(true);
            setOpen(!open);
            storeOpen(g.id, !open);
          }}
        >
          <span className={styles.title}>
            <span lang="ar" className={styles.titleAr}>
              {g.ar}
            </span>
            {g.en && <span className={styles.titleEn}> · {g.en}</span>}
          </span>
          <Icon name="chevronDown" className={styles.chevron} />
        </button>
      </h4>
      {mounted && (
        <section
          id={bodyId}
          aria-label={groupTitle(g)}
          className={`${styles.collapse} ${moved ? 'm-collapse' : ''}`}
          data-state={state}
          style={{ gridTemplateRows: state === 'enter' && grown ? '1fr' : '0fr' }}
          inert={state === 'exit'}
        >
          <div className={styles.inner}>
            <div className={styles.body} data-collapse-content={moved ? '' : undefined}>
              {children}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * The fields, in a grid. When the class changes, fields that arrive rise in (S9, `.m-rise`,
 * staggered, at most 4 steps) and fields that go fade out (`.m-fade-out`).
 */
function FieldList({ fields, render }: { fields: Field[]; render: (f: Field) => ReactNode }) {
  const reduced = useReducedMotion();
  const rows = useExitList(fields, (f) => f.attr.id, reduced ? 0 : DUR.fast);
  const seen = useRef(new Set(fields.map((f) => f.attr.id)));
  const fresh = fields.map((f) => f.attr.id).filter((id) => !seen.current.has(id));
  useEffect(() => {
    seen.current = new Set(fields.map((f) => f.attr.id));
  });
  if (!rows.length) return null;
  // Its own provider: the fields there as the section opens (or the word shows) don't rise; only
  // those a change of class brings do.
  return (
    <AppearProvider>
      <div className={styles.fields}>
        {rows.map(({ item, key, exiting }) => (
          <FieldSlot
            key={key}
            exiting={exiting}
            index={fresh.indexOf(key)}
            wide={item.kind === 'sigha'}
          >
            {render(item)}
          </FieldSlot>
        ))}
      </div>
    </AppearProvider>
  );
}

function FieldSlot({
  exiting,
  index,
  wide,
  children,
}: {
  exiting: boolean;
  index: number;
  wide: boolean;
  children: ReactNode;
}) {
  const enter = useAppear('m-rise m-stagger');
  return (
    <div
      className={[styles.slot, wide && styles.wide, exiting ? 'm-fade-out' : enter]
        .filter(Boolean)
        .join(' ')}
      style={index >= 0 ? staggerIndex(index) : undefined}
      inert={exiting}
    >
      {children}
    </div>
  );
}

/** The field's caption: the course's Arabic name (Amiri), then its English. */
function FieldLabel({ attr, id }: { attr: Attribute; id?: string }) {
  return (
    <span className={styles.label} id={id}>
      <span lang="ar" className={styles.labelAr}>
        {courseLabel(attr)}
      </span>
      {attr.en && <span className={styles.labelEn}> · {attr.en}</span>}
    </span>
  );
}

function FieldView({
  field,
  node,
  compact,
  after,
}: {
  field: Field;
  node: Part;
  compact?: boolean;
  after?: ReactNode;
}) {
  const attrs = node.attrs as AttrMap | undefined;
  const value = attrs?.[field.attr.id];
  switch (field.kind) {
    case 'select':
      return (
        <>
          <AttrSelect
            node={node}
            attr={field.attr}
            value={typeof value === 'string' ? value : undefined}
          />
          {after}
        </>
      );
    case 'text':
      return (
        <AttrText
          node={node}
          attr={field.attr}
          value={typeof value === 'string' ? value : Array.isArray(value) ? value.join(' ') : ''}
        />
      );
    case 'root':
      return (
        <RootLetters
          node={node}
          attr={field.attr}
          value={Array.isArray(value) ? value : value ? [...value] : []}
        />
      );
    case 'sigha':
      return <SighaField node={node} attr={field.attr} compact={compact} />;
    case 'deprecated':
      return <Recorded node={node} attr={field.attr} note={replacedNote(field.attr)} />;
  }
}

/** A closed list: the OS's own picker (on a phone too), its options the course's pairs. */
function AttrSelect({ node, attr, value }: { node: Part; attr: Attribute; value?: string }) {
  const apply = useDoc((s) => s.apply);
  const items = optionsFor(attr, node.wordClass);
  const listed = items.some((it) =>
    'group' in it ? it.options.some((o) => o.value === value) : it.value === value,
  );
  return (
    <label className={styles.field}>
      <FieldLabel attr={attr} />
      <select
        lang="ar"
        className={styles.select}
        value={value ?? ''}
        onChange={(e) => apply(attrOp(node.id, attr.id, e.target.value))}
      >
        <option value="">—</option>
        {value && !listed && <option value={value}>{valueLabel(attr, value)}</option>}
        {items.map((it) =>
          'group' in it ? (
            <optgroup key={it.group} label={it.group}>
              {it.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ) : (
            <option key={it.value} value={it.value}>
              {it.label}
            </option>
          ),
        )}
      </select>
    </label>
  );
}

/** An open fact without values (lemma, wazn …): commits on Enter or on leaving the field. */
function AttrText({ node, attr, value }: { node: Part; attr: Attribute; value: string }) {
  const apply = useDoc((s) => s.apply);
  const [text, setText] = useState(value);
  // Undo, redo: the field shows what is recorded.
  useEffect(() => setText(value), [value]);
  const commit = () => {
    const t = text.trim();
    if (t !== value) apply(attrOp(node.id, attr.id, t));
  };
  return (
    <label className={styles.field}>
      <FieldLabel attr={attr} />
      <input
        className={styles.input}
        lang="ar"
        dir="rtl"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          }
        }}
      />
    </label>
  );
}

const MIN_LETTERS = 3;
const MAX_LETTERS = 5;
const padLetters = (v: string[]) =>
  v.length >= MIN_LETTERS ? v : [...v, ...Array<string>(MIN_LETTERS - v.length).fill('')];

/**
 * The root, one box a letter (three to five: Shāfiya p. 6, the registry's note), right to left.
 * A letter goes on to the next box; the root is recorded once focus leaves the boxes, or on Enter.
 */
function RootLetters({ node, attr, value }: { node: Part; attr: Attribute; value: string[] }) {
  const apply = useDoc((s) => s.apply);
  const [letters, setLetters] = useState(() => padLetters(value));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const key = value.join('|');
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the recorded letters.
  useEffect(() => setLetters(padLetters(value)), [key]);
  const commit = () => {
    const next = [...letters];
    while (next.length && !next.at(-1)) next.pop();
    if (next.join('|') !== key) apply(attrOp(node.id, attr.id, next));
  };
  const nameId = useId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be a flex row in every engine; the group is named by its caption.
    <div
      role="group"
      aria-labelledby={nameId}
      className={styles.field}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) commit();
      }}
    >
      <FieldLabel attr={attr} id={nameId} />
      <div dir="rtl" className={styles.letters}>
        {letters.map((l, i) => (
          <input
            // biome-ignore lint/suspicious/noArrayIndexKey: root letters are positional.
            key={i}
            ref={(el) => {
              boxes.current[i] = el;
            }}
            lang="ar"
            aria-label={`Root letter ${i + 1}`}
            className={styles.letter}
            value={l}
            onChange={(e) => {
              const ch = [...e.target.value.trim()].at(-1) ?? '';
              setLetters(letters.map((x, j) => (j === i ? ch : x)));
              if (ch) boxes.current[i + 1]?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              }
            }}
          />
        ))}
        {letters.length < MAX_LETTERS && (
          <button
            type="button"
            className={`${styles.letter} ${styles.addLetter} m-state m-press`}
            aria-label="Add a root letter"
            onClick={() => {
              setLetters([...letters, '']);
              requestAnimationFrame(() => boxes.current[letters.length]?.focus());
            }}
          >
            <Icon name="plus" />
          </button>
        )}
      </div>
    </div>
  );
}

/** The fourteen cells (§3), writing person, gender and number as one undo step. */
function SighaField({ node, attr, compact }: { node: Part; attr: Attribute; compact?: boolean }) {
  const apply = useDoc((s) => s.apply);
  const attrs = node.attrs as AttrMap | undefined;
  const nameId = useId();
  // A verb's ṣīgha brings its pronoun as an implied word (core `sighaCellOps`), one undo step.
  const pickCell = (cell: SighaCell | null | undefined) => {
    const v = currentView();
    if (v && cell !== undefined) apply(sighaCellOps(v, node.id, cell, newId));
  };
  return (
    <div className={styles.field}>
      <FieldLabel attr={attr} id={nameId} />
      <SighaGrid
        value={cellOf(attrs)?.n}
        disabled={absentCells(node.wordClass)}
        label={pairLabel(attr)}
        compact={compact}
        note={partialNote(attrs)}
        onPick={(n) => pickCell(sighaCells().find((c) => c.n === n))}
        onClear={() => pickCell(null)}
      />
    </div>
  );
}

/** A recorded fact shown read-only, with Clear: a deprecated field, or one not for this class. */
function Recorded({ node, attr, note }: { node: Part; attr: Attribute; note?: string }) {
  const apply = useDoc((s) => s.apply);
  const value = (node.attrs as AttrMap | undefined)?.[attr.id];
  return (
    <div className={styles.field}>
      <FieldLabel attr={attr} />
      <div className={styles.recorded}>
        <span lang="ar" className={styles.value}>
          {valueLabel(attr, value)}
        </span>
        <Button
          variant="secondary"
          aria-label={`Clear ${pairLabel(attr)}`}
          onClick={() => apply(attrOp(node.id, attr.id))}
        >
          Clear
        </Button>
      </div>
      {note && <p className={styles.note}>{note}</p>}
    </div>
  );
}

/** Facts recorded on the part that its class does not take (`staleAttrs`), at the section's end. */
function StaleList({ node, attrs }: { node: Part; attrs: Attribute[] }) {
  const captionId = useId();
  return (
    <div className={styles.stale}>
      <p id={captionId} className={styles.caption}>
        Not for this class
      </p>
      <ul aria-labelledby={captionId} className={styles.list}>
        {attrs.map((a) => (
          <li key={a.id}>
            <Recorded node={node} attr={a} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Suggested: … · Use" beside the sign (only with Suggestions on; never applied by itself). */
function Suggestion({ use }: { use: SignUse }) {
  const apply = useDoc((s) => s.apply);
  return (
    <div className={styles.suggestion}>
      <span>
        Suggested: <span lang="ar">{use.sign}</span>
        {use.decl && (
          <>
            {' '}
            (<span lang="ar">{use.decl}</span>)
          </>
        )}
      </span>
      <Button variant="secondary" onClick={() => apply(use.op)}>
        Use
      </Button>
    </div>
  );
}
