import {
  addImplicitOps,
  attributeOf,
  hiddenPresets,
  type Id,
  type ImplicitKind,
  newId,
  partOf,
  searchTerms,
  type View,
} from '@tarkeeb/core';
import { useState } from 'react';
import { Button } from '../ui/Button.tsx';
import { SearchMenu } from '../ui/SearchMenu.tsx';
import styles from './ImplicitPopover.module.css';
import { Anchored } from './label/Anchored.tsx';
import labelStyles from './label/LabelPopover.module.css';
import { anchorOf } from './label/RelationPopover.tsx';
import { useDoc, useUi } from './store.ts';

/** Kinds of implicit node, labelled from the registry (attr/implicit_kind). */
const KINDS: ImplicitKind[] = ['mahdhuf', 'muqaddar', 'mustatir', 'contained'];
const kindLabel = (k: ImplicitKind) =>
  attributeOf('attr/implicit_kind')?.values?.find((v) => v.id === k)?.ar ?? k;

const PRESETS = hiddenPresets.map((h) => ({ id: h.ar, ar: h.ar, en: h.en }));

/**
 * Implicit tool (spec §13.2 "Add implicit material"): a hidden pronoun (ضمير مستتر), an elided or
 * estimated word (محذوف، مقدر), or a pronoun "inside the verb" (tarkīb's convention), drawn in
 * brackets beside that part and placed in its group. Its text is optional (spec §10.1).
 *
 * Search first (labelling flow v2): the field filters the common pronouns and doubles as the
 * implied word's text, so "كائن" then Enter adds (كائن) as محذوف; 1–9 pick at once.
 */
export function ImplicitPopover({
  view,
  id,
  state = 'enter',
}: {
  view: View;
  id: Id;
  state?: 'enter' | 'exit';
}) {
  const apply = useDoc((s) => s.apply);
  const [query, setQuery] = useState('');
  const [side, setSide] = useState<'before' | 'after'>('after');
  const part = partOf(view, id);
  const close = () => useUi.getState().closePopover();
  const add = (spec: Parameters<typeof addImplicitOps>[2]) => {
    const op = addImplicitOps(view, id, { ...spec, side }, newId);
    const implicit = op?.op === 'batch' && op.ops.find((o) => o.op === 'implicit.create');
    if (implicit && apply(op)) {
      useUi.getState().select(implicit.nodeId);
      close();
    }
  };
  if (!part) return null;
  const text = query.trim();
  const presets = searchTerms(PRESETS, text);
  const chip = `${labelStyles.chip} ${labelStyles.chipNeutral}`;
  const kinds = KINDS.map((k) => ({
    id: `kind:${k}`,
    lang: 'ar',
    name: text ? `(${text}) ${kindLabel(k)}` : kindLabel(k),
    className: chip,
    label: text ? (
      <>
        <span className={styles.implied}>({text})</span> {kindLabel(k)}
      </>
    ) : (
      kindLabel(k)
    ),
  }));
  const pronouns = {
    id: 'mustatir',
    name: kindLabel('mustatir'),
    head: <span className={styles.caption}>{kindLabel('mustatir')}</span>,
    options: presets.map((h) => ({
      id: `preset:${h.ar}`,
      label: h.ar,
      name: h.ar,
      lang: 'ar',
      title: h.en,
      className: chip,
    })),
  };
  const other = {
    id: 'other',
    name: text ? 'Add it as' : 'Another implied word (type its text, optional)',
    head: (
      <span className={styles.caption}>
        {text ? 'Add it as' : 'Another implied word · type its text (optional)'}
      </span>
    ),
    options: kinds,
  };
  return (
    <Anchored
      anchor={anchorOf(view, id)}
      label={`Add an implicit word ${side} ${part.text}`}
      caption="Add an implicit word beside"
      title={part.text}
      width={432}
      onClose={close}
      state={state}
    >
      <SearchMenu
        groups={text && presets.length === 0 ? [other] : [pronouns, other]}
        query={query}
        onQuery={setQuery}
        tools={
          <fieldset
            aria-label="Position in reading order"
            className={`${labelStyles.menuActions} ${styles.placement}`}
          >
            <span className={styles.position}>Place it</span>
            <Button
              variant="secondary"
              className={styles.side}
              aria-pressed={side === 'before'}
              onClick={() => setSide('before')}
            >
              Before
            </Button>
            <Button
              variant="secondary"
              className={styles.side}
              aria-pressed={side === 'after'}
              onClick={() => setSide('after')}
            >
              After
            </Button>
          </fieldset>
        }
        onPick={(pick) => {
          if (pick.startsWith('preset:')) {
            add({
              implicitKind: 'mustatir',
              text: pick.slice(7),
              wordClass: 'class/damir_mustatir',
            });
          } else {
            const kind = pick.slice(5) as ImplicitKind;
            add({ implicitKind: kind, ...(text ? { text } : {}) });
          }
        }}
        label="The implied word"
        placeholder="هو, or the implied word: كائن، أدعو…"
        focusKey={state === 'enter' ? id : null}
      />
    </Anchored>
  );
}
