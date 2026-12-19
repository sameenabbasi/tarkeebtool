import {
  type Advisory,
  addAlternativeOps,
  addSlotsOps,
  advisories,
  attributeOf,
  classAncestry,
  clauseFunctionOf,
  complexityOf,
  constructionLabel,
  constructionOf,
  facetOf,
  findValue,
  type Id,
  labelOf,
  moveOp,
  moveTargets,
  type Node,
  newId,
  orderSuggestion,
  type Position,
  partOf,
  positionOf,
  qualifierOf,
  registry,
  relationTypeOf,
  roleOf,
  rootClass,
  setClassOp,
  slotsOf,
  stillOffered,
  surfaceText,
  TARKIB,
  termLabel,
  type Value,
  type View,
} from '@tarkeeb/core';
import { type ReactNode, type Ref, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../app/api.ts';
import { useSettings } from '../app/settings.ts';
import studio from '../styles/instruments.module.css';
import { Button } from '../ui/Button.tsx';
import { giveBack, panelEscape, useOpener } from '../ui/focus.ts';
import { Icon } from '../ui/Icon.tsx';
import { Sheet, SheetHead, SheetScroll, sheetPanel } from '../ui/Sheet.tsx';
import { Switch } from '../ui/Switch.tsx';
import styles from './Inspector.module.css';
import { dispatch } from './label/runtime.ts';
import { PartSections } from './sarf/Sections.tsx';
import { useDoc, useUi } from './store.ts';
import { focusHome } from './vimRuntime.ts';

const GROUP_ATTRS = ['attr/definiteness', 'attr/kawn', 'attr/taalluq_kind'];
const USER_FACETS = ['facet/structure', 'facet/modality', 'facet/polarity', 'facet/kalam'];
const POSITIONS: Position[] = ['rafa', 'nasb', 'jarr', 'jazm', 'none'];

/** A facet's or attribute's values, flattened with their depth (for nested lists). */
function flatValues(values: Value[] | undefined, depth = 0): { v: Value; depth: number }[] {
  return (values ?? []).flatMap((v) => [{ v, depth }, ...flatValues(v.children, depth + 1)]);
}

/** On a phone the inspector is a full-height modal sheet (docs/HANDOFF-mobile.md §2b.1). */
export interface CardSheet {
  /** Presence: up, or playing its exit. */
  state: 'enter' | 'exit';
  /** On its side: docked beside the rail. */
  side: boolean;
}

/**
 * The inspector (spec §13.3, left rail; here a card under the sentence like Notes): everything
 * about the selected part or group that the diagram has no room for. Every list comes from the
 * registry; every change is a spec op. On a phone (`sheet`) it is a full-height modal sheet in one
 * column instead (mobile §2b.1, frame MobInspector).
 */
export function Inspector({
  view,
  id,
  sheet,
  section,
  active = true,
}: {
  view: View;
  id: Id;
  sheet?: CardSheet;
  section?: 'alternatives' | null;
  active?: boolean;
}) {
  const node = view.doc.nodes[id];
  // Esc or × closes it and focus goes back to what opened it (the toolbar button, or the cursor
  // for `i`). With focus inside, the editor's single keys don't fire (data-own-keys).
  const opener = useOpener();
  const root = useRef<HTMLElement>(null);
  const showAlternatives = section === 'alternatives';
  const close = () => {
    useUi.getState().toggleInspector(false);
    giveBack(opener, focusHome);
  };
  if (!node || node.kind === 'choice') return null;
  const text = surfaceText(view, node);
  const kind =
    node.kind === 'composition' ? 'Group' : node.kind === 'implicit' ? 'Implicit word' : 'Part';
  const alternatives = (
    <AlternativeFields
      key={`alternatives:${id}`}
      view={view}
      id={id}
      spotlight={showAlternatives && active}
    />
  );
  const fields = (
    <div className={styles.grid}>
      {showAlternatives && alternatives}
      {node.kind === 'composition' ? (
        <GroupFields view={view} node={node} />
      ) : (
        <PartFields view={view} node={node} compact={!!sheet} />
      )}
      {node.kind === 'composition' && node.construction && <SlotFields view={view} id={id} />}
      <EdgeFields view={view} id={id} />
      <MoveField view={view} id={id} />
      <NoteFields key={id} id={id} />
      <RelationFields view={view} id={id} />
      {!showAlternatives && alternatives}
      <AdvisoryFields view={view} id={id} />
    </div>
  );
  if (sheet) {
    // Esc in a field leaves it, then closes (panelEscape, before the sheet's own Esc); ×, a drag
    // down, Back and the scrim close it too. Focus goes back to the opener either way.
    return (
      <Sheet
        modal
        full
        side={sheet.side}
        state={sheet.state}
        className={studio.instruments}
        label={`Inspector for ${text}`}
        onDismiss={close}
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: Esc in a field leaves it, then closes the card (panelEscape); the sheet around it is the dialog. */}
        <section
          ref={root}
          className={`${sheetPanel} ${styles.sheet}`}
          tabIndex={-1}
          data-own-keys=""
          onKeyDown={(e) => panelEscape(e, root.current, close)}
        >
          <SheetHead
            kicker={`Inspector · ${kind}`}
            title={text}
            closeLabel="Close the inspector"
            onClose={close}
          />
          <SheetScroll>{fields}</SheetScroll>
        </section>
      </Sheet>
    );
  }
  return (
    <section
      ref={root}
      aria-label={`Inspector for ${text}`}
      className={styles.card}
      tabIndex={-1}
      data-own-keys=""
      onKeyDown={(e) => panelEscape(e, root.current, close)}
    >
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <span className={styles.caption}>{kind}</span>
          <h2 lang="ar" className={styles.title}>
            {text}
          </h2>
        </div>
        <Button
          iconOnly
          aria-label="Close the inspector"
          icon={<Icon name="close" />}
          onClick={close}
        />
      </div>
      {fields}
    </section>
  );
}

function Section({
  title,
  wide,
  titleRef,
  children,
}: {
  title: string;
  /** Across the card's columns (the part's own facts and their sections). */
  wide?: boolean;
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}) {
  return (
    <section className={`${styles.section} ${wide ? styles.wide : ''}`}>
      <h3 className={styles.sectionTitle} ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
  empty = '—',
}: {
  label: string;
  value: string;
  options: { value: string; label: string; depth?: number }[];
  onChange: (v: string) => void;
  empty?: string;
}) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      <select
        lang="ar"
        className={styles.select}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{empty}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {`${'  '.repeat(o.depth ?? 0)}${o.label}`}
          </option>
        ))}
      </select>
    </label>
  );
}

function PartFields({
  view,
  node,
  compact,
}: {
  view: View;
  node: Extract<Node, { kind: 'leaf' | 'implicit' }>;
  compact?: boolean;
}) {
  const apply = useDoc((s) => s.apply);
  const root = rootClass(node.wordClass);
  // Classes under the part's type (all classes when it has none yet), indented by depth.
  const classes = registry.classes
    .filter((c) => !root || classAncestry(c.id).at(-1) === `class/${root}`)
    .map((c) => ({ value: c.id, label: c.ar, depth: classAncestry(c.id).length - 1 }));
  return (
    <Section title="Word" wide>
      <div className={styles.columns}>
        <Select
          label="Class"
          value={node.wordClass ?? ''}
          options={classes}
          empty="Not classified"
          onChange={(v) => apply(setClassOp(node.id, v || undefined))}
        />
        {node.kind === 'leaf' && (
          <RestoredField
            key={node.segmentId}
            segmentId={node.segmentId}
            value={view.doc.segments[node.segmentId]?.restored ?? ''}
          />
        )}
      </div>
      {node.kind === 'implicit' && (
        <p className={styles.note} lang="ar">
          {[
            attributeOf('attr/implicit_kind')?.values?.find((v) => v.id === node.implicitKind)?.ar,
            node.text,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {/* The registry's sections (docs/HANDOFF-sarf.md §4); a new word starts from its own. */}
      <PartSections key={node.id} view={view} node={node} compact={compact} />
    </Section>
  );
}

/** Restored form (gap G6): the full words a written form stands for, e.g. عمّ → عن + ما on its
 * two parts. The iʿrāb names the part by it; the diagram keeps showing what is written. */
function RestoredField({ segmentId, value }: { segmentId: Id; value: string }) {
  const apply = useDoc((s) => s.apply);
  const [text, setText] = useState(value);
  const commit = () => {
    const t = text.trim();
    if (t === value) return;
    apply({ op: 'segment.setRestored', segmentId, ...(t ? { restored: t } : {}) });
  };
  return (
    <label className={styles.field}>
      <span className={styles.label}>Restored form</span>
      <input
        className={styles.input}
        lang="ar"
        dir="rtl"
        value={text}
        placeholder="As written"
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

function GroupFields({ view, node }: { view: View; node: Extract<Node, { kind: 'composition' }> }) {
  const apply = useDoc((s) => s.apply);
  const ui = useUi.getState();
  const complexity = complexityOf(view, node);
  const position = positionOf(view, node.id);
  const fn = clauseFunctionOf(view, node.id);
  const derived: [string, string | undefined][] = [
    ['facet/complexity', complexity],
    [
      'facet/mahall',
      node.construction && constructionLabel(node).startsWith('جملة') ? position : undefined,
    ],
    ['facet/clause_function', fn ?? undefined],
  ];
  return (
    <Section title="Group">
      <div className={styles.row}>
        <span className={styles.label}>Construction</span>
        <button
          type="button"
          lang="ar"
          className={`${styles.linkButton} m-press`}
          onClick={() =>
            ui.openPopover({ kind: 'groupLabel', id: node.id, step: 'construction', query: '' })
          }
        >
          {constructionLabel(node)}
        </button>
      </div>
      {node.construction && (
        <div className={styles.fields}>
          {/* Facets classify clauses (spec §3); phrases have none. */}
          {(constructionOf(node.construction)?.kind === 'clause' ? USER_FACETS : []).map((f) => {
            const def = facetOf(f);
            if (!def) return null;
            return (
              <Select
                key={f}
                label={def.ar}
                value={node.facets?.[f] ?? ''}
                options={flatValues(def.values).map(({ v, depth }) => ({
                  value: v.id,
                  label: v.ar,
                  depth,
                }))}
                onChange={(v) =>
                  apply({ op: 'facet.set', nodeId: node.id, facet: f, ...(v ? { value: v } : {}) })
                }
              />
            );
          })}
          {derived.map(([f, v]) =>
            v ? (
              <div key={f} className={styles.row}>
                <span className={styles.label}>{facetOf(f)?.ar}</span>
                <span lang="ar" className={styles.value} title="Derived from the graph">
                  {findValue(facetOf(f)?.values, v)?.ar ?? v}
                </span>
              </div>
            ) : null,
          )}
          {GROUP_ATTRS.map((a) => {
            const def = attributeOf(a);
            if (!def) return null;
            const v = node.attrs?.[a];
            return (
              <Select
                key={a}
                label={def.ar}
                value={typeof v === 'string' ? v : ''}
                options={flatValues(def.values).map(({ v: x, depth }) => ({
                  value: x.id,
                  label: x.ar,
                  depth,
                }))}
                onChange={(val) =>
                  apply({
                    op: 'attr.set',
                    target: { node: node.id },
                    attr: a,
                    ...(val ? { value: val } : {}),
                  })
                }
              />
            );
          })}
        </div>
      )}
    </Section>
  );
}

/**
 * The learner's own note and highlight on this part or group (not grammar: kept beside the
 * analysis). Saved at once on the server when the sentence has one; previews keep it in memory.
 */
function NoteFields({ id }: { id: Id }) {
  const note = useDoc((s) => s.notes[id]) ?? { text: '', highlight: false };
  const [text, setText] = useState(note.text);
  const [error, setError] = useState<string | null>(null);
  const save = (next: { text: string; highlight: boolean }) => {
    const { sentenceId, notes, setNotes } = useDoc.getState();
    const local = { ...notes };
    if (next.text.trim() || next.highlight) local[id] = { ...next, text: next.text.trim() };
    else delete local[id];
    setNotes(local);
    if (!sentenceId) return;
    api.saveNote(sentenceId, id, next).then(
      (all) => {
        setError(null);
        if (useDoc.getState().sentenceId === sentenceId) setNotes(all);
      },
      (e: Error) => setError(`Could not save the note: ${e.message}`),
    );
  };
  return (
    <Section title="My note">
      <label className={styles.field}>
        <span className={styles.label}>Note</span>
        <textarea
          className={styles.input}
          rows={2}
          value={text}
          placeholder="Anything to remember about it"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text.trim() !== note.text && save({ ...note, text })}
        />
      </label>
      <div className={styles.row}>
        <span className={styles.label}>Highlight</span>
        <Switch
          checked={note.highlight}
          aria-label="Highlight on the diagram"
          onChange={(highlight) => save({ text, highlight })}
        />
      </div>
      {error && <p className={styles.note}>{error}</p>}
    </Section>
  );
}

/** Move to another group: the keyboard way to do what dragging onto a group does. */
function MoveField({ view, id }: { view: View; id: Id }) {
  const apply = useDoc((s) => s.apply);
  const parent = view.parentOf.get(id)?.parent;
  const options = moveTargets(view, id)
    .filter((g) => g.id !== parent?.id)
    .map((g) => ({
      value: g.id,
      label:
        g.construction === 'cx/nass'
          ? 'The sentence (no group)'
          : `${g.construction ? constructionLabel(g) : 'التركيب؟'} · ${surfaceText(view, g)}`,
    }));
  if (!options.length) return null;
  return (
    <Section title="Move">
      <Select
        label="Move to group"
        value=""
        options={options}
        empty="Choose a group…"
        onChange={(g) => g && apply(moveOp(view, id, g))}
      />
    </Section>
  );
}

/** The node's edge in its parent: role, qualifiers, position (derived, with an override). */
function EdgeFields({ view, id }: { view: View; id: Id }) {
  const apply = useDoc((s) => s.apply);
  const suggest = useSettings((s) => s.suggestions);
  const p = view.parentOf.get(id);
  if (!p) return null;
  const edge = p.child.edge;
  const role = roleOf(p.child.role);
  // A retired qualifier shows only where it is already recorded.
  const quals = registry.qualifiers.filter(
    (q) =>
      (!q.deprecated || p.child.qualifiers.includes(q.id)) &&
      (q.applies_to.includes('any') || (p.child.role && q.applies_to.includes(p.child.role))),
  );
  const derived = (() => {
    const { position: _drop, ...rest } = edge;
    void _drop;
    return positionOf(
      {
        ...view,
        parentOf: new Map([[id, { parent: p.parent, child: { ...p.child, edge: rest } }]]),
      },
      id,
    );
  })();
  const order = suggest ? orderSuggestion(view, id) : undefined;
  const isPart = view.doc.nodes[id]?.kind !== 'composition';
  return (
    <Section title="In its parent">
      <div className={styles.row}>
        <span className={styles.label}>Role</span>
        <button
          type="button"
          lang="ar"
          className={`${styles.linkButton} m-press`}
          onClick={() =>
            isPart
              ? dispatch({ type: 'OPEN_ROLE', id })
              : useUi.getState().openPopover({ kind: 'groupLabel', id, step: 'role', query: '' })
          }
        >
          {role ? labelOf(role, TARKIB) : p.child.role ? termLabel(p.child.role) : 'Not set'}
        </button>
        <span className={styles.meta} lang="ar">
          in {constructionLabel(p.parent)}
        </span>
      </div>
      {order && (
        <div className={styles.suggestion}>
          <span>
            Suggested: <span lang="ar">{qualifierOf(order)?.ar}</span> (its order differs from the
            construction's)
          </span>
          <Button
            variant="secondary"
            onClick={() =>
              apply({
                op: 'qualifiers.set',
                edgeId: edge.id,
                qualifiers: [...p.child.qualifiers, order],
              })
            }
          >
            Accept
          </Button>
        </div>
      )}
      <fieldset className={styles.quals}>
        <legend className={styles.label}>Qualifiers</legend>
        <div dir="rtl" className={styles.qualList}>
          {quals.map((q) => {
            const on = (edge.qualifiers ?? []).includes(q.id);
            return (
              <button
                key={q.id}
                type="button"
                lang="ar"
                title={q.en}
                aria-pressed={on}
                className={`${styles.qual} m-state m-press`}
                onClick={() =>
                  apply({
                    op: 'qualifiers.set',
                    edgeId: edge.id,
                    qualifiers: on
                      ? (edge.qualifiers ?? []).filter((x) => x !== q.id)
                      : [...(edge.qualifiers ?? []), q.id],
                  })
                }
              >
                {q.ar}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Select
        label={`Position (المحل)${derived ? ` · derived: ${findValue(attributeOf('attr/position')?.values, derived)?.ar ?? derived}` : ''}`}
        value={edge.position ?? ''}
        empty={edge.position ? 'Use the derived position' : 'Derived'}
        options={POSITIONS.map((x) => ({
          value: x,
          label: findValue(attributeOf('attr/position')?.values, x)?.ar ?? x,
        }))}
        onChange={(v) =>
          apply({ op: 'position.set', edgeId: edge.id, ...(v ? { position: v as Position } : {}) })
        }
      />
    </Section>
  );
}

function RelationFields({ view, id }: { view: View; id: Id }) {
  const apply = useDoc((s) => s.apply);
  const ui = useUi.getState();
  const rels = view.relations.filter(
    (r) => ('node' in r.from && r.from.node === id) || ('node' in r.to && r.to.node === id),
  );
  const name = (e: (typeof rels)[number]['from']) =>
    'node' in e && view.doc.nodes[e.node]
      ? surfaceText(view, view.resolve(e.node))
      : 'abstract' in e
        ? termLabel(e.abstract)
        : 'context' in e
          ? e.context
          : '…';
  return (
    <Section title="Relations">
      {rels.length === 0 && <p className={styles.note}>None.</p>}
      <ul className={styles.list}>
        {rels.map((r) => (
          <li key={r.id} className={styles.row}>
            <span lang="ar">
              {relationTypeOf(r.type)?.ar ?? termLabel(r.type)}: {name(r.from)} ← {name(r.to)}
            </span>
            <Button
              variant="ghost"
              iconOnly
              aria-label={`Remove the relation ${relationTypeOf(r.type)?.ar ?? r.type}`}
              icon={<Icon name="close" size={16} />}
              onClick={() => apply({ op: 'relation.remove', relationId: r.id })}
            />
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        icon={<Icon name="relate" size={16} />}
        onClick={() => {
          ui.setTool('relate');
          ui.setPending(id);
        }}
      >
        Add a relation from here
      </Button>
    </Section>
  );
}

function AlternativeFields({ view, id, spotlight }: { view: View; id: Id; spotlight: boolean }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const title = titleRef.current;
    if (!spotlight || !title) return;
    title.focus({ preventScroll: true });
    const panel = title.closest('[data-panel="inspector"]');
    const target = panel ? (title.closest('section') ?? title) : title;
    let observer: ResizeObserver | undefined;
    const reveal = () => {
      // Scrolling before the desktop card grows is clamped to the old page height.
      if (panel && panel.getBoundingClientRect().bottom < target.getBoundingClientRect().bottom)
        return;
      observer?.disconnect();
      if (!panel || document.activeElement === title)
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    if (panel) {
      observer = new ResizeObserver(reveal);
      observer.observe(panel);
    }
    const frame = requestAnimationFrame(reveal);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [spotlight]);
  const apply = useDoc((s) => s.apply);
  const pick = useDoc((s) => s.pick);
  const doc = view.doc;
  const choiceId = view.parentOf.get(id)?.child.choiceId;
  const choice = choiceId ? doc.nodes[choiceId] : undefined;
  const [role, setRole] = useState('');
  const [name, setName] = useState('');
  const add = (roleOnly?: string) => {
    const r = addAlternativeOps(view, id, newId, roleOnly ? { roleOnly } : {});
    if (r && apply(r.op)) pick(r.choiceId, r.alternativeId);
  };
  return (
    <Section
      title="Alternatives (وجوه)"
      titleRef={spotlight ? titleRef : undefined}
      wide={spotlight}
    >
      {choice?.kind === 'choice' && (
        <ul className={styles.list}>
          {choice.alternatives.map((a, i) => {
            const on = view.selection[choice.id] === a.id;
            return (
              <li key={a.id} className={styles.row}>
                <button
                  type="button"
                  lang="ar"
                  aria-pressed={on}
                  className={`${styles.qual} m-state m-press`}
                  onClick={() => pick(choice.id, a.id)}
                >
                  {a.label ?? (a.role ? termLabel(a.role, TARKIB) : `Alternative ${i + 1}`)}
                </button>
                {choice.alternatives.length > 1 && (
                  <Button
                    variant="ghost"
                    iconOnly
                    aria-label="Remove this alternative"
                    icon={<Icon name="close" size={16} />}
                    onClick={() =>
                      apply({
                        op: 'choice.removeAlternative',
                        choiceId: choice.id,
                        alternativeId: a.id,
                      })
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.actions}>
        {view.parentOf.get(id) && (
          <>
            <Select
              label="Same words, another role"
              value={role}
              options={stillOffered(registry.roles).map((r) => ({ value: r.id, label: r.ar }))}
              onChange={setRole}
            />
            <Button variant="secondary" disabled={!role} onClick={() => add(role)}>
              Add role alternative
            </Button>
          </>
        )}
        {doc.nodes[id]?.kind === 'composition' && (
          <Button
            variant="secondary"
            icon={<Icon name="alternatives" size={16} />}
            onClick={() => add()}
          >
            Add another analysis of this group
          </Button>
        )}
      </div>
      {Object.values(doc.nodes).some((n) => n.kind === 'choice') && (
        <form
          className={styles.actions}
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const rid = newId();
            if (
              apply({
                op: 'reading.set',
                reading: { id: rid, label: name.trim(), select: { ...view.selection } },
              })
            ) {
              useDoc.getState().setReading(rid);
              setName('');
            }
          }}
        >
          <label className={styles.field}>
            <span className={styles.label}>Save these choices as a reading</span>
            <input
              className={styles.input}
              value={name}
              placeholder="e.g. Kufan"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <Button type="submit" variant="secondary" disabled={!name.trim()}>
            Save reading
          </Button>
        </form>
      )}
    </Section>
  );
}

function AdvisoryFields({ view, id }: { view: View; id: Id }) {
  const apply = useDoc((s) => s.apply);
  const edgeId = view.parentOf.get(id)?.child.edge.id;
  const mine = advisories(view.doc, view).filter(
    (a) =>
      ('node' in a.target && a.target.node === id) ||
      ('edge' in a.target && a.target.edge === edgeId),
  );
  return (
    <Section title="Advisories">
      {mine.length === 0 && <p className={styles.note}>Nothing to note.</p>}
      <ul className={styles.list}>
        {mine.map((a) => (
          <AdvisoryItem key={a.rule + JSON.stringify(a.target)} a={a} apply={apply} />
        ))}
      </ul>
    </Section>
  );
}

function AdvisoryItem({
  a,
  apply,
}: {
  a: Advisory;
  apply: (op: Parameters<ReturnType<typeof useDoc.getState>['apply']>[0]) => boolean;
}) {
  const [reason, setReason] = useState('');
  return (
    <li className={`${styles.advisory} ${a.overridden ? styles.overridden : ''}`}>
      {a.severity === 'warn' && <strong className={styles.fitWarning}>Check fit</strong>}
      <span>{a.message}</span>
      {a.overridden ? (
        <span className={styles.meta}>
          Overridden{a.overridden.reason ? `: ${a.overridden.reason}` : ''}{' '}
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => apply({ op: 'override.remove', target: a.target, rule: a.rule })}
          >
            Undo override
          </button>
        </span>
      ) : (
        <form
          className={styles.override}
          onSubmit={(e) => {
            e.preventDefault();
            apply({
              op: 'override.add',
              target: a.target,
              override: {
                rule: a.rule,
                ...(reason.trim() ? { reason: reason.trim() } : {}),
                at: new Date().toISOString(),
              },
            });
          }}
        >
          <input
            className={styles.input}
            aria-label="Reason (optional)"
            placeholder="Reason (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            I mean this
          </Button>
        </form>
      )}
    </li>
  );
}

/** For the toolbar: does the selection have anything to inspect? */
export const canInspect = (view: View | null, id: Id | null) =>
  !!view && !!id && (!!partOf(view, id) || view.doc.nodes[id]?.kind === 'composition');

/** Top-down building (spec §13.2): the construction's slots, and holes to fill. */
function SlotFields({ view, id }: { view: View; id: Id }) {
  const apply = useDoc((s) => s.apply);
  const slots = slotsOf(view, id);
  if (!slots.length) return null;
  const missing = slots.filter((s) => s.required && !s.filled && !s.holes.length);
  return (
    <Section title="Slots">
      <p className={styles.note}>
        Add an empty slot, then click it in the diagram and click what fills it.
      </p>
      <div dir="rtl" className={styles.qualList}>
        {slots.map((s) => (
          <button
            key={s.role}
            type="button"
            lang="ar"
            title={`${s.required ? 'Required. ' : ''}${s.filled} filled${s.holes.length ? `, ${s.holes.length} empty` : ''}. Click to add an empty slot.`}
            aria-label={`Add a slot: ${termLabel(s.role, TARKIB)}`}
            aria-pressed={s.filled > 0}
            className={`${styles.qual} m-state m-press`}
            onClick={() => apply(addSlotsOps(view, id, newId, [s.role]))}
          >
            {termLabel(s.role, TARKIB)}
            {s.required ? ' *' : ''}
          </button>
        ))}
      </div>
      {missing.length > 0 && (
        <Button variant="secondary" onClick={() => apply(addSlotsOps(view, id, newId))}>
          Add the missing required slots ({missing.length})
        </Button>
      )}
    </Section>
  );
}
